import { describe, expect, it } from 'vitest';
import { ScreenRow } from '../src/types';
import { generateMads, MadsExportSource } from '../src/utils/madsExport';

const colors = { COLBAK: 0x00, COLPF0: 0x28, COLPF1: 0xca, COLPF2: 0x94, COLPF3: 0x46 };

function row(mode: 2 | 4 | 5, bankId: string, fill: number, COLBAK = 0): ScreenRow {
  return { id: `r${fill}`, mode, bankId, charData: new Uint8Array(40).fill(fill), colorRegisters: { ...colors, COLBAK } };
}

const source: MadsExportSource = {
  activeBankId: 'b',
  banks: {
    a: { id: 'a', name: 'Żółta Łódź 1', data: Uint8Array.from({ length: 1024 }, (_, i) => i & 0xff) },
    b: { id: 'b', name: 'żółta-łódź 1', data: new Uint8Array(1024).fill(0xa5) },
    c: { id: 'c', name: '???\n nop', data: new Uint8Array(1024) },
  },
  screenRows: [row(2, 'a', 0x21), row(4, 'b', 0xff, 0x34), row(5, 'c', 7)],
};

/** Assembles the subset of MADS the generator emits: labels, `.align`, `=` and `dta`. */
function assemble(asm: string, org: number) {
  const labels: Record<string, number> = {};
  const memory: number[] = [];
  const pending: { at: number; label: string }[] = [];

  for (const raw of asm.split('\n')) {
    const line = raw.replace(/;.*$/, '').trimEnd();
    if (!line) continue;
    const constant = line.match(/^(\w+) = (\d+)$/);
    const label = line.match(/^([a-z_]\w*)$/);
    const align = line.match(/^\s+\.align \$([0-9A-F]+)$/);
    const data = line.match(/^\s+dta (.+)$/);
    if (constant) labels[constant[1]] = Number(constant[2]);
    else if (label) {
      expect(labels[label[1]], `duplicate label ${label[1]}`).toBeUndefined();
      labels[label[1]] = org + memory.length;
    } else if (align) {
      while ((org + memory.length) % parseInt(align[1], 16) !== 0) memory.push(0);
    } else if (data) {
      for (const item of data[1].split(',')) {
        if (item.startsWith('>')) pending.push({ at: memory.length, label: item.slice(1) });
        else expect(item).toMatch(/^\$[0-9A-F]{2}$/);
        memory.push(item.startsWith('>') ? 0 : parseInt(item.slice(1), 16));
      }
    } else throw new Error(`Unexpected line: ${raw}`);
  }
  for (const { at, label } of pending) {
    expect(labels[label], `undefined label ${label}`).toBeDefined();
    memory[at] = labels[label] >> 8;
  }
  const read = (label: string, length: number) => {
    expect(labels[label], `undefined label ${label}`).toBeDefined();
    return memory.slice(labels[label] - org, labels[label] - org + length);
  };
  return { labels, read };
}

const everything = { fonts: 'all', screen: true, colors: true } as const;

describe('MADS export', () => {
  it('assembles back to exactly the same fonts, each on a 1 KB boundary', () => {
    const { labels, read } = assemble(generateMads(source, everything), 0x4123);

    expect(read('font_zolta_lodz_1', 1024)).toEqual(Array.from(source.banks.a.data));
    expect(read('font_zolta_lodz_1_2', 1024)).toEqual(Array.from(source.banks.b.data));
    expect(read('font_nop', 1024)).toEqual(Array.from(source.banks.c.data));
    for (const label of ['font_zolta_lodz_1', 'font_zolta_lodz_1_2', 'font_nop']) {
      expect(labels[label] % 1024).toBe(0);
    }
  });

  it('exports the screen with a mode and a font page for every row', () => {
    const { labels, read } = assemble(generateMads(source, everything), 0x4000);

    expect(labels.screen_width).toBe(40);
    expect(labels.screen_height).toBe(3);
    expect(read('screen_data', 120)).toEqual(source.screenRows.flatMap((r) => Array.from(r.charData)));
    expect(read('screen_mode', 3)).toEqual([2, 4, 5]);
    expect(read('screen_font', 3)).toEqual(
      ['font_zolta_lodz_1', 'font_zolta_lodz_1_2', 'font_nop'].map((l) => labels[l] >> 8)
    );
  });

  it('exports the colours of every row', () => {
    const { read } = assemble(generateMads(source, everything), 0x4000);

    expect(read('color_bak', 3)).toEqual([0x00, 0x34, 0x00]);
    expect(read('color_pf0', 3)).toEqual([0x28, 0x28, 0x28]);
    expect(read('color_pf1', 3)).toEqual([0xca, 0xca, 0xca]);
    expect(read('color_pf2', 3)).toEqual([0x94, 0x94, 0x94]);
    expect(read('color_pf3', 3)).toEqual([0x46, 0x46, 0x46]);
  });

  it('exports only the active font, without references to missing fonts', () => {
    const { labels } = assemble(generateMads(source, { fonts: 'active', screen: true, colors: false }), 0x4000);

    expect(Object.keys(labels).filter((l) => l.startsWith('font_'))).toEqual(['font_zolta_lodz_1']);
    expect(labels.screen_font).toBeUndefined();
    expect(labels.color_bak).toBeUndefined();
  });

  it('can leave fonts out', () => {
    const asm = generateMads(source, { fonts: 'none', screen: false, colors: true });
    expect(Object.keys(assemble(asm, 0).labels).sort()).toEqual(
      ['color_bak', 'color_pf0', 'color_pf1', 'color_pf2', 'color_pf3', 'screen_height']
    );
  });
});
