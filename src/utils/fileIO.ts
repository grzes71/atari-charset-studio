/**
 * File I/O utilities for importing and exporting Atari .fnt raw binary files.
 */

export function downloadBinary(data: Uint8Array, filename: string): void {
  const url = URL.createObjectURL(new Blob([new Uint8Array(data)], { type: 'application/octet-stream' }));

  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);

  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function exportFontBinary(bankData: Uint8Array, filename: string = 'charset.fnt'): void {
  downloadBinary(bankData, filename.endsWith('.fnt') ? filename : `${filename}.fnt`);
}

const FONT_EXTENSIONS = ['.fnt', '.rom', '.bin'];

/**
 * Reads a raw font file. Returns 1024 bytes (shorter fonts are padded) or 2048 bytes.
 */
export async function importFontBinary(file: File): Promise<Uint8Array> {
  const name = file.name.toLowerCase();
  if (!FONT_EXTENSIONS.some((ext) => name.endsWith(ext))) {
    throw new Error(`Plik „${file.name}” nie jest fontem. Obsługiwane rozszerzenia: ${FONT_EXTENSIONS.join(', ')}.`);
  }

  const rawBytes = new Uint8Array(await file.arrayBuffer());
  if (rawBytes.length === 0) {
    throw new Error('Plik jest pusty.');
  }
  if (rawBytes.length === 2048) return rawBytes;
  if (rawBytes.length > 1024 || rawBytes.length % 8 !== 0) {
    throw new Error(`Plik fontu ma ${rawBytes.length} bajtów. Obsługiwane są fonty 1024 B i 2048 B (lub krótsze, po 8 bajtów na znak).`);
  }

  const result = new Uint8Array(1024);
  result.set(rawBytes);
  return result;
}
