import { AnticMode, CharacterBank, ColorRegisters, ScreenRow } from '../types';
import { getBitPair } from './bitwiseHelpers';

/*
 * Builds a stand-alone Atari program that shows the screen map.
 *
 * Memory: display list at $2000, screen codes at $2040, code after them, then the fonts,
 * each on its own 1 KB boundary (as ANTIC requires).
 *
 * The first row takes its colours and font from the OS shadow registers. Every later row that
 * differs from the one above it is set up by a display list interrupt (DLI), which has only the
 * horizontal blank to do it. That is why every DLI is unrolled and has no loops or tables.
 */

const ORIGIN = 0x2000;
const SCREEN_ADDRESS = ORIGIN + 0x40;
/** Programs loaded higher would overwrite the display the OS uses while loading. */
const MEMORY_LIMIT = 0x9c00;
const MAX_SCANLINES = 240;
const MAX_BLANK_LINES = 24;

const OS = {
  POKMSK: 0x10,
  RTCLOK_LOW: 0x14,
  ATRACT: 0x4d,
  VDSLST: 0x200,
  SDMCTL: 0x22f,
  SDLSTL: 0x230,
  COLOR0: 0x2c4,
  RUNAD: 0x2e0,
  CHACT: 0x2f3,
  CHBAS: 0x2f4,
};

const HW = {
  COLPF0: 0xd016,
  COLPF1: 0xd017,
  COLPF2: 0xd018,
  COLPF3: 0xd019,
  COLBK: 0xd01a,
  IRQEN: 0xd20e,
  CHBASE: 0xd409,
  WSYNC: 0xd40a,
  NMIEN: 0xd40e,
};

const lo = (value: number) => value & 0xff;
const hi = (value: number) => (value >> 8) & 0xff;

// The few 6502 instructions the program needs.
const ldaImm = (v: number) => [0xa9, lo(v)];
const ldxImm = (v: number) => [0xa2, lo(v)];
const ldyImm = (v: number) => [0xa0, lo(v)];
const staAbs = (a: number) => [0x8d, lo(a), hi(a)];
const stxAbs = (a: number) => [0x8e, lo(a), hi(a)];
const styAbs = (a: number) => [0x8c, lo(a), hi(a)];
const jmp = (a: number) => [0x4c, lo(a), hi(a)];
const RTI = [0x40];

export interface XexExportSource {
  banks: Record<string, CharacterBank>;
  screenRows: ScreenRow[];
}

export interface XexExport {
  data: Uint8Array;
  /** Rows whose top scan line may show one colour of the row above, counted from 0. */
  imperfectRows: number[];
}

type Write = [address: number, value: number];
type PlayfieldRegister = 'COLPF0' | 'COLPF1' | 'COLPF2' | 'COLPF3';

const PLAYFIELD: PlayfieldRegister[] = ['COLPF0', 'COLPF1', 'COLPF2', 'COLPF3'];

/** An interrupt has time for five register writes before the picture starts. */
const MAX_WRITES_IN_BLANK = 5;

interface RowSetup {
  fontPage: number;
  colors: ColorRegisters;
  /** How many pixels of the top scan line, and of the whole row, use each playfield colour. */
  topLine: Record<PlayfieldRegister, number>;
  total: Record<PlayfieldRegister, number>;
}

const rowScanlines = (mode: AnticMode) => (mode === 5 ? 16 : 8);

function countColors(row: ScreenRow, bank: CharacterBank, lines: number): Record<PlayfieldRegister, number> {
  const counts = { COLPF0: 0, COLPF1: 0, COLPF2: 0, COLPF3: 0 };
  // Hires mixes the hue of COLPF2 with the luminance of COLPF1, so it always needs both.
  if (row.mode === 2) return { ...counts, COLPF1: 1, COLPF2: 1 };

  for (const code of row.charData) {
    for (let line = 0; line < lines; line++) {
      const byte = bank.data[(code & 0x7f) * 8 + line];
      for (let x = 0; x < 4; x++) {
        const pair = getBitPair(byte, x);
        if (pair === 1) counts.COLPF0++;
        else if (pair === 2) counts.COLPF1++;
        else if (pair === 3) counts[code & 0x80 ? 'COLPF3' : 'COLPF2']++;
      }
    }
  }
  return counts;
}

/**
 * A colour that a row does not show can already hold the value the rows below need.
 * This moves work away from the busy moments when many registers change at once.
 */
function anticipateColors(setups: RowSetup[]): void {
  for (let i = setups.length - 2; i >= 0; i--) {
    for (const register of PLAYFIELD) {
      if (setups[i].total[register] === 0) setups[i].colors[register] = setups[i + 1].colors[register];
    }
  }
}

/**
 * Register writes that turn the previous row's setup into this one's, most urgent first.
 *
 * Playfield colours can change as soon as the previous line's picture ends, while the border
 * (COLBK) is still visible for a moment longer, so two of them go before it. The colour least
 * visible in the row's top scan line goes last, where being late does the least harm.
 */
function rowWrites(previous: RowSetup, next: RowSetup): { writes: Write[]; isImperfect: boolean } {
  const playfield = PLAYFIELD.filter((r) => previous.colors[r] !== next.colors[r]).sort(
    (a, b) => next.topLine[b] - next.topLine[a]
  );
  const toWrite = (r: PlayfieldRegister): Write => [HW[r], next.colors[r]];

  const writes: Write[] = playfield.slice(0, 2).map(toWrite);
  if (previous.fontPage !== next.fontPage) writes.push([HW.CHBASE, next.fontPage]);
  if (previous.colors.COLBAK !== next.colors.COLBAK) {
    writes.splice(Math.min(2, writes.length), 0, [HW.COLBK, next.colors.COLBAK]);
  }
  writes.push(...playfield.slice(2).map(toWrite));

  const last = playfield[playfield.length - 1];
  return { writes, isImperfect: writes.length > MAX_WRITES_IN_BLANK && next.topLine[last] > 0 };
}

function dliCode(writes: Write[], currentHandler: number, nextHandler: number): number[] {
  // The main program keeps nothing in A, X and Y, so the handler does not save them.
  const loads = [ldaImm, ldxImm, ldyImm];
  const stores = [staAbs, stxAbs, styAbs];
  const preloaded = writes.slice(0, 3);
  return [
    ...preloaded.flatMap(([, value], i) => loads[i](value)),
    ...staAbs(HW.WSYNC),
    ...preloaded.flatMap(([address], i) => stores[i](address)),
    ...writes.slice(3).flatMap(([address, value]) => [...ldaImm(value), ...staAbs(address)]),
    ...(lo(currentHandler) !== lo(nextHandler) ? [...ldaImm(lo(nextHandler)), ...staAbs(OS.VDSLST)] : []),
    ...(hi(currentHandler) !== hi(nextHandler) ? [...ldaImm(hi(nextHandler)), ...staAbs(OS.VDSLST + 1)] : []),
    ...RTI,
  ];
}

/** Handlers point at each other, so their addresses are settled by repeating until stable. */
function buildDliChain(handlers: Write[][], start: number): { code: number[]; first: number } {
  let addresses = handlers.map(() => start);
  for (;;) {
    const codes = handlers.map((writes, i) => dliCode(writes, addresses[i], addresses[(i + 1) % handlers.length]));
    let next = start;
    const placed = codes.map((code) => {
      const address = next;
      next += code.length;
      return address;
    });
    if (placed.every((address, i) => address === addresses[i])) return { code: codes.flat(), first: start };
    addresses = placed;
  }
}

function mainCode(address: number, first: RowSetup, firstDli: number | null): number[] {
  const set = (target: number, value: number) => [...ldaImm(value), ...staAbs(target)];
  const code = [
    // No keyboard or timer interrupts, screen off, then wait for the next frame.
    ...ldaImm(0),
    ...[0x85, OS.POKMSK],
    ...staAbs(HW.IRQEN),
    ...staAbs(OS.SDMCTL),
    ...[0xa5, OS.RTCLOK_LOW], // lda RTCLOK+2
    ...[0xc5, OS.RTCLOK_LOW], // wait: cmp RTCLOK+2
    ...[0xf0, 0xfc], //           beq wait
    ...set(OS.SDLSTL, lo(ORIGIN)),
    ...set(OS.SDLSTL + 1, hi(ORIGIN)),
    ...set(OS.CHACT, 2),
    ...set(OS.CHBAS, first.fontPage),
    ...[first.colors.COLPF0, first.colors.COLPF1, first.colors.COLPF2, first.colors.COLPF3, first.colors.COLBAK].flatMap(
      (color, i) => set(OS.COLOR0 + i, color)
    ),
    ...(firstDli === null
      ? []
      : [...set(OS.VDSLST, lo(firstDli)), ...set(OS.VDSLST + 1, hi(firstDli)), ...set(HW.NMIEN, 0xc0)]),
    ...set(OS.SDMCTL, 0x22),
  ];
  // loop: lsr ATRACT keeps the OS from cycling the colours after a few idle minutes.
  const loop = address + code.length;
  return [...code, 0x46, OS.ATRACT, ...jmp(loop)];
}

function segment(address: number, data: ArrayLike<number>): number[] {
  const end = address + data.length - 1;
  return [lo(address), hi(address), lo(end), hi(end), ...Array.from(data)];
}

/**
 * Generates an Atari executable (.xex) that displays the screen map.
 * Throws when the screen cannot be shown on a real Atari.
 */
export function generateXex({ banks, screenRows }: XexExportSource): XexExport {
  if (screenRows.length === 0) throw new Error('Mapa ekranu nie ma żadnych wierszy.');

  const scanlines = screenRows.reduce((sum, r) => sum + rowScanlines(r.mode), 0);
  if (scanlines > MAX_SCANLINES) {
    throw new Error(
      `Ekran ma ${scanlines} linii, a Atari wyświetla najwyżej ${MAX_SCANLINES}. Usuń część wierszy (Antic 5 zajmuje 16 linii, pozostałe tryby 8).`
    );
  }

  const usedBankIds = [...new Set(screenRows.map((r) => r.bankId))];
  const screen = screenRows.flatMap((r) => Array.from(r.charData));
  const codeAddress = SCREEN_ADDRESS + screen.length;

  // Code length does not depend on the font pages, except through skipped equal writes,
  // which only compare banks with each other. So fonts can be placed after measuring the code.
  const build = (fontAddress: number) => {
    const setups = screenRows.map(
      (r): RowSetup => ({
        fontPage: hi(fontAddress + usedBankIds.indexOf(r.bankId) * 0x400),
        colors: { ...r.colorRegisters },
        topLine: countColors(r, banks[r.bankId], 1),
        total: countColors(r, banks[r.bankId], 8),
      })
    );
    anticipateColors(setups);
    const changes = setups.map((setup, i) =>
      i === 0 ? { writes: [], isImperfect: false } : rowWrites(setups[i - 1], setup)
    );
    const handlers = changes.map((c) => c.writes).filter((w) => w.length > 0);
    const dli = buildDliChain(handlers, codeAddress);
    const mainAddress = codeAddress + dli.code.length;
    return {
      changes,
      mainAddress,
      code: [...dli.code, ...mainCode(mainAddress, setups[0], handlers.length > 0 ? dli.first : null)],
    };
  };

  const fontAddress = Math.ceil((codeAddress + build(0).code.length) / 0x400) * 0x400;
  const { changes, mainAddress, code } = build(fontAddress);
  if (fontAddress + usedBankIds.length * 0x400 > MEMORY_LIMIT) {
    throw new Error(`Ekran używa ${usedBankIds.length} banków znaków. Tyle fontów nie zmieści się w pamięci Atari.`);
  }

  const blankLines = Math.min(MAX_BLANK_LINES, MAX_SCANLINES - scanlines);
  const displayList: number[] = new Array(blankLines / 8).fill(0x70);
  screenRows.forEach((r, i) => {
    const nextRowNeedsDli = (changes[i + 1]?.writes.length ?? 0) > 0;
    const loadsAddress = i === 0;
    displayList.push(r.mode | (nextRowNeedsDli ? 0x80 : 0) | (loadsAddress ? 0x40 : 0));
    if (loadsAddress) displayList.push(lo(SCREEN_ADDRESS), hi(SCREEN_ADDRESS));
  });
  displayList.push(0x41, lo(ORIGIN), hi(ORIGIN));

  const data = new Uint8Array([
    0xff,
    0xff,
    ...segment(ORIGIN, displayList),
    ...segment(SCREEN_ADDRESS, [...screen, ...code]),
    ...usedBankIds.flatMap((id, i) => segment(fontAddress + i * 0x400, banks[id].data)),
    ...segment(OS.RUNAD, [lo(mainAddress), hi(mainAddress)]),
  ]);

  return { data, imperfectRows: changes.flatMap((c, i) => (c.isImperfect ? [i] : [])) };
}
