import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Copy, Download, X } from 'lucide-react';
import { useAppStore } from '../../store/appStore';
import { generateMads, MadsExportOptions } from '../../utils/madsExport';

interface MadsExportDialogProps {
  filename: string;
  onClose: () => void;
}

export const MadsExportDialog: React.FC<MadsExportDialogProps> = ({ filename, onClose }) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const { banks, activeBankId, screenRows, revision } = useAppStore();
  const [options, setOptions] = useState<MadsExportOptions>({ fonts: 'all', screen: true, colors: true });
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'error'>('idle');

  const isEmpty = options.fonts === 'none' && !options.screen && !options.colors;
  const code = useMemo(
    () => (isEmpty ? '' : generateMads({ banks, activeBankId, screenRows }, options)),
    // `revision` covers buffers that are edited in place.
    [banks, activeBankId, screenRows, options, isEmpty, revision]
  );

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  const change = (next: Partial<MadsExportOptions>) => {
    setOptions((current) => ({ ...current, ...next }));
    setCopyStatus('idle');
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopyStatus('copied');
    } catch {
      setCopyStatus('error');
    }
  };

  const handleDownload = () => {
    const url = URL.createObjectURL(new Blob([code], { type: 'text/plain;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  };

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      aria-labelledby="mads-export-title"
      className="m-auto w-[min(760px,92vw)] rounded-xl border border-zinc-700 bg-zinc-900 p-4 text-zinc-100 shadow-2xl backdrop:bg-black/70"
    >
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h2 id="mads-export-title" className="text-sm font-semibold uppercase tracking-wide">
            Eksport do MADS
          </h2>
          <button
            onClick={() => dialogRef.current?.close()}
            aria-label="Zamknij"
            className="p-1 rounded text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs text-zinc-300">
          <label className="flex items-center gap-1.5">
            Fonty:
            <select
              value={options.fonts}
              onChange={(e) => change({ fonts: e.target.value as MadsExportOptions['fonts'] })}
              className="bg-zinc-950 border border-zinc-700 rounded px-1.5 py-1 cursor-pointer"
            >
              <option value="all">wszystkie banki</option>
              <option value="active">tylko aktywny bank</option>
              <option value="none">bez fontów</option>
            </select>
          </label>
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={options.screen}
              onChange={(e) => change({ screen: e.target.checked })}
              className="accent-amber-500"
            />
            Mapa ekranu
          </label>
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={options.colors}
              onChange={(e) => change({ colors: e.target.checked })}
              className="accent-amber-500"
            />
            Kolory wierszy
          </label>
        </div>

        <textarea
          readOnly
          value={code}
          aria-label="Podgląd kodu"
          placeholder="Wybierz, co wyeksportować."
          wrap="off"
          className="h-80 w-full resize-none rounded border border-zinc-800 bg-zinc-950 p-2 font-mono text-[11px] text-zinc-300 focus:outline-none focus:ring-1 focus:ring-amber-500"
        />

        <div className="flex items-center justify-end gap-2 text-xs font-medium">
          <span role="status" className={copyStatus === 'error' ? 'text-red-400' : 'text-emerald-400'}>
            {copyStatus === 'copied' && 'Skopiowano'}
            {copyStatus === 'error' && 'Przeglądarka zablokowała schowek. Pobierz plik.'}
          </span>
          <button
            onClick={handleCopy}
            disabled={isEmpty}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 disabled:opacity-30 transition"
          >
            <Copy className="w-3.5 h-3.5" /> Kopiuj
          </button>
          <button
            onClick={handleDownload}
            disabled={isEmpty}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-amber-500 hover:bg-amber-400 text-zinc-950 font-semibold disabled:opacity-30 transition"
          >
            <Download className="w-3.5 h-3.5" /> Pobierz .asm
          </button>
        </div>
      </div>
    </dialog>
  );
};
