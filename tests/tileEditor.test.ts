import { beforeEach, describe, expect, it } from 'vitest';
import { GlyphManipulator } from '../src/core/services/GlyphManipulator';
import { TileManipulator } from '../src/core/services/TileManipulator';
import { getEditedChars, useAppStore } from '../src/store/appStore';
import { AnticMode } from '../src/types';

const initial = useAppStore.getInitialState();
const store = () => useAppStore.getState();
const bankData = () => store().banks[store().activeBankId].data;

/** The tile as rows of pixel values. */
function picture(data: Uint8Array, chars: number[], mode: AnticMode): string[] {
  const width = mode === 2 ? 8 : 4;
  const side = Math.sqrt(chars.length);
  return Array.from({ length: side * 8 }, (_, y) =>
    Array.from({ length: side * width }, (_, x) =>
      GlyphManipulator.getPixel(data, chars[Math.floor(y / 8) * side + Math.floor(x / width)], x % width, y % 8, mode)
    ).join('')
  );
}

const random = () => Uint8Array.from({ length: 1024 }, (_, i) => (i * 73 + (i >> 3) * 31) & 0xff);
const reversed = (row: string) => [...row].reverse().join('');

describe('getTileChars', () => {
  it('always gives four different characters that include the selected one', () => {
    for (const layout of ['sheet', 'consecutive'] as const) {
      for (let char = 0; char < 128; char++) {
        const chars = TileManipulator.getTileChars(char, layout);
        expect(chars).toContain(char);
        expect(new Set(chars).size).toBe(4);
        expect(Math.max(...chars)).toBeLessThan(128);
      }
    }
    expect(TileManipulator.getTileChars(33, 'sheet')).toEqual([33, 34, 49, 50]);
    expect(TileManipulator.getTileChars(33, 'consecutive')).toEqual([33, 34, 35, 36]);
    expect(TileManipulator.getTileChars(127, 'sheet')).toEqual([110, 111, 126, 127]);
  });
});

describe.each([[2], [4]] as [AnticMode][])('TileManipulator in Antic %i', (mode) => {
  const chars = [33, 34, 49, 50];

  it('moves and flips the four characters as one picture and leaves the others alone', () => {
    const source = random();
    const before = picture(source, chars, mode);
    const blank = '0'.repeat(before[0].length);
    const after = (change: (data: Uint8Array) => void) => {
      const data = new Uint8Array(source);
      change(data);
      for (let i = 0; i < 1024; i++) if (!chars.includes(i >> 3)) expect(data[i]).toBe(source[i]);
      return picture(data, chars, mode);
    };

    expect(after((d) => TileManipulator.flipHorizontal(d, chars, mode))).toEqual(before.map(reversed));
    expect(after((d) => TileManipulator.flipVertical(d, chars, mode))).toEqual([...before].reverse());
    expect(after((d) => TileManipulator.shift(d, chars, 'left', true, mode))).toEqual(before.map((r) => r.slice(1) + r[0]));
    expect(after((d) => TileManipulator.shift(d, chars, 'right', false, mode))).toEqual(before.map((r) => '0' + r.slice(0, -1)));
    expect(after((d) => TileManipulator.shift(d, chars, 'up', false, mode))).toEqual([...before.slice(1), blank]);
    expect(after((d) => TileManipulator.shift(d, chars, 'down', true, mode))).toEqual([before[15], ...before.slice(0, 15)]);
  });

  it('moves and flips a single character within its own 8 bytes', () => {
    const source = random();
    const before = picture(source, [5], mode);
    const data = new Uint8Array(source);
    TileManipulator.shift(data, [5], 'left', true, mode);
    expect(picture(data, [5], mode)).toEqual(before.map((r) => r.slice(1) + r[0]));
    TileManipulator.shift(data, [5], 'right', true, mode);
    TileManipulator.flipVertical(data, [5], mode);
    expect(picture(data, [5], mode)).toEqual([...before].reverse());
  });
});

describe('tile mode in the store', () => {
  beforeEach(() => {
    useAppStore.setState(
      {
        ...initial,
        banks: { b: { id: 'b', name: 'b', data: new Uint8Array(1024) } },
        activeBankId: 'b',
        screenRows: initial.screenRows.map((r) => ({ ...r, bankId: 'b', charData: new Uint8Array(40) })),
        selectedCharIndex: 1,
      },
      true
    );
    store().setIsTileMode(true);
  });

  it('draws across the character borders', () => {
    store().setGlyphPixel(7, 7, 1);
    store().setGlyphPixel(8, 7, 1);
    store().setGlyphPixel(7, 8, 1);
    store().setGlyphPixel(8, 8, 1);
    store().setGlyphPixel(16, 0, 1);
    expect(bankData()[1 * 8 + 7]).toBe(0x01);
    expect(bankData()[2 * 8 + 7]).toBe(0x80);
    expect(bankData()[17 * 8]).toBe(0x01);
    expect(bankData()[18 * 8]).toBe(0x80);
    expect(bankData().filter((b) => b !== 0)).toHaveLength(4);
  });

  it('copies a whole tile, also between layouts, and undoes in one step', () => {
    store().invertGlyph();
    store().setGlyphPixel(0, 0, 0);
    store().copyGlyph();
    store().setTileLayout('consecutive');
    store().setSelectedCharIndex(40);
    store().pasteGlyph();
    const tile = (chars: number[]) => chars.map((c) => Array.from(bankData().slice(c * 8, c * 8 + 8)));
    expect(tile([40, 41, 42, 43])).toEqual(tile([1, 2, 17, 18]));
    expect(bankData()[40 * 8]).toBe(0x7f);
    store().undo();
    expect(tile([40, 41, 42, 43]).flat().every((b) => b === 0)).toBe(true);
  });

  it('does not paste a tile into a single character or the other way round', () => {
    store().invertGlyph();
    store().copyGlyph();
    store().setIsTileMode(false);
    store().setSelectedCharIndex(60);
    store().pasteGlyph();
    expect(bankData()[60 * 8]).toBe(0);
    expect(getEditedChars(store())).toEqual([60]);
  });

  it('stamps the tile on the map, inverse if asked, and cuts it off at the edges', () => {
    store().stampSelection(2, 5);
    expect([...store().screenRows[2].charData.slice(5, 7)]).toEqual([1, 2]);
    expect([...store().screenRows[3].charData.slice(5, 7)]).toEqual([17, 18]);
    store().setIsInverseActive(true);
    store().stampSelection(store().screenRows.length - 1, 39);
    expect(store().screenRows.at(-1)!.charData[39]).toBe(0x81);
    store().stampSelection(0, -1);
    expect([...store().screenRows[0].charData.slice(0, 2)]).toEqual([0x82, 0]);
  });
});
