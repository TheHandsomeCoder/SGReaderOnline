# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

SGReaderOnline is a tool for extracting and viewing image assets from Sierra Entertainment city-building games (Caesar 3, Pharaoh, Zeus, Emperor). It consists of two parts:

1. **Node.js CLI tool** (`/src`) - Command-line utility for extracting images from .sg2/.sg3 files
2. **Web viewer** (`/web`) - React-based browser application for viewing images in-browser

The codebase has a unique dual implementation: core SG file parsing logic exists in both Node.js and browser-compatible versions.

## Build & Development Commands

### Node.js CLI Tool (root directory)
```bash
npm run build          # Compile TypeScript to dist/
npm run dev           # Run CLI in development mode with tsx
npm run extract       # Run compiled CLI tool
npm run clean         # Remove dist/ and test_output/ directories
```

Run the CLI tool:
```bash
# Development
npm run dev sample_files/Zeus_Terrain.sg3 test_output

# Production (after build)
node dist/cli.js sample_files/Zeus_Terrain.sg3 test_output
```

### Web Viewer (web/ directory)
```bash
cd web
npm run dev           # Start Vite dev server on port 5173
npm run dev:host      # Start dev server accessible on local network
npm run build         # Build for production (TypeScript check + Vite build)
npm run type-check    # Run TypeScript type checking without emitting files
npm run lint          # Run ESLint
npm run preview       # Preview production build
```

## Architecture

### Dual Implementation Pattern

The SG file parsing logic exists in two parallel implementations:

**Node.js Implementation** (`/src`):
- `BinaryReader.ts` - Uses Node.js Buffer
- `SGFile.ts` - Uses fs/promises for file I/O
- `SGBitmap.ts` - Uses fs APIs to read external .555 bitmap files
- `SGImage.ts` - Uses Jimp for image manipulation
- Entry: `index.ts` exports all classes

**Browser Implementation** (`/web/src/sgreader`):
- `BinaryReader.browser.ts` - Uses ArrayBuffer/DataView
- `SGFile.browser.ts` - Accepts ArrayBuffer instead of file paths
- `SGBitmap.browser.ts` - Uses FileRegistry for in-memory .555 file lookup
- `SGImage.browser.ts` - Uses Canvas API for image manipulation
- Entry: `index.ts` exports browser versions

When working on core parsing logic, **changes must be made to BOTH implementations**.

### SG File Format Structure

SG files contain sprite/texture data from Sierra games:

1. **Header** (680 bytes): Contains metadata (version, counts, file sizes)
2. **Bitmap Records**: Each record (200 bytes) describes a bitmap collection
3. **Image Records**: Each record describes an individual sprite
4. **Image Data**: Compressed pixel data (may reference external .555 files)

**Version Support**:
- `0xcf` (207) - Caesar 3 demo SG2 (max 50 bitmaps)
- `0xd3` (211) - SG2 format (max 100 bitmaps)
- `0xd5` (213) - SG3 format (max 200 bitmaps)
- `0xd6` (214) - SG3 with alpha channel support

**File Organization**:
- `.sg2`/`.sg3` - Main sprite data files
- `.555` - External bitmap files (referenced by bitmap records)
- Images may reference external .555 files or be embedded in the .sg file

### Web Application Structure

The web application uses **Mantine v7** as the UI component library and design system.

**React Components** (`/web/src/components`):
- `FileDropZone.tsx` - Drag-and-drop file upload using Mantine Dropzone
- `FileList.tsx` - Sidebar showing loaded SG files with search functionality
- `ImageGrid.tsx` - Responsive grid display of sprites using Mantine SimpleGrid

**Hooks** (`/web/src/hooks`):
- `useSGFiles.ts` - Manages loading SG files and FileRegistry coordination

**UI Library**:
- Uses Mantine v7 components (AppShell, Card, Button, TextInput, ScrollArea, etc.)
- Icons from @tabler/icons-react
- Built-in dark mode support via MantineProvider
- No Tailwind CSS - uses Mantine's styling system

**Key Browser Concepts**:
- `FileRegistry` - Global in-memory map of filename → ArrayBuffer for .555 file lookup
- Files are loaded as ArrayBuffers and registered before parsing
- Canvas API used for image rendering instead of Jimp

### TypeScript Configuration

**Root `tsconfig.json`** (Node.js CLI):
- Target: ES2022
- Module: ES2022 with Node resolution
- Output: `dist/` directory
- Strict mode enabled

**Web `tsconfig.app.json`**:
- Target: ES2022
- Module: ESNext with bundler resolution
- Path alias: `@/*` → `./src/*`
- Excludes Node.js versions of sgreader files (`.ts` not `.browser.ts`)

## Common Development Tasks

### Adding Support for a New Image Type

1. Update compression/encoding logic in `SGImage.ts` `getImage()` method
2. Mirror changes in `SGImage.browser.ts` (Canvas API instead of Jimp)
3. Test with both CLI extraction and web viewer

### Adding a New File Format

1. Update `checkVersion()` in both `SGFile.ts` and `SGFile.browser.ts`
2. Add version constant and bitmap count to `maxBitmapRecords()`
3. Update header parsing if structure differs

### Working with External Bitmap Files

**Node.js**: `SGBitmap.ts` uses `readFile()` to locate .555 files in same directory as .sg file

**Browser**: `SGBitmap.browser.ts` uses `FileRegistry.get(filename)` for in-memory lookup
- `FileRegistry` must be populated before loading SG files (see `useSGFiles.ts`)

### Debugging Image Extraction

Images have detailed error tracking:
- `SGImage.error` field contains error messages
- CLI shows: `Failed to extract image X: <error message>`
- Web logs errors to console during load

Check `SGImage.fullDescription()` for diagnostic info on problematic images.
