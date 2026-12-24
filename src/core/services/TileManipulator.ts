import { AnticMode, TileLayout } from '../../types';
import { GlyphManipulator } from './GlyphManipulator';

/**
 * Edits a block of characters as one picture. The block is given by its character numbers,
 * left to right and top to bottom: one number for a single character, four for a 2x2 tile.
 */
export class TileManipulator {
  /** The 2x2 tile that contains the character, as [top left, top right, bottom left, bottom right]. */
  static getTileChars(charIndex: number, layout: TileLayout): number[] {
    if (layout === 'consecutive') {
      const first = Math.min(charIndex, 124);
      return [first, first + 1, first + 2, first + 3];
    }
    // The sheet has 16 columns and 8 rows, so a tile starts at most in column 14 and row 6.
    const column = Math.min(charIndex % 16, 14);
    const row = Math.min(Math.floor(charIndex / 16), 6);
    const first = row * 16 + column;
    return [first, first + 1, first + 16, first + 17];
  }

  static setPixel(bankData: Uint8Array, chars: number[], x: number, y: number, val: number, mode: AnticMode): void {
    const { side, charWidth, width, height } = this.measure(chars, mode);
    if (x < 0 || x >= width || y < 0 || y >= height) return;
    const char = chars[Math.floor(y / 8) * side + Math.floor(x / charWidth)];
    GlyphManipulator.setPixel(bankData, char, x % charWidth, y % 8, val, mode);
  }

  static clear(bankData: Uint8Array, chars: number[]): void {
    chars.forEach((char) => GlyphManipulator.clearGlyph(bankData, char));
  }

  static invert(bankData: Uint8Array, chars: number[]): void {
    chars.forEach((char) => GlyphManipulator.invertGlyph(bankData, char));
  }

  static shift(
    bankData: Uint8Array,
    chars: number[],
    direction: 'up' | 'down' | 'left' | 'right',
    wrap: boolean,
    mode: AnticMode
  ): void {
    const dx = direction === 'left' ? 1 : direction === 'right' ? -1 : 0;
    const dy = direction === 'up' ? 1 : direction === 'down' ? -1 : 0;
    this.remap(bankData, chars, mode, (x, y, width, height) => {
      const from = { x: x + dx, y: y + dy };
      if (wrap) return { x: (from.x + width) % width, y: (from.y + height) % height };
      return from.x >= 0 && from.x < width && from.y >= 0 && from.y < height ? from : null;
    });
  }

  static flipHorizontal(bankData: Uint8Array, chars: number[], mode: AnticMode): void {
    this.remap(bankData, chars, mode, (x, y, width) => ({ x: width - 1 - x, y }));
  }

  static flipVertical(bankData: Uint8Array, chars: number[], mode: AnticMode): void {
    this.remap(bankData, chars, mode, (x, y, _width, height) => ({ x, y: height - 1 - y }));
  }

  /** Returns 8 bytes per character. */
  static copy(bankData: Uint8Array, chars: number[]): Uint8Array {
    return Uint8Array.from(chars.flatMap((char) => Array.from(GlyphManipulator.getGlyphBytes(bankData, char))));
  }

  /** Pastes a block of the same size. */
  static paste(bankData: Uint8Array, chars: number[], clipboard: Uint8Array): void {
    chars.forEach((char, i) => GlyphManipulator.setGlyphBytes(bankData, char, clipboard.subarray(i * 8, i * 8 + 8)));
  }

  private static measure(chars: number[], mode: AnticMode) {
    const side = Math.sqrt(chars.length);
    const charWidth = mode === 2 ? 8 : 4;
    return { side, charWidth, width: side * charWidth, height: side * 8 };
  }

  /** Gives every pixel the value of the pixel that `source` points at, or 0 when it returns null. */
  private static remap(
    bankData: Uint8Array,
    chars: number[],
    mode: AnticMode,
    source: (x: number, y: number, width: number, height: number) => { x: number; y: number } | null
  ): void {
    const { side, charWidth, width, height } = this.measure(chars, mode);
    const before = new Uint8Array(bankData);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const from = source(x, y, width, height);
        const value = from
          ? GlyphManipulator.getPixel(
              before,
              chars[Math.floor(from.y / 8) * side + Math.floor(from.x / charWidth)],
              from.x % charWidth,
              from.y % 8,
              mode
            )
          : 0;
        this.setPixel(bankData, chars, x, y, value, mode);
      }
    }
  }
}
