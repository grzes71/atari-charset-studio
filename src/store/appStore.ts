import { create } from 'zustand';
import {
  AnticMode,
  BitPair,
  CharacterBank,
  ColorRegisters,
  PaletteApplyMode,
  ScreenPaintMode,
  ScreenRow,
  TileLayout,
  ToolMode,
} from '../types';
import { getDefaultRomFontCopy } from '../utils/defaultRomFont';
import { TileManipulator } from '../core/services/TileManipulator';

interface HistorySnapshot {
  banks: Record<string, CharacterBank>; // cloned buffers
  screenRows: {
    id: string;
    mode: AnticMode;
    bankId: string;
    charData: Uint8Array;
    colorRegisters: ColorRegisters;
  }[];
  activeBankId: string;
  selectedCharIndex: number;
  colorRegisters: ColorRegisters;
}

export interface AppState {
  // State
  banks: Record<string, CharacterBank>;
  activeBankId: string;
  screenRows: ScreenRow[];
  colorRegisters: ColorRegisters;
  paletteApplyMode: PaletteApplyMode;

  selectedCharIndex: number;
  activeColorBitPair: BitPair;
  paintTool: ToolMode;
  screenPaintMode: ScreenPaintMode;
  isInverseActive: boolean;
  selectedRowIndex: number;
  selectedColIndex: number;
  /** 8 bytes for a character, 32 for a tile. */
  clipboard: Uint8Array | null;
  isTileMode: boolean;
  tileLayout: TileLayout;

  revision: number;

  undoStack: HistorySnapshot[];
  redoStack: HistorySnapshot[];

  // Actions
  setSelectedCharIndex: (index: number) => void;
  setActiveColorBitPair: (pair: BitPair) => void;
  setPaintTool: (tool: ToolMode) => void;
  setScreenPaintMode: (mode: ScreenPaintMode) => void;
  setIsInverseActive: (inverse: boolean) => void;
  setIsTileMode: (isTileMode: boolean) => void;
  setTileLayout: (layout: TileLayout) => void;
  setSelectedCell: (row: number, col: number) => void;
  setPaletteApplyMode: (mode: PaletteApplyMode) => void;
  applyCurrentPalette: (mode?: PaletteApplyMode) => void;
  setRowPalette: (rowIndex: number, registers: ColorRegisters) => void;

  setColorRegister: (register: keyof ColorRegisters, val: number) => void;
  setColorRegisters: (registers: Partial<ColorRegisters>) => void;

  // Glyph editing
  setGlyphPixel: (x: number, y: number, value?: number) => void;
  clearGlyph: () => void;
  invertGlyph: () => void;
  shiftGlyph: (direction: 'up' | 'down' | 'left' | 'right', wrap: boolean) => void;
  flipGlyphHorizontal: () => void;
  flipGlyphVertical: () => void;
  copyGlyph: () => void;
  pasteGlyph: () => void;

  // Screen row editing
  setScreenChar: (rowIndex: number, colIndex: number, charCode: number) => void;
  /** Puts the selected character, or the whole 2x2 tile, on the screen map. */
  stampSelection: (rowIndex: number, colIndex: number) => void;
  typeScreenText: (text: string) => void;
  setRowMode: (rowIndex: number, mode: AnticMode) => void;
  setRowBank: (rowIndex: number, bankId: string) => void;
  addRow: (afterIndex?: number) => void;
  deleteRow: (rowIndex: number) => void;
  moveRow: (rowIndex: number, direction: 'up' | 'down') => void;
  clearRow: (rowIndex: number) => void;
  fillRow: (rowIndex: number, charCode: number) => void;
  setAllRowsModeAndBank: (mode: AnticMode, bankId: string) => void;
  setModeForBankRows: (bankId: string, mode: AnticMode) => void;
  setAllRowsMode: (mode: AnticMode) => void;
  setAllRowsBank: (bankId: string) => void;

  // Bank management
  createBank: (name?: string, data?: Uint8Array) => string;
  deleteBank: (bankId: string) => void;
  duplicateBank: (bankId: string) => void;
  renameBank: (bankId: string, name: string) => void;
  setActiveBank: (bankId: string) => void;
  loadRomFont: () => void;
  importFont: (data: Uint8Array, name?: string) => string;

  // Project management (.json & .atrview)
  importProject: (project: import('../types').StudioProject) => void;
  importAtrViewProject: (parsed: import('../utils/atrviewIO').ParsedAtrView) => void;

  // Undo / Redo
  snapshotHistory: () => void;
  undo: () => void;
  redo: () => void;
}

/** The characters being edited: the selected one, or the four of its 2x2 tile. */
export function getEditedChars(state: Pick<AppState, 'selectedCharIndex' | 'isTileMode' | 'tileLayout'>): number[] {
  return state.isTileMode
    ? TileManipulator.getTileChars(state.selectedCharIndex, state.tileLayout)
    : [state.selectedCharIndex];
}

const DEFAULT_BANK_ID = 'bank-0';

const DEFAULT_COLOR_REGISTERS: ColorRegisters = {
  COLBAK: 0x00, // Black
  COLPF0: 0x28, // Gold / Orange
  COLPF1: 0xca, // Green
  COLPF2: 0x94, // Blue
  COLPF3: 0x46, // Pink / Red
};

function createDefaultScreenRows(): ScreenRow[] {
  const rows: ScreenRow[] = [];
  for (let i = 0; i < 24; i++) {
    const charData = new Uint8Array(40);
    // Fill top row with a welcoming title in Atari screen codes
    if (i === 1) {
      const welcome = "  *** ATARI 8-BIT CHARSET STUDIO ***    ";
      for (let c = 0; c < 40 && c < welcome.length; c++) {
        const code = welcome.charCodeAt(c);
        // Map standard ASCII to Antic internal screen code
        if (code >= 32 && code <= 95) {
          charData[c] = code - 32;
        } else if (code >= 96 && code <= 126) {
          charData[c] = code;
        }
      }
    }
    rows.push({
      id: `row-${i}-${Date.now()}`,
      mode: 2,
      bankId: DEFAULT_BANK_ID,
      charData,
      colorRegisters: { ...DEFAULT_COLOR_REGISTERS },
    });
  }
  return rows;
}

function cloneHistorySnapshot(state: {
  banks: Record<string, CharacterBank>;
  screenRows: ScreenRow[];
  activeBankId: string;
  selectedCharIndex: number;
  colorRegisters: ColorRegisters;
}): HistorySnapshot {
  const bankCopies: Record<string, CharacterBank> = {};
  for (const [id, bank] of Object.entries(state.banks)) {
    bankCopies[id] = { ...bank, data: new Uint8Array(bank.data) };
  }
  const rowCopies = state.screenRows.map((r) => ({
    id: r.id,
    mode: r.mode,
    bankId: r.bankId,
    charData: new Uint8Array(r.charData),
    colorRegisters: { ...r.colorRegisters },
  }));

  return {
    banks: bankCopies,
    screenRows: rowCopies,
    activeBankId: state.activeBankId,
    selectedCharIndex: state.selectedCharIndex,
    colorRegisters: { ...state.colorRegisters },
  };
}

/**
 * State to restore from a snapshot. The row selection stays where it is (if that row still
 * exists) and the palette panel follows the selected row.
 */
function restoreHistorySnapshot(snapshot: HistorySnapshot, selectedRowIndex: number) {
  const { banks, screenRows, activeBankId, selectedCharIndex, colorRegisters } = cloneHistorySnapshot(snapshot);
  const rowIndex = Math.max(0, Math.min(selectedRowIndex, screenRows.length - 1));
  return {
    banks,
    screenRows,
    activeBankId,
    selectedCharIndex,
    selectedRowIndex: rowIndex,
    colorRegisters: { ...(screenRows[rowIndex]?.colorRegisters ?? colorRegisters) },
  };
}

export const useAppStore = create<AppState>((set, get) => ({
  banks: {
    [DEFAULT_BANK_ID]: {
      id: DEFAULT_BANK_ID,
      name: 'Default ROM Font',
      data: getDefaultRomFontCopy(),
    },
  },
  activeBankId: DEFAULT_BANK_ID,
  screenRows: createDefaultScreenRows(),
  colorRegisters: { ...DEFAULT_COLOR_REGISTERS },
  paletteApplyMode: 'currentRow',

  selectedCharIndex: 33, // 'A' by default
  activeColorBitPair: 1, // Default drawing color in multicolor
  paintTool: 'draw',
  screenPaintMode: 'glyph',
  isInverseActive: false,
  selectedRowIndex: 0,
  selectedColIndex: 0,
  clipboard: null,
  isTileMode: false,
  tileLayout: 'sheet',

  revision: 0,
  undoStack: [],
  redoStack: [],

  setSelectedCharIndex: (index) =>
    set({ selectedCharIndex: Math.max(0, Math.min(127, index)) }),

  setActiveColorBitPair: (pair) => set({ activeColorBitPair: pair }),

  setPaintTool: (tool) => set({ paintTool: tool }),

  setScreenPaintMode: (mode) => set({ screenPaintMode: mode }),

  setIsInverseActive: (inverse) => set({ isInverseActive: inverse }),

  setIsTileMode: (isTileMode) => set({ isTileMode }),

  setTileLayout: (layout) => set({ tileLayout: layout }),

  setSelectedCell: (row, col) => {
    const clampedRow = Math.max(0, Math.min(get().screenRows.length - 1, row));
    const clampedCol = Math.max(0, Math.min(39, col));
    const targetRow = get().screenRows[clampedRow];
    set((state) => ({
      selectedRowIndex: clampedRow,
      selectedColIndex: clampedCol,
      colorRegisters: targetRow?.colorRegisters
        ? { ...targetRow.colorRegisters }
        : state.colorRegisters,
    }));
  },

  setPaletteApplyMode: (mode) => set({ paletteApplyMode: mode }),

  applyCurrentPalette: (targetMode) => {
    const mode = targetMode || get().paletteApplyMode;
    const { screenRows, selectedRowIndex, colorRegisters, activeBankId, snapshotHistory } = get();
    if (screenRows.length === 0) return;
    snapshotHistory();

    const activeRow = screenRows[selectedRowIndex];
    const targetBank = activeRow?.bankId || activeBankId;

    const updatedRows = screenRows.map((r, idx) => {
      if (mode === 'all') {
        return { ...r, colorRegisters: { ...colorRegisters } };
      } else if (mode === 'bankRows') {
        if (r.bankId === targetBank) {
          return { ...r, colorRegisters: { ...colorRegisters } };
        }
        return r;
      } else {
        // 'currentRow'
        if (idx === selectedRowIndex) {
          return { ...r, colorRegisters: { ...colorRegisters } };
        }
        return r;
      }
    });

    set({ screenRows: updatedRows, revision: get().revision + 1 });
  },

  setRowPalette: (rowIndex, registers) => {
    const { screenRows, snapshotHistory } = get();
    if (rowIndex < 0 || rowIndex >= screenRows.length) return;
    snapshotHistory();
    const updated = [...screenRows];
    updated[rowIndex] = { ...updated[rowIndex], colorRegisters: { ...registers } };
    set({
      screenRows: updated,
      colorRegisters: rowIndex === get().selectedRowIndex ? { ...registers } : get().colorRegisters,
      revision: get().revision + 1,
    });
  },

  setColorRegister: (register, val) => get().setColorRegisters({ [register]: val & 0xff }),

  setColorRegisters: (registers) => {
    const { screenRows, selectedRowIndex, paletteApplyMode, activeBankId, snapshotHistory } = get();
    snapshotHistory();
    const targetBank = screenRows[selectedRowIndex]?.bankId || activeBankId;

    const isTarget = (r: ScreenRow, idx: number) => {
      if (paletteApplyMode === 'all') return true;
      if (paletteApplyMode === 'bankRows') return r.bankId === targetBank;
      return idx === selectedRowIndex;
    };

    set((state) => ({
      colorRegisters: { ...state.colorRegisters, ...registers },
      screenRows: screenRows.map((r, idx) =>
        isTarget(r, idx) ? { ...r, colorRegisters: { ...r.colorRegisters, ...registers } } : r
      ),
      revision: state.revision + 1,
    }));
  },

  snapshotHistory: () => {
    const current = cloneHistorySnapshot(get());
    set((state) => ({
      undoStack: [...state.undoStack.slice(-30), current],
      redoStack: [],
    }));
  },

  undo: () => {
    const { undoStack, redoStack } = get();
    if (undoStack.length === 0) return;

    const current = cloneHistorySnapshot(get());
    set({
      ...restoreHistorySnapshot(undoStack[undoStack.length - 1], get().selectedRowIndex),
      undoStack: undoStack.slice(0, -1),
      redoStack: [...redoStack, current],
      revision: get().revision + 1,
    });
  },

  redo: () => {
    const { undoStack, redoStack } = get();
    if (redoStack.length === 0) return;

    const current = cloneHistorySnapshot(get());
    set({
      ...restoreHistorySnapshot(redoStack[redoStack.length - 1], get().selectedRowIndex),
      undoStack: [...undoStack, current],
      redoStack: redoStack.slice(0, -1),
      revision: get().revision + 1,
    });
  },

  setGlyphPixel: (x, y, value) => {
    const { banks, activeBankId, activeColorBitPair, paintTool } = get();
    const bank = banks[activeBankId];
    if (!bank) return;

    const activeRowMode = get().screenRows[get().selectedRowIndex]?.mode || 2;
    const isMulticolor = activeRowMode !== 2;

    let targetVal = value;
    if (targetVal === undefined) {
      if (paintTool === 'erase') {
        targetVal = 0;
      } else {
        targetVal = isMulticolor ? activeColorBitPair : 1;
      }
    }

    TileManipulator.setPixel(
      bank.data,
      getEditedChars(get()),
      x,
      y,
      targetVal,
      activeRowMode
    );

    set((state) => ({ revision: state.revision + 1 }));
  },

  clearGlyph: () => {
    const { banks, activeBankId, snapshotHistory } = get();
    const bank = banks[activeBankId];
    if (!bank) return;
    snapshotHistory();
    TileManipulator.clear(bank.data, getEditedChars(get()));
    set((state) => ({ revision: state.revision + 1 }));
  },

  invertGlyph: () => {
    const { banks, activeBankId, snapshotHistory } = get();
    const bank = banks[activeBankId];
    if (!bank) return;
    snapshotHistory();
    TileManipulator.invert(bank.data, getEditedChars(get()));
    set((state) => ({ revision: state.revision + 1 }));
  },

  shiftGlyph: (direction, wrap) => {
    const { banks, activeBankId, selectedRowIndex, screenRows, snapshotHistory } = get();
    const bank = banks[activeBankId];
    if (!bank) return;
    snapshotHistory();
    const mode = screenRows[selectedRowIndex]?.mode || 2;
    TileManipulator.shift(bank.data, getEditedChars(get()), direction, wrap, mode);
    set((state) => ({ revision: state.revision + 1 }));
  },

  flipGlyphHorizontal: () => {
    const { banks, activeBankId, selectedRowIndex, screenRows, snapshotHistory } = get();
    const bank = banks[activeBankId];
    if (!bank) return;
    snapshotHistory();
    const mode = screenRows[selectedRowIndex]?.mode || 2;
    TileManipulator.flipHorizontal(bank.data, getEditedChars(get()), mode);
    set((state) => ({ revision: state.revision + 1 }));
  },

  flipGlyphVertical: () => {
    const { banks, activeBankId, selectedRowIndex, screenRows, snapshotHistory } = get();
    const bank = banks[activeBankId];
    if (!bank) return;
    snapshotHistory();
    const mode = screenRows[selectedRowIndex]?.mode || 2;
    TileManipulator.flipVertical(bank.data, getEditedChars(get()), mode);
    set((state) => ({ revision: state.revision + 1 }));
  },

  copyGlyph: () => {
    const { banks, activeBankId } = get();
    const bank = banks[activeBankId];
    if (!bank) return;
    const copy = TileManipulator.copy(bank.data, getEditedChars(get()));
    set({ clipboard: copy });
  },

  pasteGlyph: () => {
    const { banks, activeBankId, clipboard, snapshotHistory } = get();
    const bank = banks[activeBankId];
    if (!bank || clipboard?.length !== getEditedChars(get()).length * 8) return;
    snapshotHistory();
    TileManipulator.paste(bank.data, getEditedChars(get()), clipboard);
    set((state) => ({ revision: state.revision + 1 }));
  },

  setScreenChar: (rowIndex, colIndex, charCode) => {
    const { screenRows } = get();
    if (rowIndex < 0 || rowIndex >= screenRows.length || colIndex < 0 || colIndex >= 40) return;

    screenRows[rowIndex].charData[colIndex] = charCode & 0xff;
    set((state) => ({ revision: state.revision + 1 }));
  },

  stampSelection: (rowIndex, colIndex) => {
    const { screenRows, isInverseActive } = get();
    const chars = getEditedChars(get());
    const side = Math.sqrt(chars.length);
    chars.forEach((char, i) => {
      const row = screenRows[rowIndex + Math.floor(i / side)];
      const col = colIndex + (i % side);
      if (row && col >= 0 && col < 40) row.charData[col] = isInverseActive ? char | 0x80 : char;
    });
    set((state) => ({ revision: state.revision + 1 }));
  },

  typeScreenText: (text) => {
    const { screenRows, selectedRowIndex, selectedColIndex, isInverseActive, snapshotHistory } = get();
    if (selectedRowIndex < 0 || selectedRowIndex >= screenRows.length) return;

    snapshotHistory();
    const row = screenRows[selectedRowIndex];
    let col = selectedColIndex;

    for (let i = 0; i < text.length && col < 40; i++) {
      const char = text[i];
      const code = char.charCodeAt(0);
      let screenCode = 0;

      // ASCII to Antic screen code conversion
      if (code >= 32 && code <= 95) {
        screenCode = code - 32;
      } else if (code >= 96 && code <= 126) {
        screenCode = code;
      }

      if (isInverseActive) {
        screenCode |= 0x80;
      }

      row.charData[col] = screenCode;
      col++;
    }

    set({
      selectedColIndex: Math.min(39, col),
      revision: get().revision + 1,
    });
  },

  setRowMode: (rowIndex, mode) => {
    const { screenRows, snapshotHistory } = get();
    if (rowIndex < 0 || rowIndex >= screenRows.length) return;
    snapshotHistory();
    screenRows[rowIndex].mode = mode;
    set((state) => ({ revision: state.revision + 1 }));
  },

  setRowBank: (rowIndex, bankId) => {
    const { screenRows, snapshotHistory } = get();
    if (rowIndex < 0 || rowIndex >= screenRows.length) return;
    snapshotHistory();
    screenRows[rowIndex].bankId = bankId;
    set((state) => ({ revision: state.revision + 1 }));
  },

  addRow: (afterIndex) => {
    const { screenRows, activeBankId, colorRegisters, selectedRowIndex, snapshotHistory } = get();
    snapshotHistory();
    const index = afterIndex !== undefined ? afterIndex + 1 : screenRows.length;
    const inheritColors = screenRows[selectedRowIndex]?.colorRegisters || colorRegisters;
    const newRow: ScreenRow = {
      id: `row-${Date.now()}-${Math.random()}`,
      mode: 2,
      bankId: activeBankId,
      charData: new Uint8Array(40),
      colorRegisters: { ...inheritColors },
    };
    const updated = [...screenRows.slice(0, index), newRow, ...screenRows.slice(index)];
    set({ screenRows: updated, revision: get().revision + 1 });
  },

  deleteRow: (rowIndex) => {
    const { screenRows, snapshotHistory } = get();
    if (screenRows.length <= 1 || rowIndex < 0 || rowIndex >= screenRows.length) return;
    snapshotHistory();
    const updated = screenRows.filter((_, i) => i !== rowIndex);
    const selected = get().selectedRowIndex;
    const newSelected = Math.min(rowIndex < selected ? selected - 1 : selected, updated.length - 1);
    set({
      screenRows: updated,
      selectedRowIndex: newSelected,
      colorRegisters: { ...updated[newSelected].colorRegisters },
      revision: get().revision + 1,
    });
  },

  moveRow: (rowIndex, direction) => {
    const { screenRows, snapshotHistory } = get();
    const target = direction === 'up' ? rowIndex - 1 : rowIndex + 1;
    if (target < 0 || target >= screenRows.length) return;
    snapshotHistory();

    const updated = [...screenRows];
    const temp = updated[rowIndex];
    updated[rowIndex] = updated[target];
    updated[target] = temp;

    set({
      screenRows: updated,
      selectedRowIndex: target,
      colorRegisters: { ...updated[target].colorRegisters },
      revision: get().revision + 1,
    });
  },

  clearRow: (rowIndex) => {
    const { screenRows, snapshotHistory } = get();
    if (rowIndex < 0 || rowIndex >= screenRows.length) return;
    snapshotHistory();
    screenRows[rowIndex].charData.fill(0);
    set((state) => ({ revision: state.revision + 1 }));
  },

  fillRow: (rowIndex, charCode) => {
    const { screenRows, snapshotHistory } = get();
    if (rowIndex < 0 || rowIndex >= screenRows.length) return;
    snapshotHistory();
    screenRows[rowIndex].charData.fill(charCode & 0xff);
    set((state) => ({ revision: state.revision + 1 }));
  },

  setAllRowsModeAndBank: (mode, bankId) => {
    const { screenRows, snapshotHistory } = get();
    snapshotHistory();
    const updated = screenRows.map((r) => ({
      ...r,
      mode,
      bankId,
    }));
    set({ screenRows: updated, revision: get().revision + 1 });
  },

  setModeForBankRows: (bankId, mode) => {
    const { screenRows, snapshotHistory } = get();
    snapshotHistory();
    const updated = screenRows.map((r) =>
      r.bankId === bankId ? { ...r, mode } : r
    );
    set({ screenRows: updated, revision: get().revision + 1 });
  },

  setAllRowsMode: (mode) => {
    const { screenRows, snapshotHistory } = get();
    snapshotHistory();
    const updated = screenRows.map((r) => ({
      ...r,
      mode,
    }));
    set({ screenRows: updated, revision: get().revision + 1 });
  },

  setAllRowsBank: (bankId) => {
    const { screenRows, snapshotHistory } = get();
    snapshotHistory();
    const updated = screenRows.map((r) => ({
      ...r,
      bankId,
    }));
    set({ screenRows: updated, revision: get().revision + 1 });
  },

  createBank: (name, data) => {
    const id = `bank-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    const bankName = name || `Bank ${Object.keys(get().banks).length + 1}`;
    const bankData = data ? new Uint8Array(data) : new Uint8Array(1024);
    get().snapshotHistory();

    set((state) => ({
      banks: {
        ...state.banks,
        [id]: { id, name: bankName, data: bankData },
      },
      activeBankId: id,
      revision: state.revision + 1,
    }));
    return id;
  },

  deleteBank: (bankId) => {
    const { banks, activeBankId } = get();
    const bankIds = Object.keys(banks);
    if (bankIds.length <= 1 || !banks[bankId]) return; // Keep at least one bank
    get().snapshotHistory();

    const updated = { ...banks };
    delete updated[bankId];

    const nextActive = activeBankId === bankId ? Object.keys(updated)[0] : activeBankId;

    // Update screen rows pointing to deleted bank
    const updatedRows = get().screenRows.map((r) =>
      r.bankId === bankId ? { ...r, bankId: nextActive } : r
    );

    set({
      banks: updated,
      activeBankId: nextActive,
      screenRows: updatedRows,
      revision: get().revision + 1,
    });
  },

  duplicateBank: (bankId) => {
    const { banks } = get();
    const source = banks[bankId];
    if (!source) return;
    get().snapshotHistory();

    const newId = `bank-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    const newBank: CharacterBank = {
      id: newId,
      name: `${source.name} (Copy)`,
      data: new Uint8Array(source.data),
    };

    set((state) => ({
      banks: {
        ...state.banks,
        [newId]: newBank,
      },
      activeBankId: newId,
      revision: state.revision + 1,
    }));
  },

  renameBank: (bankId, name) => {
    if (!get().banks[bankId]) return;
    get().snapshotHistory();
    set((state) => {
      const bank = state.banks[bankId];
      if (!bank) return state;
      return {
        banks: {
          ...state.banks,
          [bankId]: { ...bank, name },
        },
        revision: state.revision + 1,
      };
    });
  },

  setActiveBank: (bankId) => {
    if (get().banks[bankId]) {
      set({ activeBankId: bankId });
    }
  },

  loadRomFont: () => {
    const { banks, activeBankId, snapshotHistory } = get();
    const bank = banks[activeBankId];
    if (!bank) return;
    snapshotHistory();
    const rom = getDefaultRomFontCopy();
    bank.data.set(rom);
    set((state) => ({ revision: state.revision + 1 }));
  },

  importFont: (data, name) => {
    get().snapshotHistory();
    const baseName = name || `Imported Font ${Object.keys(get().banks).length + 1}`;
    // A bank holds 128 characters, so a 2048-byte font becomes two banks.
    const parts = data.length > 1024 ? 2 : 1;
    const newBanks: Record<string, CharacterBank> = {};

    for (let i = 0; i < parts; i++) {
      const id = `bank-${Date.now()}-${i}-${Math.random().toString(36).substring(2, 7)}`;
      const bankData = new Uint8Array(1024);
      bankData.set(data.subarray(i * 1024, (i + 1) * 1024));
      newBanks[id] = { id, name: parts > 1 ? `${baseName} (${i + 1})` : baseName, data: bankData };
    }

    const firstId = Object.keys(newBanks)[0];
    set((state) => ({
      banks: { ...state.banks, ...newBanks },
      activeBankId: firstId,
      revision: state.revision + 1,
    }));
    return firstId;
  },

  importProject: (project) => {
    const { snapshotHistory } = get();
    snapshotHistory();

    const newBanks: Record<string, CharacterBank> = {};
    for (const [id, bank] of Object.entries(project.banks)) {
      newBanks[id] = {
        id: bank.id || id,
        name: bank.name || `Font ${id}`,
        data: new Uint8Array(bank.data),
      };
    }

    const firstBankId = Object.keys(newBanks)[0] || DEFAULT_BANK_ID;
    const activeBankId = (project.activeBankId && newBanks[project.activeBankId])
      ? project.activeBankId
      : firstBankId;

    const newRows: ScreenRow[] = project.screenRows.map((r, rowIdx) => {
      const bankId = (r.bankId && newBanks[r.bankId]) ? r.bankId : firstBankId;
      return {
        id: r.id || `row-${rowIdx}-${Date.now()}-${Math.random()}`,
        mode: r.mode ?? 2,
        bankId,
        charData: new Uint8Array(r.charData),
        colorRegisters: { ...(r.colorRegisters || project.colorRegisters || DEFAULT_COLOR_REGISTERS) },
      };
    });

    const editorState = project.editorState;
    const rows = newRows.length > 0 ? newRows : get().screenRows;
    const rowIndex = Math.min(editorState?.selectedRowIndex ?? 0, rows.length - 1);

    set((state) => ({
      banks: newBanks,
      activeBankId,
      screenRows: rows,
      colorRegisters: { ...rows[rowIndex].colorRegisters },
      paletteApplyMode: project.paletteApplyMode || state.paletteApplyMode,
      selectedRowIndex: rowIndex,
      selectedColIndex: editorState?.selectedColIndex ?? 0,
      selectedCharIndex: editorState?.selectedCharIndex ?? 0,
      activeColorBitPair: editorState?.activeColorBitPair ?? state.activeColorBitPair,
      paintTool: editorState?.paintTool ?? state.paintTool,
      screenPaintMode: editorState?.screenPaintMode ?? state.screenPaintMode,
      isInverseActive: editorState?.isInverseActive ?? state.isInverseActive,
      revision: state.revision + 1,
    }));
  },

  importAtrViewProject: (parsed) => {
    const { snapshotHistory } = get();
    snapshotHistory();

    const newBanks: Record<string, CharacterBank> = {};
    const bankIds: string[] = [];

    parsed.banks.forEach((b, idx) => {
      const id = `bank-${idx + 1}-${Date.now()}`;
      bankIds.push(id);
      newBanks[id] = {
        id,
        name: b.name || `Font ${idx + 1}`,
        data: new Uint8Array(b.data),
      };
    });

    const newRows: ScreenRow[] = parsed.screenRows.map((r, rowIdx) => {
      const bankId = bankIds[r.bankIndex] || bankIds[0];
      return {
        id: `row-${rowIdx}-${Date.now()}-${Math.random()}`,
        mode: r.mode,
        bankId,
        charData: new Uint8Array(r.charData),
        colorRegisters: { ...parsed.colorRegisters },
      };
    });

    set((state) => ({
      banks: newBanks,
      activeBankId: bankIds[0] || state.activeBankId,
      screenRows: newRows.length > 0 ? newRows : state.screenRows,
      colorRegisters: { ...parsed.colorRegisters },
      selectedRowIndex: 0,
      selectedColIndex: 0,
      selectedCharIndex: 0,
      revision: state.revision + 1,
    }));
  },
}));
