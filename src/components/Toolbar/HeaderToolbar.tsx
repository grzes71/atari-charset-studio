import React, { useRef, useState } from 'react';
import {
  Download,
  Play,
  Upload,
  RotateCcw,
  Undo2,
  Redo2,
  Plus,
  Copy,
  Trash2,
  Layers,
  FileCode,
  Save,
  FolderOpen,
} from 'lucide-react';
import { useStore } from 'zustand';
import { useAppStore } from '../../store/appStore';
import { autosave } from '../../store/autosave';
import { downloadBinary, exportFontBinary, importFontBinary } from '../../utils/fileIO';
import { exportAtrViewFile, getAtrViewExportWarnings } from '../../utils/atrviewIO';
import { exportProjectFile, importAnyProjectFile } from '../../utils/projectIO';
import { generateXex } from '../../utils/xexExport';
import { MadsExportDialog } from './MadsExportDialog';

export const HeaderToolbar: React.FC = () => {
  const {
    banks,
    activeBankId,
    screenRows,
    colorRegisters,
    paletteApplyMode,
    selectedCharIndex,
    activeColorBitPair,
    paintTool,
    screenPaintMode,
    isInverseActive,
    selectedRowIndex,
    selectedColIndex,
    setActiveBank,
    createBank,
    duplicateBank,
    deleteBank,
    loadRomFont,
    importFont,
    importProject,
    importAtrViewProject,
    undo,
    redo,
    undoStack,
    redoStack,
  } = useAppStore();

  const autosaveState = useStore(autosave.store);
  const autosaveTitle =
    autosaveState.status === 'error'
      ? 'Autozapis nie działa: przeglądarka odmówiła zapisu lub odczytu kopii. Zapisz projekt do pliku .json.'
      : autosaveState.enabled
      ? `Projekt zapisuje się w tej przeglądarce${
          autosaveState.savedAt ? ` (ostatnio o ${autosaveState.savedAt.toLocaleTimeString('pl-PL')})` : ''
        }. Wyłączenie usuwa zapisaną kopię.`
      : 'Zapisuj projekt automatycznie w tej przeglądarce i przywracaj go po odświeżeniu strony';

  const [isMadsOpen, setIsMadsOpen] = useState(false);

  const jsonInputRef = useRef<HTMLInputElement>(null);
  const atrviewInputRef = useRef<HTMLInputElement>(null);
  const fntInputRef = useRef<HTMLInputElement>(null);

  // Export full project as native JSON
  const handleExportProject = () => {
    const activeBank = banks[activeBankId];
    const baseName = activeBank ? activeBank.name.replace(/[^a-z0-9_-]/gi, '_').toLowerCase() : 'atari_project';
    exportProjectFile(
      {
        banks,
        activeBankId,
        screenRows,
        colorRegisters,
        paletteApplyMode,
        selectedCharIndex,
        activeColorBitPair,
        paintTool,
        screenPaintMode,
        isInverseActive,
        selectedRowIndex,
        selectedColIndex,
      },
      `${baseName}.json`
    );
  };

  // Export active font as raw .fnt (1024B)
  const handleExportFnt = () => {
    const activeBank = banks[activeBankId];
    if (activeBank) {
      const sanitizedName = activeBank.name.replace(/[^a-z0-9_-]/gi, '_').toLowerCase();
      exportFontBinary(activeBank.data, `${sanitizedName || 'atari_charset'}.fnt`);
    }
  };

  // Export entire project as Atari FontMaker .atrview
  const handleExportAtrView = () => {
    const warnings = getAtrViewExportWarnings({ banks, screenRows });
    if (
      warnings.length > 0 &&
      !confirm(`Format .atrview nie pomieści całego projektu:\n\n- ${warnings.join('\n- ')}\n\nZapisać mimo to?`)
    ) {
      return;
    }
    const activeBank = banks[activeBankId];
    const baseName = activeBank ? activeBank.name.replace(/[^a-z0-9_-]/gi, '_').toLowerCase() : 'atari_project';
    exportAtrViewFile(
      {
        banks,
        screenRows,
        colorRegisters,
        activeBankId,
      },
      `${baseName}.atrview`
    );
  };

  // Export the screen map as a runnable Atari program
  const handleExportXex = () => {
    try {
      const { data, imperfectRows } = generateXex({ banks, screenRows });
      const baseName = banks[activeBankId]?.name.replace(/[^a-z0-9_-]/gi, '_').toLowerCase() || 'atari_project';
      downloadBinary(data, `${baseName}.xex`);
      if (imperfectRows.length > 0) {
        alert(
          `Program zapisany, ale Atari nie zdąży zmienić wszystkich kolorów na początku wierszy: ${imperfectRows.join(', ')}. ` +
            'W ich górnej linii mogą być widoczne pojedyncze piksele w kolorze z wiersza powyżej.'
        );
      }
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Błąd podczas eksportu programu .xex.');
    }
  };

  // Handle project file selection (.json or .atrview, detected from the content)
  const handleProjectFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      try {
        const file = files[0];
        const res = await importAnyProjectFile(file);
        if (res.type === 'acs') {
          importProject(res.project);
        } else {
          importAtrViewProject(res.project);
        }
      } catch (err: unknown) {
        alert(err instanceof Error ? err.message : 'Błąd podczas importu pliku projektu.');
      }
      e.target.value = '';
    }
  };

  // Handle .fnt file selection
  const handleFntFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      try {
        const file = files[0];
        const data = await importFontBinary(file);
        const bankName = file.name.replace(/\.[^/.]+$/, '');
        importFont(data, bankName);
      } catch (err: unknown) {
        alert(err instanceof Error ? err.message : 'Błąd podczas importu pliku .fnt.');
      }
      e.target.value = '';
    }
  };

  const handleNewBank = () => {
    const name = prompt('Wpisz nazwę nowego banku znaków:', `Bank ${Object.keys(banks).length + 1}`);
    if (name !== null) {
      createBank(name);
    }
  };

  return (
    <header className="glass-panel sticky top-0 z-40 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 shadow-xl">
      {/* Brand & Logo */}
      <div className="flex items-center gap-3">
        <div className="h-9 w-9 rounded-lg bg-gradient-to-br from-amber-500 via-red-500 to-fuchsia-600 p-0.5 flex items-center justify-center shadow-lg shadow-amber-500/20">
          <div className="h-full w-full bg-zinc-950 rounded-[7px] flex items-center justify-center font-pixel text-xs text-amber-400">
            A8
          </div>
        </div>
        <div>
          <h1 className="text-base font-bold tracking-tight bg-gradient-to-r from-amber-400 via-orange-400 to-amber-200 bg-clip-text text-transparent flex items-center gap-2">
            Atari Charset Studio
            <span className="text-[10px] uppercase font-mono px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-400 border border-amber-500/20 font-normal">
              XL/XE
            </span>
          </h1>
          <p className="text-xs text-zinc-400 hidden sm:block">
            Antic Modes 2, 4 & 5 Font & Screen Editor
          </p>
        </div>
      </div>

      {/* Bank Management & Select */}
      <div className="flex items-center gap-2 bg-zinc-900/80 p-1 rounded-lg border border-zinc-800">
        <Layers className="w-4 h-4 text-amber-400 ml-2" />
        <select
          value={activeBankId}
          onChange={(e) => setActiveBank(e.target.value)}
          className="bg-transparent text-xs font-medium text-zinc-200 py-1 px-2 rounded focus:outline-none focus:ring-1 focus:ring-amber-500 cursor-pointer"
        >
          {Object.values(banks).map((b) => (
            <option key={b.id} value={b.id} className="bg-zinc-900 text-zinc-100">
              {b.name} (128 glifów)
            </option>
          ))}
        </select>

        <button
          onClick={handleNewBank}
          title="Utwórz nowy pusty bank znaków"
          className="p-1.5 rounded hover:bg-zinc-800 text-zinc-400 hover:text-amber-400 transition"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={() => duplicateBank(activeBankId)}
          title="Zduplikuj aktywny bank znaków"
          className="p-1.5 rounded hover:bg-zinc-800 text-zinc-400 hover:text-amber-400 transition"
        >
          <Copy className="w-3.5 h-3.5" />
        </button>
        {Object.keys(banks).length > 1 && (
          <button
            onClick={() => deleteBank(activeBankId)}
            title="Usuń ten bank znaków"
            className="p-1.5 rounded hover:bg-zinc-800 text-zinc-400 hover:text-red-400 transition"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Action Tools: Undo, Redo, Load ROM, Import, Export */}
      <div className="flex items-center flex-wrap gap-2">
        {/* Undo / Redo */}
        <div className="flex items-center bg-zinc-900/80 p-1 rounded-lg border border-zinc-800">
          <button
            onClick={undo}
            disabled={undoStack.length === 0}
            title="Cofnij (Ctrl+Z)"
            className="p-1.5 rounded hover:bg-zinc-800 text-zinc-300 disabled:opacity-30 disabled:cursor-not-allowed transition"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            onClick={redo}
            disabled={redoStack.length === 0}
            title="Ponów (Ctrl+Y)"
            className="p-1.5 rounded hover:bg-zinc-800 text-zinc-300 disabled:opacity-30 disabled:cursor-not-allowed transition"
          >
            <Redo2 className="w-4 h-4" />
          </button>
        </div>

        {/* Load Default ROM font */}
        <button
          onClick={loadRomFont}
          title="Załaduj standardowy font Atari XL/XE ROM"
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs font-medium text-zinc-300 hover:text-amber-400 transition"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span className="hidden lg:inline">Załaduj ROM</span>
        </button>

        {/* Import Group */}
        <div className="flex items-center bg-zinc-900/80 p-0.5 rounded-lg border border-zinc-800">
          <button
            onClick={() => jsonInputRef.current?.click()}
            title="Wczytaj kompletny projekt (.json / .acs.json)"
            className="flex items-center gap-1 px-2.5 py-1.5 rounded hover:bg-zinc-800 text-xs font-medium text-amber-400 hover:text-amber-300 transition"
          >
            <FolderOpen className="w-3.5 h-3.5" />
            <span>.json</span>
          </button>
          <span className="text-zinc-700">|</span>
          <button
            onClick={() => atrviewInputRef.current?.click()}
            title="Wczytaj projekt Atari FontMaker (.atrview)"
            className="flex items-center gap-1 px-2.5 py-1.5 rounded hover:bg-zinc-800 text-xs font-medium text-emerald-400 hover:text-emerald-300 transition"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>.atrview</span>
          </button>
          <span className="text-zinc-700">|</span>
          <button
            onClick={() => fntInputRef.current?.click()}
            title="Importuj pojedynczy plik binarny .fnt / .rom (1024B)"
            className="flex items-center gap-1 px-2.5 py-1.5 rounded hover:bg-zinc-800 text-xs font-medium text-sky-400 hover:text-sky-300 transition"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>.fnt</span>
          </button>
        </div>

        <input
          ref={jsonInputRef}
          type="file"
          accept=".json,.acs.json,.atrview"
          onChange={handleProjectFileChange}
          className="hidden"
        />
        <input
          ref={atrviewInputRef}
          type="file"
          accept=".atrview,.json"
          onChange={handleProjectFileChange}
          className="hidden"
        />
        <input
          ref={fntInputRef}
          type="file"
          accept=".fnt,.rom,.bin"
          onChange={handleFntFileChange}
          className="hidden"
        />

        {/* Export Group */}
        <div className="flex items-center bg-zinc-900/80 p-0.5 rounded-lg border border-zinc-800">
          <button
            onClick={handleExportProject}
            title="Zapisz kompletny projekt Atari Charset Studio (.json)"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-zinc-950 font-semibold text-xs shadow-lg shadow-amber-500/20 transition transform active:scale-95"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Zapisz projekt (.json)</span>
          </button>
          <button
            onClick={handleExportAtrView}
            title="Zapisz projekt (.atrview) kompatybilny z Atari FontMaker"
            className="flex items-center gap-1.5 px-2.5 py-1.5 ml-1 rounded-md bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 hover:text-emerald-200 border border-emerald-500/30 text-xs font-medium transition"
          >
            <FileCode className="w-3.5 h-3.5 text-emerald-400" />
            <span className="hidden sm:inline">.atrview</span>
          </button>
          <button
            onClick={handleExportFnt}
            title="Pobierz aktywny bank jako surowy plik .fnt (1024B)"
            className="flex items-center gap-1.5 px-2.5 py-1.5 ml-1 rounded-md bg-zinc-800 hover:bg-zinc-700 text-zinc-200 hover:text-white border border-zinc-700 text-xs font-medium transition"
          >
            <Download className="w-3.5 h-3.5 text-sky-400" />
            <span className="hidden sm:inline">.fnt</span>
          </button>
          <button
            onClick={() => setIsMadsOpen(true)}
            title="Eksportuj fonty, ekran i kolory jako kod źródłowy MADS (.asm)"
            className="flex items-center gap-1.5 px-2.5 py-1.5 ml-1 rounded-md bg-zinc-800 hover:bg-zinc-700 text-zinc-200 hover:text-white border border-zinc-700 text-xs font-medium transition"
          >
            <FileCode className="w-3.5 h-3.5 text-amber-400" />
            <span className="hidden sm:inline">.asm</span>
          </button>
          <button
            onClick={handleExportXex}
            title="Zapisz mapę ekranu jako program na Atari (.xex)"
            className="flex items-center gap-1.5 px-2.5 py-1.5 ml-1 rounded-md bg-zinc-800 hover:bg-zinc-700 text-zinc-200 hover:text-white border border-zinc-700 text-xs font-medium transition"
          >
            <Play className="w-3.5 h-3.5 text-emerald-400" />
            <span className="hidden sm:inline">.xex</span>
          </button>
        </div>

        {/* Autosave toggle */}
        <label
          title={autosaveTitle}
          className={`flex items-center gap-1.5 px-2 py-1.5 text-xs font-medium cursor-pointer select-none ${
            autosaveState.status === 'error' ? 'text-red-400' : 'text-zinc-300'
          }`}
        >
          <input
            type="checkbox"
            checked={autosaveState.enabled}
            onChange={(e) => autosaveState.setEnabled(e.target.checked)}
            className="rounded bg-zinc-800 border-zinc-700 accent-amber-500 focus:ring-amber-500 w-3.5 h-3.5"
          />
          <span>{autosaveState.status === 'error' ? 'Autozapis: błąd' : 'Autozapis'}</span>
        </label>
      </div>

      {isMadsOpen && (
        <MadsExportDialog
          filename={`${banks[activeBankId]?.name.replace(/[^a-z0-9_-]/gi, '_').toLowerCase() || 'atari_project'}.asm`}
          onClose={() => setIsMadsOpen(false)}
        />
      )}
    </header>
  );
};
