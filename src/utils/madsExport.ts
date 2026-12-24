import { CharacterBank, ColorRegisters, ScreenRow } from '../types';

export interface MadsExportSource {
  banks: Record<string, CharacterBank>;
  activeBankId: string;
  screenRows: ScreenRow[];
}

export interface MadsExportOptions {
  fonts: 'all' | 'active' | 'none';
  screen: boolean;
  colors: boolean;
}

const COLOR_TABLES: { label: string; register: keyof ColorRegisters }[] = [
  { label: 'color_bak', register: 'COLBAK' },
  { label: 'color_pf0', register: 'COLPF0' },
  { label: 'color_pf1', register: 'COLPF1' },
  { label: 'color_pf2', register: 'COLPF2' },
  { label: 'color_pf3', register: 'COLPF3' },
];

const hexByte = (value: number) => `$${(value & 0xff).toString(16).toUpperCase().padStart(2, '0')}`;
const dta = (bytes: Iterable<number>) => `    dta ${Array.from(bytes, hexByte).join(',')}`;

/** Splits a table into lines of 16 values, so that long screens stay readable. */
function dtaTable(items: string[]): string[] {
  const lines: string[] = [];
  for (let i = 0; i < items.length; i += 16) lines.push(`    dta ${items.slice(i, i + 16).join(',')}`);
  return lines;
}

/**
 * Turns bank names into unique labels. Lower case only, because MADS ignores letter case.
 */
function createFontLabels(banks: CharacterBank[]): Map<string, string> {
  const labels = new Map<string, string>();
  const used = new Set<string>();
  for (const bank of banks) {
    const slug = bank.name
      .toLowerCase()
      .replace(/ł/g, 'l')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');
    const base = `font_${slug || 'bank'}`;
    let label = base;
    for (let n = 2; used.has(label); n++) label = `${base}_${n}`;
    used.add(label);
    labels.set(bank.id, label);
  }
  return labels;
}

/** The character a screen code shows in the standard font, where ASCII has one. */
function describeScreenCode(code: number): string {
  if (code === 60) return ''; // A backslash separates statements in MADS, so keep it out of comments.
  if (code < 64) return ` ${String.fromCharCode(code + 32)}`;
  if (code > 96 && code < 123) return ` ${String.fromCharCode(code)}`;
  return '';
}

function fontLines(bank: CharacterBank, label: string): string[] {
  const lines = ['', `; Font: ${bank.name.replace(/\s+/g, ' ')}`, '    .align $400', label];
  for (let code = 0; code < 128; code++) {
    const bytes = bank.data.subarray(code * 8, code * 8 + 8);
    lines.push(`${dta(bytes)} ; ${hexByte(code)}${describeScreenCode(code)}`.trimEnd());
  }
  return lines;
}

/**
 * Generates MADS source with the project data. It contains no code and no `org`,
 * so it can be included anywhere with `icl`.
 */
export function generateMads(source: MadsExportSource, options: MadsExportOptions): string {
  const { banks, activeBankId, screenRows } = source;
  const allBanks = Object.values(banks);
  const exported =
    options.fonts === 'all' ? allBanks : options.fonts === 'active' ? allBanks.filter((b) => b.id === activeBankId) : [];
  const labels = createFontLabels(exported);

  const lines = [
    '; Atari Charset Studio - dane dla MADS',
    "; Dolacz do programu: icl 'nazwa_pliku.asm'",
  ];

  for (const bank of exported) {
    lines.push(...fontLines(bank, labels.get(bank.id)!));
  }

  if (options.screen || options.colors) {
    lines.push('', `screen_height = ${screenRows.length}`);
  }

  if (options.screen) {
    lines.push('screen_width = 40', '', '; Kody ekranowe, 40 bajtow na wiersz', 'screen_data');
    lines.push(...screenRows.map((r) => dta(r.charData)));
    lines.push('', '; Tryb ANTIC kazdego wiersza', 'screen_mode');
    lines.push(...dtaTable(screenRows.map((r) => hexByte(r.mode))));

    if (screenRows.every((r) => labels.has(r.bankId))) {
      lines.push('', '; Font kazdego wiersza: wartosc dla CHBASE', 'screen_font');
      lines.push(...dtaTable(screenRows.map((r) => `>${labels.get(r.bankId)}`)));
    }
  }

  if (options.colors) {
    lines.push('', '; Kolory kazdego wiersza');
    for (const { label, register } of COLOR_TABLES) {
      lines.push(label, ...dtaTable(screenRows.map((r) => hexByte(r.colorRegisters[register]))));
    }
  }

  return `${lines.join('\n')}\n`;
}
