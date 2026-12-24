/**
 * File I/O utilities for importing and exporting Atari .fnt raw binary files.
 */

export function exportFontBinary(bankData: Uint8Array, filename: string = 'charset.fnt'): void {
  // Always ensure exactly 1024 bytes (or 2048 if double bank)
  const bufferCopy = new Uint8Array(bankData.buffer.slice(bankData.byteOffset, bankData.byteOffset + bankData.byteLength));
  const blob = new Blob([bufferCopy.buffer as ArrayBuffer], { type: 'application/octet-stream' });
  const url = URL.createObjectURL(blob);

  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.fnt') ? filename : `${filename}.fnt`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);

  setTimeout(() => URL.revokeObjectURL(url), 2000);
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
