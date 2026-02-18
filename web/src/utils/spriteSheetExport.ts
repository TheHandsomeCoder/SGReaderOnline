// Isometric tile height for Godot compatibility
const TILE_HEIGHT = 30;

export interface SpriteInfo {
  id: number;
  imageData: ImageData;
  offsetX: number;
  offsetY: number;
  width: number;
  height: number;
}

interface CellDimensions {
  cellWidth: number;
  cellHeight: number;
  minOffsetX: number;
  minOffsetY: number;
}

interface GridLayout {
  columns: number;
  rows: number;
}

/**
 * Calculate the unified cell size that encompasses all sprites when positioned by their animation offsets.
 * This ensures animation frames align correctly when played back.
 */
export function calculateUnifiedCellSize(sprites: SpriteInfo[]): CellDimensions {
  if (sprites.length === 0) {
    return { cellWidth: 0, cellHeight: 0, minOffsetX: 0, minOffsetY: 0 };
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const sprite of sprites) {
    // The sprite's top-left is at (offsetX, offsetY) relative to the anchor
    // The sprite's bottom-right is at (offsetX + width, offsetY + height)
    minX = Math.min(minX, sprite.offsetX);
    minY = Math.min(minY, sprite.offsetY);
    maxX = Math.max(maxX, sprite.offsetX + sprite.width);
    maxY = Math.max(maxY, sprite.offsetY + sprite.height);
  }

  return {
    cellWidth: maxX - minX,
    cellHeight: maxY - minY,
    minOffsetX: minX,
    minOffsetY: minY,
  };
}

/**
 * Calculate grid layout - uses horizontal strip (all sprites in one row).
 */
export function calculateGridLayout(spriteCount: number, _cellWidth: number, _cellHeight: number): GridLayout {
  if (spriteCount === 0) {
    return { columns: 0, rows: 0 };
  }

  // Horizontal strip: all sprites in a single row
  return { columns: spriteCount, rows: 1 };
}

/**
 * Generate a sprite sheet from the given sprites.
 * For isometric sprites, we align at the bottom of each cell so
 * building/growth animations appear correctly.
 */
export async function generateSpriteSheet(sprites: SpriteInfo[]): Promise<Blob> {
  if (sprites.length === 0) {
    throw new Error('No sprites to export');
  }

  // Find the maximum dimensions across all sprites
  const maxWidth = Math.max(...sprites.map(s => s.width));
  const rawMaxHeight = Math.max(...sprites.map(s => s.height));
  // Round height up to nearest tile boundary for Godot compatibility
  const maxHeight = Math.ceil(rawMaxHeight / TILE_HEIGHT) * TILE_HEIGHT;

  // Handle edge case where all sprites have zero dimensions
  if (maxWidth === 0 || maxHeight === 0) {
    throw new Error('Cannot create sprite sheet: all sprites have zero dimensions');
  }

  // Calculate grid layout
  const { columns, rows } = calculateGridLayout(sprites.length, maxWidth, maxHeight);

  // Create canvas
  const canvas = document.createElement('canvas');
  canvas.width = columns * maxWidth;
  canvas.height = rows * maxHeight;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Failed to get canvas 2D context');
  }

  // Fill with transparent background
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Place each sprite - align at bottom-center of each cell
  sprites.forEach((sprite, index) => {
    const col = index % columns;
    const row = Math.floor(index / columns);

    // Cell top-left position
    const cellX = col * maxWidth;
    const cellY = row * maxHeight;

    // Center horizontally, align to bottom vertically
    const spriteX = cellX + Math.floor((maxWidth - sprite.width) / 2);
    const spriteY = cellY + (maxHeight - sprite.height);

    // Draw the sprite
    ctx.putImageData(sprite.imageData, spriteX, spriteY);
  });

  // Convert to blob
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) {
        resolve(blob);
      } else {
        reject(new Error('Failed to create blob from canvas'));
      }
    }, 'image/png');
  });
}

/**
 * Trigger a browser download for the given blob.
 */
export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
