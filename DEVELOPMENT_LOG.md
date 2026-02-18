# Development Log - SG Reader Online

## Session Date: January 2, 2026

This document captures the development work completed during a session focused on UI migration and sprite animation support for the SG Reader Online web application.

---

## Overview

The SG Reader Online is a web-based viewer for Sierra Games sprite/texture files (.sg2, .sg3, .555 format) used in classic city-building games. This session focused on:

1. Migrating the UI from Tailwind CSS + shadcn/ui to Mantine v7
2. Fixing image rendering and scrolling issues
3. Adding support for sprite animation metadata parsing
4. Implementing bitmap grouping to organize related sprites

---

## Major Changes

### 1. UI Framework Migration: Tailwind → Mantine v7

**Rationale:** The existing Tailwind/shadcn implementation had layout and styling issues. Mantine provides a more robust component library with better defaults.

**Dependencies Added:**
```json
"@mantine/core": "^7.0.0",
"@mantine/hooks": "^7.0.0",
"@mantine/dropzone": "^7.0.0",
"@tabler/icons-react": "^3.0.0"
```

**Dependencies Removed:**
- tailwindcss
- postcss
- autoprefixer
- class-variance-authority
- clsx
- tailwind-merge
- lucide-react

**Files Modified:**
- `web/src/main.tsx` - Added MantineProvider wrapper
- `web/src/index.css` - Removed Tailwind directives
- `web/src/App.tsx` - Migrated to AppShell layout
- `web/src/components/FileDropZone.tsx` - Migrated to Mantine Dropzone
- `web/src/components/FileList.tsx` - Migrated to Mantine components
- `web/src/components/ImageGrid.tsx` - Complete Mantine migration

**Key Pattern Example (AppShell):**
```tsx
<AppShell
  header={{ height: 80 }}
  navbar={files.length > 0 ? { width: 320, breakpoint: 'sm' } : undefined}
  padding={0}
>
  <AppShell.Header>
    {/* Header content */}
  </AppShell.Header>

  {files.length > 0 && (
    <AppShell.Navbar p="md">
      <FileList />
    </AppShell.Navbar>
  )}

  <AppShell.Main>
    {/* Main content */}
  </AppShell.Main>
</AppShell>
```

---

### 2. Image Rendering Fix

**Problem:** Images weren't rendering - browser console showed "An empty string ("") was passed to the src attribute"

**Root Cause:** Canvas element ref wasn't available when converting ImageData to data URLs

**Solution:** Create canvas programmatically instead of via JSX
```tsx
// Before (didn't work)
const canvasRef = useRef<HTMLCanvasElement>(null);
// JSX: <canvas ref={canvasRef} style={{ display: 'none' }} />

// After (works)
const canvasRef = useRef<HTMLCanvasElement>(document.createElement('canvas'));
// No canvas in JSX - created programmatically
```

**File:** `web/src/components/ImageGrid.tsx:28`

---

### 3. Scrolling Fix

**Problem:** Couldn't scroll in the image grid pane after Mantine migration

**Root Cause:** ScrollArea wasn't properly constrained in the flexbox layout

**Solution:**
1. Wrap ImageGrid in fixed-height container with overflow hidden
2. Add `minHeight: 0` to ScrollArea for proper flex behavior

```tsx
// In App.tsx:65
<div style={{ height: 'calc(100vh - 80px)', overflow: 'hidden' }}>
  <ImageGrid selectedFile={selectedFile} />
</div>

// In ImageGrid.tsx - ScrollArea style
<ScrollArea style={{ flex: 1, minHeight: 0 }} type="auto">
```

---

### 4. Sprite Animation Metadata Parsing

**Background:** The SG file format contains animation-related fields in what was previously labeled as "26 unknown bytes" in the 64-byte image record structure.

**Research Source:** [SG File Format Wiki](https://github.com/bvschaik/citybuilding-tools/wiki/SG-file-format)

**New Fields Discovered:**
- `animationSpriteCount` (offset 30-31) - Number of frames in animation
- `animationOffsetX` (offset 34-35) - X offset for animation positioning
- `animationOffsetY` (offset 36-37) - Y offset for animation positioning
- `animationCanReverse` (offset 48) - Boolean flag for reversible animations
- `animationSpeedId` (offset 58) - Animation speed identifier

**Implementation in `web/src/sgreader/SGImage.browser.ts`:**

```typescript
class SGImageRecord {
  // ... existing fields

  // Animation fields
  animationSpriteCount: number;
  animationOffsetX: number;
  animationOffsetY: number;
  animationCanReverse: boolean;
  animationSpeedId: number;

  constructor(reader: BinaryReader, includeAlpha: boolean) {
    // ... existing parsing (offsets 0-23)

    reader.skip(6); // 3 unknown shorts (offsets 24-29)
    this.animationSpriteCount = reader.readUInt16LE(); // offset 30-31
    reader.skip(2); // unknown short (offset 32-33)
    this.animationOffsetX = reader.readInt16LE(); // offset 34-35
    this.animationOffsetY = reader.readInt16LE(); // offset 36-37
    reader.skip(10); // unknown bytes (offset 38-47)
    this.animationCanReverse = reader.readUInt8() !== 0; // offset 48
    reader.skip(1); // unknown byte (offset 49)

    // Type is uint16 in practice (C++ implementation reads 2 bytes)
    this.type = reader.readUInt16LE(); // offset 50-51
    this.flags = reader.readBytes(4); // flags for compression, external, etc
    this.bitmapId = reader.readUInt8();
    reader.skip(1); // unknown byte
    this.animationSpeedId = reader.readUInt8();
    reader.skip(5); // remaining bytes to complete 64-byte record
  }
}

// Added accessor methods in SGImage class
animationSpriteCount(): number { return this.workRecord.animationSpriteCount; }
animationOffsetX(): number { return this.workRecord.animationOffsetX; }
animationOffsetY(): number { return this.workRecord.animationOffsetY; }
animationCanReverse(): boolean { return this.workRecord.animationCanReverse; }
animationSpeedId(): number { return this.workRecord.animationSpeedId; }
```

**Critical Bug Fixed:** Initially changed `type` field from `readUInt16LE()` to `readUInt8()` based on wiki docs, but this broke .555 file loading. The C++ implementation actually reads it as uint16, so reverted to match actual behavior.

---

### 5. Bitmap Grouping Interface

**Problem:** Images are part of sprite animations but were displayed as a flat list with no organization

**Solution:** Group images by their `bitmapId` field and display in organized groups with sticky headers

**Implementation:**

```typescript
interface BitmapGroup {
  bitmapId: number;
  name: string;
  images: DecodedImage[];
}

// Group images by bitmap ID
const groupedImages: BitmapGroup[] = [];
if (selectedFile) {
  const bitmapMap = new Map<number, DecodedImage[]>();

  images.forEach((img) => {
    const image = selectedFile.file.image(img.id);
    if (image) {
      const bitmapId = image.bitmapId();
      if (!bitmapMap.has(bitmapId)) {
        bitmapMap.set(bitmapId, []);
      }
      bitmapMap.get(bitmapId)!.push(img);
    }
  });

  bitmapMap.forEach((imgs, bitmapId) => {
    const bitmap = selectedFile.file.getBitmap(bitmapId);
    const name = bitmap ?
      selectedFile.file.getBitmapDescription(bitmapId) :
      `Bitmap ${bitmapId}`;
    groupedImages.push({ bitmapId, name, images: imgs });
  });
}
```

**UI Features:**
- Sticky group headers that follow scroll position
- Image count per group
- Total group count in file header
- Click on any image to log detailed metadata to console

**Sticky Header Implementation:**
```tsx
<Box
  style={{
    position: 'sticky',
    top: 0,
    backgroundColor: 'var(--mantine-color-body)',
    zIndex: 10,
    paddingTop: 'var(--mantine-spacing-md)',
    paddingBottom: 'var(--mantine-spacing-md)',
    marginTop: '-var(--mantine-spacing-md)',
    marginBottom: 'var(--mantine-spacing-md)',
    borderBottom: '2px solid var(--mantine-color-default-border)',
  }}
>
  <Text fw={600} size="md">{group.name}</Text>
  <Text size="xs" c="dimmed">{group.images.length} images</Text>
</Box>
```

---

### 6. Image Click Debugging Feature

**Purpose:** Allow developers to inspect image metadata by clicking on images

**Implementation:**
```tsx
const handleImageClick = (img: DecodedImage) => {
  if (!selectedFile) return;

  const image = selectedFile.file.image(img.id);
  if (image) {
    console.log('=== Image Data ===');
    console.log('Image ID:', img.id);
    console.log('Bitmap ID:', image.bitmapId());
    console.log('Bitmap Name:', selectedFile.file.getBitmapDescription(image.bitmapId()));
    console.log('Dimensions:', `${img.width}x${img.height}`);
    console.log('---');
    console.log('Animation Sprite Count:', image.animationSpriteCount());
    console.log('Animation Offset:', `(${image.animationOffsetX()}, ${image.animationOffsetY()})`);
    console.log('Animation Speed ID:', image.animationSpeedId());
    console.log('Animation Can Reverse:', image.animationCanReverse());
    console.log('---');
    console.log('Invert Offset:', image.invertOffset());
    console.log('Full Description:', image.fullDescription());
    console.log('Error:', image.errorMessage() || 'None');
    console.log('==================');
  }
};
```

---

## Technical Decisions

### Why Mantine over other UI libraries?

Mantine was chosen because:
- Modern, well-maintained component library
- Good TypeScript support
- Built-in dark mode support
- Comprehensive set of components (AppShell, Dropzone, ScrollArea, etc.)
- Less configuration than MUI
- Better defaults than Chakra UI

### Why keep 0x0 invalid images?

During testing, we found some images with "Width or height invalid (0 x 0)" errors. Investigation against the original C++ implementation confirmed these are placeholder/null records in the SG file format. User requested to keep them visible rather than filtering them out.

### Type field: uint8 vs uint16?

The wiki documentation suggests the type field is uint8, but the original C++ implementation reads it as uint16. We kept it as uint16 to match actual behavior. This is critical because misalignment causes the `flags` field to be read incorrectly, breaking .555 external bitmap file loading.

---

## Files Changed Summary

### Created
- `CLAUDE.md` - Codebase documentation for Claude Code
- `DEVELOPMENT_LOG.md` - This file

### Modified
- `web/package.json` - Updated dependencies
- `web/src/main.tsx` - Added MantineProvider
- `web/src/index.css` - Removed Tailwind
- `web/src/App.tsx` - Migrated to AppShell
- `web/src/components/FileDropZone.tsx` - Migrated to Mantine Dropzone
- `web/src/components/FileList.tsx` - Migrated to Mantine components
- `web/src/components/ImageGrid.tsx` - Complete rewrite with grouping
- `web/src/sgreader/SGImage.browser.ts` - Added animation field parsing

### Deleted
- `tailwind.config.js`
- `postcss.config.js`
- All shadcn/ui component files

---

## Known Issues & Future Improvements

### Current State
- Images render correctly
- Scrolling works properly
- Bitmap grouping functional
- Animation metadata accessible via console

### Potential Enhancements
1. **Animation Playback**: Currently just displaying static frames - could add actual animation playback
2. **Export Functionality**: Add ability to export individual sprites or entire bitmap groups
3. **Advanced Filtering**: Filter by animation properties (frame count, speed, etc.)
4. **Search**: Search within bitmap groups
5. **Metadata Panel**: Instead of console logging, show metadata in a side panel
6. **Thumbnail Mode**: Option for smaller thumbnails to see more at once

---

## Testing Notes

### How to Test
1. Start dev server: `npm run dev` (in web directory)
2. Drop .sg2/.sg3 files or select folder containing them
3. If using .555 external bitmaps, ensure they're in the same directory as .sg2/.sg3 files
4. Click on images to inspect metadata in console
5. Scroll to verify sticky headers work

### Browser Compatibility
Tested on modern browsers with Canvas API and FileReader support. Uses:
- Canvas API for image rendering
- File API for drag-drop and directory selection
- ES6+ features

---

## Code Architecture Notes

### Dual Implementation Pattern
The SG Reader has two implementations:
- **Node.js version** (`src/sgreader/*.ts`) - Uses Jimp for image processing
- **Browser version** (`src/sgreader/*.browser.ts`) - Uses Canvas API

This separation is critical for supporting both CLI and web environments.

### Binary Parsing
Uses a custom `BinaryReader` class to parse binary SG file format:
- Little-endian integer reading
- Byte array extraction
- Skip functionality for unknown/padding bytes

### File Registry Pattern
Browser version uses `FileRegistry` for in-memory .555 file lookup since browser can't access filesystem directly.

---

## References

- [SG File Format Wiki](https://github.com/bvschaik/citybuilding-tools/wiki/SG-file-format)
- [Mantine v7 Documentation](https://mantine.dev/)
- [Original citybuilding-tools](https://github.com/bvschaik/citybuilding-tools)

---

## Contributors

Development session conducted with Claude Code (Sonnet 4.5) on January 2, 2026.
