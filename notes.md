# SG Reader Online - Development Notes

## Project Overview

SG Reader Online is a web-based tool for extracting and viewing sprite assets from classic Sierra Entertainment city-building games: Caesar 3, Pharaoh, Zeus: Master of Olympus, and Emperor: Rise of the Middle Kingdom.

The goal is to make these game assets accessible for modding, research, and potentially recreating these classic games in modern engines.

---

## What We Built

### The Core Problem

Sierra's city-builders store their sprites in proprietary `.sg2` and `.sg3` files, with pixel data sometimes split into separate `.555` files. There are existing C++ tools to extract these, but nothing that runs in the browser for quick viewing and exploration.

### The Solution

A dual-implementation approach:
1. **Node.js CLI tool** - For batch extraction to PNG files
2. **React web viewer** - For browsing and exporting sprites directly in the browser

Both share the same parsing logic, adapted for their respective environments (Node.js uses `fs` and Jimp; browser uses `FileReader` and Canvas API).

---

## Development Timeline

### Phase 1: Foundation & Documentation

- Analyzed the existing codebase structure
- Created `CLAUDE.md` documenting the dual-implementation pattern
- Documented build commands, file format structure, and common development tasks

### Phase 2: UI Overhaul - Tailwind to Mantine

The original UI used Tailwind CSS with shadcn/ui components but had layout and styling issues.

**Migration to Mantine v7:**
- Replaced all Tailwind utilities with Mantine components
- Implemented `AppShell` for the main layout (header, sidebar, content)
- Used `Dropzone` for drag-and-drop file upload
- Added `ScrollArea` for virtualized scrolling
- Cleaned up old dependencies (tailwindcss, postcss, class-variance-authority, etc.)

**Key components built:**
- `FileDropZone` - Drag-drop or folder selection for loading game files
- `FileList` - Sidebar showing loaded .sg2/.sg3 files with search
- `ImageGrid` - Main view displaying sprites grouped by bitmap

### Phase 3: Image Rendering Fixes

**Problem:** Images weren't displaying - empty `src` attributes on `<img>` tags.

**Root cause:** The canvas element used for converting `ImageData` to data URLs wasn't available when needed.

**Solution:** Create the canvas programmatically instead of via JSX ref:
```typescript
// Before (broken)
const canvasRef = useRef<HTMLCanvasElement>(null);

// After (works)
const canvasRef = useRef<HTMLCanvasElement>(document.createElement('canvas'));
```

**Scrolling fix:** Added proper flex constraints with `minHeight: 0` on `ScrollArea` to enable scrolling in the image grid.

### Phase 4: Animation Metadata Discovery

Researched the SG file format using the [citybuilding-tools wiki](https://github.com/bvschaik/citybuilding-tools/wiki/SG-file-format).

**Key discovery:** The "26 unknown bytes" in each image record actually contain animation data:

| Offset | Field | Purpose |
|--------|-------|---------|
| 30-31 | animationSpriteCount | Number of frames in animation |
| 34-35 | animationOffsetX | X positioning offset |
| 36-37 | animationOffsetY | Y positioning offset |
| 48 | animationCanReverse | Whether animation plays backwards |
| 58 | animationSpeedId | Animation playback speed |

**Implementation:** Added parsing for these fields in `SGImageRecord` and accessor methods in `SGImage`.

**Critical bug found:** Changing the `type` field from `uint16` to `uint8` (as documented) broke `.555` file loading. The C++ implementation actually reads it as `uint16`. Byte alignment is critical in binary parsing!

### Phase 5: Bitmap Grouping

Sprites in SG files are organized by "bitmap" - each bitmap represents a collection of related sprites (e.g., all frames of a building's construction animation).

**Implementation:**
- Group images by `bitmapId`
- Display groups with sticky headers that follow scroll position
- Show bitmap name and image count per group
- Removed tab interface in favor of grouped-only view

### Phase 6: Sprite Selection & Export

**Goal:** Select sprites and export them to a sprite sheet for use in game engines.

**Features implemented:**
- Click to select/deselect sprites (blue outline indicates selection)
- Selection toolbar appears when items are selected
- "Select All" button per bitmap group
- "Export Sprite Sheet" button generates a PNG

**Sprite sheet generation:**
- Horizontal strip layout (all sprites in one row)
- Bottom-center alignment for isometric sprites
- Sprites positioned so building/growth animations align at the baseline
- Automatic filename: `{sgfile}_spritesheet_{count}sprites.png`

**Technical approach:**
```typescript
// Align at bottom-center for isometric sprites
const spriteX = cellX + Math.floor((maxWidth - sprite.width) / 2);
const spriteY = cellY + (maxHeight - sprite.height);
ctx.putImageData(sprite.imageData, spriteX, spriteY);
```

### Phase 7: Quality of Life

**URL state management:**
- Selected file name stored in URL query parameter (`?file=Zeus_Terrain.sg3`)
- Enables bookmarking and preserves state across navigation

**Debug features:**
- Ctrl/Cmd+click on sprite logs full metadata to console
- Removed excessive logging that was causing UI lag

---

## Technical Insights

### SG File Format Summary

```
┌─────────────────────────────────────┐
│ Header (680 bytes)                  │
│ - Version, bitmap count, file sizes │
├─────────────────────────────────────┤
│ Bitmap Records (200 bytes each)     │
│ - Filename, image count, offsets    │
├─────────────────────────────────────┤
│ Image Records (64 bytes each)       │
│ - Dimensions, offsets, flags        │
│ - Animation metadata                │
├─────────────────────────────────────┤
│ Pixel Data                          │
│ - May be in .555 external files     │
└─────────────────────────────────────┘
```

**Versions supported:**
- `0xD3` (211) - SG2 format (Caesar 3, Pharaoh)
- `0xD5` (213) - SG3 format (Zeus, Emperor)
- `0xD6` (214) - SG3 with alpha channel

### Browser vs Node.js Differences

| Concern | Node.js | Browser |
|---------|---------|---------|
| File I/O | `fs/promises` | `FileReader` / `ArrayBuffer` |
| Binary reading | `Buffer` | `DataView` |
| Image manipulation | Jimp | Canvas API |
| External files | Read from filesystem | `FileRegistry` in-memory lookup |

### Isometric Sprite Considerations

Sierra's isometric sprites have varying dimensions but share anchor points. For building construction:
- All frames have the same width (footprint)
- Heights vary as building "grows"
- Bottom-alignment ensures the base stays fixed

---

## What's Next

Potential future improvements:
- Animation playback preview
- Batch export entire bitmap groups
- Search/filter by sprite properties
- Side-by-side comparison view
- Integration with game recreation project

---

## Project Name Ideas

For the Zeus/Poseidon recreation project, Greek-themed names considered:
- **Polis** - the city-state
- **Agora** - the marketplace
- **Oikos** - household/economy
- **Archon** - ruler
- **Elysium** - paradise

---

## Resources

- [SG File Format Wiki](https://github.com/bvschaik/citybuilding-tools/wiki/SG-file-format)
- [Original citybuilding-tools](https://github.com/bvschaik/citybuilding-tools)
- [Mantine v7 Documentation](https://mantine.dev/)
