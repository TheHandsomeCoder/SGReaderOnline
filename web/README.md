# SG Reader Online - Web Application

A modern React application for viewing image assets from Sierra city-building games (Caesar 3, Pharaoh, Zeus, Emperor).

## Features

- 🖱️ Drag & drop SG files (.sg2, .sg3, .555)
- 📁 Directory picker for bulk file loading
- 🔍 Searchable file list
- 🖼️ Grid view for decoded images
- 🎨 Dark mode support
- ⚡ Fast hot module replacement (HMR)

## Development

### Prerequisites

- Node.js 18+
- npm or yarn

### Getting Started

```bash
# Install dependencies
npm install

# Start development server with hot reloading
npm run dev

# Start dev server accessible on network
npm run dev:host
```

The application will be available at **http://localhost:5173/**

### Hot Module Replacement (HMR)

Vite provides instant hot reloading out of the box:

- **React Fast Refresh**: Component state is preserved when you edit React components
- **CSS Hot Reload**: Styles update instantly without page refresh
- **Error Overlay**: Build errors appear as an overlay in the browser

Simply save any file and watch the changes appear instantly in the browser!

### Available Scripts

- `npm run dev` - Start development server with HMR
- `npm run dev:host` - Start dev server accessible on local network
- `npm run build` - Build for production
- `npm run preview` - Preview production build locally
- `npm run lint` - Run ESLint
- `npm run type-check` - Type check without emitting files

## Building for Production

```bash
npm run build
```

The production-optimized build will be in the `dist/` directory.

## Usage

1. Open the application in your browser
2. Drag and drop SG files or use the file/folder picker
3. Include .555 files along with .sg2/.sg3 files for proper image decoding
4. Select a file from the left sidebar to view its images
5. Images are displayed in a responsive grid

## Tech Stack

- **React 18** - UI framework
- **TypeScript** - Type safety
- **Vite** - Build tool with HMR
- **Tailwind CSS v4** - Styling
- **shadcn/ui** - UI components
- **Lucide React** - Icons

## Project Structure

```
src/
├── components/
│   ├── ui/              # shadcn/ui components
│   ├── FileDropZone.tsx # File upload interface
│   ├── FileList.tsx     # Searchable file list
│   └── ImageGrid.tsx    # Image display grid
├── hooks/
│   └── useSGFiles.ts    # File management hook
├── sgreader/            # Browser-compatible SG reader
│   ├── BinaryReader.browser.ts
│   ├── SGFile.browser.ts
│   ├── SGBitmap.browser.ts
│   └── SGImage.browser.ts
└── App.tsx              # Main application
```

## Supported File Formats

- **.sg2** - Sierra Graphics 2 (Caesar 3, Pharaoh)
- **.sg3** - Sierra Graphics 3 (Zeus, Emperor)
- **.555** - Compressed bitmap data (required for image decoding)

## License

MIT
