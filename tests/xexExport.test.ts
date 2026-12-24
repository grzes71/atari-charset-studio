import { describe, expect, it } from 'vitest';
import { AnticMode, CharacterBank, ColorRegisters, ScreenRow } from '../src/types';
import { generateXex } from '../src/utils/xexExport';

const base: ColorRegisters = { COLBAK: 0x00, COLPF0: 0x28, COLPF1: 0xca, COLPF2: 0x94, COLPF3: 0x46 };

const bank = (id: string, fill: number): CharacterBank => ({ id, name: id, data: new Uint8Array(1024).fill(fill) });
// %00011011: every multicolour character shows the background and all of its colours.
const banks = { a: bank('a', 0x1b), b: bank('b', 0xe4), empty: bank('empty', 0) };

function row(mode: AnticMode, bankId: string, colors: Partial<ColorRegisters> = {}): ScreenRow {
  // Alternating inverse characters make both COLPF2 and COLPF3 visible.
  const charData = Uint8Array.from({ length: 40 }, (_, i) => (i % 2 ? 0x80 | i : i));
  return { id: 'r', mode, bankId, charData, colorRegisters: { ...base, ...colors } };
}

const REGISTERS: Record<number, string> = {
  0xd016: 'COLPF0', 0xd017: 'COLPF1', 0xd018: 'COLPF2', 0xd019: 'COLPF3', 0xd01a: 'COLBAK', 0xd409: 'CHBASE',
};
const SHADOWS: Record<number, string> = {
  0x2c4: 'COLPF0', 0x2c5: 'COLPF1', 0x2c6: 'COLPF2', 0x2c7: 'COLPF3', 0x2c8: 'COLBAK', 0x2f4: 'CHBASE',
};

/** Loads the file and runs it on a tiny 6502, one frame, noting the setup and data of every row. */
function run(xex: Uint8Array) {
  const mem = new Uint8Array(65536);
  const segments: [number, number][] = [];
  expect([xex[0], xex[1]]).toEqual([0xff, 0xff]);
  for (let i = 2; i < xex.length; ) {
    const start = xex[i] | (xex[i + 1] << 8);
    const end = xex[i + 2] | (xex[i + 3] << 8);
    for (const [s, e] of segments) expect(start > e || end < s, 'segments overlap').toBe(true);
    segments.push([start, end]);
    mem.set(xex.subarray(i + 4, i + 5 + end - start), start);
    i += 5 + end - start;
  }
  const word = (a: number) => mem[a] | (mem[a + 1] << 8);

  const execute = (start: number) => {
    let pc = start;
    const reg = { a: 0, x: 0, y: 0 };
    for (let steps = 0; steps < 200; steps++) {
      const op = mem[pc];
      if (op === 0xa9) reg.a = mem[pc + 1];
      else if (op === 0xa2) reg.x = mem[pc + 1];
      else if (op === 0xa0) reg.y = mem[pc + 1];
      else if (op === 0x8d) mem[word(pc + 1)] = reg.a;
      else if (op === 0x8e) mem[word(pc + 1)] = reg.x;
      else if (op === 0x8c) mem[word(pc + 1)] = reg.y;
      else if (op === 0x85) mem[mem[pc + 1]] = reg.a;
      else if (op === 0x40 || op === 0x4c) return;
      else if (![0xa5, 0xc5, 0xf0, 0x46].includes(op)) throw new Error(`opcode ${op.toString(16)} at ${pc}`);
      pc += [0x8d, 0x8e, 0x8c].includes(op) ? 3 : 2;
    }
    throw new Error('code does not end');
  };

  execute(word(0x2e0));
  const firstHandler = word(0x200);
  const state: Record<string, number> = {};
  for (const [address, name] of Object.entries(SHADOWS)) state[name] = mem[Number(address)];

  const rows: (Record<string, number> & { mode: number })[] = [];
  let blankLines = 0;
  let screen = 0;
  let pc = word(0x230);
  for (; mem[pc] !== 0x41; pc++) {
    const op = mem[pc];
    if (op === 0x70) {
      blankLines += 8;
      continue;
    }
    if (op & 0x40) {
      screen = word(pc + 1);
      pc += 2;
    }
    rows.push({ mode: op & 0x0f, screen, ...state } as (typeof rows)[number]);
    screen += 40;
    if (op & 0x80) {
      execute(word(0x200));
      for (const [address, name] of Object.entries(REGISTERS)) {
        if (mem[Number(address)] !== 0 || name in state) state[name] = mem[Number(address)] || state[name];
      }
    }
  }
  expect(word(pc + 1), 'display list loops').toBe(word(0x230));
  expect(word(0x200), 'last handler points back at the first').toBe(firstHandler);
  return { mem, rows, blankLines, segments, nmien: mem[0xd40e] };
}

describe('generateXex', () => {
  it('shows every row with its own mode, characters, font and colours', () => {
    const screenRows = [
      row(4, 'a'),
      row(4, 'a'),
      row(5, 'b', { COLBAK: 0x34, COLPF0: 0x12, COLPF1: 0x56, COLPF2: 0x78, COLPF3: 0x9a }),
      row(2, 'a', { COLPF1: 0x0e, COLPF2: 0x62 }),
      row(4, 'b', { COLBAK: 0x72 }),
    ];
    const { mem, rows, nmien } = run(generateXex({ banks, screenRows }).data);

    expect(nmien).toBe(0xc0);
    expect(rows).toHaveLength(screenRows.length);
    rows.forEach((shown, i) => {
      const want = screenRows[i];
      const visible = want.mode === 2 ? (['COLPF1', 'COLPF2'] as const) : (['COLPF0', 'COLPF1', 'COLPF2', 'COLPF3'] as const);
      expect(shown.mode).toBe(want.mode);
      expect(shown.CHBASE % 4, 'font on a 1 KB boundary').toBe(0);
      expect(mem.slice(shown.CHBASE * 256, shown.CHBASE * 256 + 1024)).toEqual(banks[want.bankId as 'a'].data);
      expect(mem.slice(shown.screen, shown.screen + 40)).toEqual(want.charData);
      if (want.colorRegisters.COLBAK) expect(shown.COLBAK).toBe(want.colorRegisters.COLBAK);
      for (const register of visible) expect(shown[register], `row ${i} ${register}`).toBe(want.colorRegisters[register]);
    });
  });

  it('leaves interrupts off when all rows look the same', () => {
    const { nmien, blankLines, segments } = run(generateXex({ banks, screenRows: [row(4, 'a'), row(4, 'a')] }).data);
    expect(nmien).toBe(0);
    expect(blankLines).toBe(24);
    expect(segments, 'display list, screen with code, one font, run address').toHaveLength(4);
  });

  it('fits 30 rows by dropping the blank lines and refuses more', () => {
    const thirty = Array.from({ length: 30 }, () => row(4, 'a'));
    const { rows, blankLines } = run(generateXex({ banks, screenRows: thirty }).data);
    expect(rows).toHaveLength(30);
    expect(blankLines).toBe(0);
    expect(() => generateXex({ banks, screenRows: [...thirty, row(2, 'a')] })).toThrow('248 linii');
    expect(() => generateXex({ banks, screenRows: [] })).toThrow('nie ma żadnych wierszy');
  });

  it('refuses more fonts than fit in memory', () => {
    const many = Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`f${i}`, bank(`f${i}`, i)]));
    const screenRows = Object.keys(many).map((id) => row(4, id));
    expect(() => generateXex({ banks: many, screenRows })).toThrow('30 banków');
  });

  it('reports rows where the font, the border and all four colours change at once', () => {
    const other = { COLBAK: 0x34, COLPF0: 0x12, COLPF1: 0x56, COLPF2: 0x78, COLPF3: 0x9a };
    const imperfect = (second: ScreenRow) => generateXex({ banks, screenRows: [row(4, 'a'), second] }).imperfectRows;
    expect(imperfect(row(4, 'b', other))).toEqual([1]);
    expect(imperfect(row(4, 'a', other))).toEqual([]);
    expect(imperfect(row(4, 'empty', other)), 'colours that are not shown do not count').toEqual([]);
  });
});
