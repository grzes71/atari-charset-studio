import { beforeEach, describe, expect, it } from 'vitest';
import { ColorConverter } from '../src/core/services/ColorConverter';
import { useAppStore } from '../src/store/appStore';
import { getAtrViewExportWarnings, parseAtrView, serializeAtrView } from '../src/utils/atrviewIO';
import { importFontBinary } from '../src/utils/fileIO';
import { importAnyProjectFile, parseProject, serializeProject } from '../src/utils/projectIO';

const initialState = useAppStore.getState();
const app = () => useAppStore.getState();
const file = (content: BlobPart, name: string) => new File([content], name);
const bankNames = () => Object.values(app().banks).map((b) => b.name);

beforeEach(() => {
  // Fresh copies: some actions edit buffers and rows in place.
  const fresh = parseProject(serializeProject(initialState));
  useAppStore.setState(
    { ...initialState, banks: fresh.banks, screenRows: fresh.screenRows, undoStack: [], redoStack: [] },
    true
  );
});

describe('project import', () => {
  it('recognises a studio project even when it is picked as .atrview', async () => {
    const result = await importAnyProjectFile(file(serializeProject(app()), 'renamed.atrview'));
    expect(result.type).toBe('acs');
  });

  it.each(['{"name":"some-package"}', 'null', '[]', '42'])('rejects unrelated JSON: %s', async (json) => {
    await expect(importAnyProjectFile(file(json, 'package.json'))).rejects.toThrow(/nie jest projektem/);
    await expect(importAnyProjectFile(file(json, 'x.atrview'))).rejects.toThrow(/nie jest projektem/);
  });
});

describe('font import', () => {
  it('rejects files that cannot be a font', async () => {
    await expect(importFontBinary(file(new Uint8Array(1024), 'photo.png'))).rejects.toThrow(/\.fnt/);
    await expect(importFontBinary(file(new Uint8Array(5000), 'big.fnt'))).rejects.toThrow(/5000/);
    await expect(importFontBinary(file(new Uint8Array(0), 'empty.fnt'))).rejects.toThrow(/pusty/);
  });

  it('pads short fonts to a full bank', async () => {
    const data = await importFontBinary(file(new Uint8Array(512).fill(3), 'half.FNT'));
    expect(data).toHaveLength(1024);
    expect(data[511]).toBe(3);
    expect(data[512]).toBe(0);
  });

  it('keeps both halves of a 2048-byte font, as two banks in one undo step', async () => {
    const bytes = new Uint8Array(2048).fill(1);
    bytes.fill(2, 1024);
    app().importFont(await importFontBinary(file(bytes, 'full.fnt')), 'full');

    expect(bankNames()).toEqual(['Default ROM Font', 'full (1)', 'full (2)']);
    expect(Object.values(app().banks).map((b) => b.data[0]).slice(1)).toEqual([1, 2]);
    app().undo();
    expect(bankNames()).toEqual(['Default ROM Font']);
  });
});

describe('history of banks', () => {
  it('undoes deleting a bank, with its name, content and rows', () => {
    const id = app().createBank('Mój font', new Uint8Array(1024).fill(9));
    app().setRowBank(4, id);
    app().deleteBank(id);
    expect(app().banks[id]).toBeUndefined();

    app().undo();
    expect(app().banks[id].name).toBe('Mój font');
    expect(app().banks[id].data[0]).toBe(9);
    expect(app().screenRows[4].bankId).toBe(id);
  });

  it('undoes creating, duplicating and renaming one step at a time', () => {
    app().clearGlyph();
    const id = app().createBank('Nowy');
    app().renameBank(id, 'Inny');
    app().duplicateBank(id);
    expect(bankNames()).toEqual(['Default ROM Font', 'Inny', 'Inny (Copy)']);

    app().undo();
    expect(bankNames()).toEqual(['Default ROM Font', 'Inny']);
    app().undo();
    expect(bankNames()).toEqual(['Default ROM Font', 'Nowy']);
    app().undo();
    expect(bankNames()).toEqual(['Default ROM Font']);
    app().redo();
    expect(bankNames()).toEqual(['Default ROM Font', 'Nowy']);
  });
});

describe('palette and row selection', () => {
  const panelMatchesRow = () =>
    expect(app().colorRegisters).toEqual(app().screenRows[app().selectedRowIndex].colorRegisters);

  it('undoes a colour change', () => {
    app().setColorRegister('COLBAK', 0x34);
    app().undo();
    expect(app().screenRows[0].colorRegisters.COLBAK).toBe(0x00);
    panelMatchesRow();
  });

  it('undoes a whole preset in one step', () => {
    const before = { ...app().colorRegisters };
    app().setColorRegisters({ COLBAK: 1, COLPF0: 2, COLPF1: 3, COLPF2: 4, COLPF3: 5 });
    expect(app().screenRows[0].colorRegisters.COLPF3).toBe(5);
    app().undo();
    expect(app().colorRegisters).toEqual(before);
  });

  it('shows the palette of the selected row after undo and redo', () => {
    app().setSelectedCell(5, 0);
    app().setColorRegister('COLBAK', 0x34);
    app().clearGlyph();
    app().undo();
    expect(app().colorRegisters.COLBAK).toBe(0x34);
    app().redo();
    expect(app().colorRegisters.COLBAK).toBe(0x34);
  });

  it('shows the palette of the selected row after deleting and moving rows', () => {
    app().setSelectedCell(3, 0);
    app().setColorRegister('COLBAK', 0x34);
    app().deleteRow(3);
    panelMatchesRow();

    app().setSelectedCell(10, 0);
    app().setColorRegister('COLBAK', 0x50);
    app().setSelectedCell(0, 0);
    app().moveRow(10, 'up');
    expect(app().selectedRowIndex).toBe(9);
    panelMatchesRow();
  });

  it('keeps the same row selected when a row above it is deleted', () => {
    app().setSelectedCell(5, 0);
    const id = app().screenRows[5].id;
    app().deleteRow(2);
    expect(app().screenRows[app().selectedRowIndex].id).toBe(id);
  });

  it('keeps the selection in range after undoing an added row', () => {
    app().addRow();
    app().setSelectedCell(24, 0);
    app().undo();
    expect(app().selectedRowIndex).toBe(23);
  });
});

describe('.atrview export', () => {
  it('keeps every used bank when unused ones push the total over four', () => {
    for (let i = 1; i <= 5; i++) app().createBank(`B${i}`, new Uint8Array(1024).fill(i));
    app().setRowBank(2, app().activeBankId);

    const parsed = parseAtrView(serializeAtrView(app()));
    expect(parsed.banks[parsed.screenRows[2].bankIndex].data[0]).toBe(5);
  });

  it('warns only about what the format cannot hold', () => {
    expect(getAtrViewExportWarnings(app())).toEqual([]);

    for (let i = 1; i <= 4; i++) app().setRowBank(i, app().createBank(`B${i}`));
    app().setRowMode(3, 4);
    app().setSelectedCell(6, 0);
    app().setColorRegister('COLBAK', 0x34);
    const warnings = getAtrViewExportWarnings(app()).join('\n');
    expect(warnings).toMatch(/B4/);
    expect(warnings).toMatch(/tryb/i);
    expect(warnings).toMatch(/kolor/i);
  });

  it('carries the Antic 2 text luminance both ways', () => {
    app().setColorRegister('COLPF1', 0x0e);
    const json = serializeAtrView(app());
    expect(JSON.parse(json).Colors.slice(0, 2)).toBe('0E');

    const dto = JSON.parse(json);
    dto.Colors = '0C001418C282161AB4BA';
    expect(parseAtrView(JSON.stringify(dto)).colorRegisters.COLPF1).toBe(0x0c);
  });
});

describe('Antic 2 colours', () => {
  it('takes only the luminance of COLPF1', () => {
    const registers = { COLBAK: 0x00, COLPF0: 0x28, COLPF1: 0xca, COLPF2: 0x94, COLPF3: 0x46 };
    expect(ColorConverter.getAtariColorForPixel(2, registers, 1)).toBe(0x9a);
  });
});
