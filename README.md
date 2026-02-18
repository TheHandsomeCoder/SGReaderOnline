# SGReaderOnline

** This tool was nearly entirely AI written for the single purpose of pulling images from Zeus. It may or may not work for the other games and I will rarely be updating it **

A tool for extracting and viewing image assets from Sierra Entertainment city-building games (Caesar 3, Pharaoh, Zeus, Emperor).

## Features

- **CLI Tool**: Extract images from `.sg2`/`.sg3` files to PNG format
- **Web Viewer**: Browse and view sprites directly in your browser
- Supports all SG file versions (SG2 and SG3 formats)
- Handles external `.555` bitmap files
- Alpha channel support for newer SG3 files

## Supported Games

- Caesar 3
- Pharaoh
- Zeus: Master of Olympus
- Emperor: Rise of the Middle Kingdom

## Installation

```bash
npm install
npm run build
```

## CLI Usage

Extract all images from an SG file:

```bash
# Using npm script
npm run dev <input.sg3> [output-directory]

# After building
node dist/cli.js <input.sg3> [output-directory]

# Examples
npm run dev Zeus_Terrain.sg3
npm run dev Zeus_Terrain.sg3 ./output
```

The CLI will:
1. Load the SG file and any associated `.555` bitmap files
2. Extract all images as PNG files
3. Save them to the specified output directory (or `./extracted/<filename>/` by default)

## Web Viewer

The web viewer lets you browse SG files directly in your browser.

```bash
cd web
npm install
npm run dev
```

Then open http://localhost:5173 in your browser.

**Usage:**
1. Drag and drop `.sg2`/`.sg3` files onto the dropzone
2. Also drop any associated `.555` files (they must be loaded together)
3. Browse images in the grid view
4. Use the sidebar to switch between loaded files

## Project Structure

```
├── src/                    # Node.js CLI tool
│   ├── cli.ts             # Command-line interface
│   ├── SGFile.ts          # SG file parser
│   ├── SGBitmap.ts        # Bitmap record handler
│   ├── SGImage.ts         # Image extraction (uses Jimp)
│   └── BinaryReader.ts    # Binary file reader
│
├── web/                    # React web viewer
│   └── src/
│       ├── components/    # React components
│       ├── hooks/         # Custom React hooks
│       └── sgreader/      # Browser-compatible SG parser
│
└── sample_files/          # Test files (not in repo)
```

## SG File Format

SG files contain sprite/texture data from Sierra games:

- **Header** (680 bytes): Version info, bitmap/image counts
- **Bitmap Records**: Describe bitmap collections and external file references
- **Image Records**: Individual sprite metadata (position, size, compression)
- **Image Data**: Compressed pixel data

**Supported versions:**
- `0xcf` (207) - Caesar 3 demo SG2
- `0xd3` (211) - SG2 format
- `0xd5` (213) - SG3 format
- `0xd6` (214) - SG3 with alpha

## Tech Stack

**CLI:**
- TypeScript
- Jimp (image processing)

**Web:**
- React 19
- Vite
- Mantine v7 (UI components)
- Canvas API (image rendering)

## License

ISC
