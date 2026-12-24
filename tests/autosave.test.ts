import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AUTOSAVE_DELAY_MS,
  AUTOSAVE_ENABLED_KEY,
  AUTOSAVE_PROJECT_KEY,
  createAutosave,
} from '../src/store/autosave';
import { useAppStore } from '../src/store/appStore';

class MemoryStorage {
  data = new Map<string, string>();
  failWrites = false;
  getItem = (k: string) => this.data.get(k) ?? null;
  setItem = (k: string, v: string) => {
    if (this.failWrites) throw new Error('QuotaExceededError');
    this.data.set(k, v);
  };
  removeItem = (k: string) => void this.data.delete(k);
}

const initialState = useAppStore.getState();

/** Simulates a page reload: the project in memory is gone, the storage stays. */
function reload(storage: MemoryStorage) {
  useAppStore.setState({ ...initialState }, true);
  const next = createAutosave(() => storage);
  next.start();
  return next;
}

describe('autosave', () => {
  let storage: MemoryStorage;
  let autosave: ReturnType<typeof createAutosave>;

  beforeEach(() => {
    vi.useFakeTimers();
    useAppStore.setState({ ...initialState }, true);
    storage = new MemoryStorage();
    autosave = createAutosave(() => storage);
    autosave.start();
  });

  afterEach(() => {
    autosave.stop();
    vi.useRealTimers();
  });

  it('is off by default and stores nothing', () => {
    useAppStore.getState().createBank('Bank A');
    vi.advanceTimersByTime(AUTOSAVE_DELAY_MS * 2);

    expect(autosave.store.getState().enabled).toBe(false);
    expect(storage.data.size).toBe(0);
  });

  it('saves the current project as soon as it is switched on', () => {
    useAppStore.getState().createBank('Bank A');
    autosave.store.getState().setEnabled(true);

    expect(storage.getItem(AUTOSAVE_PROJECT_KEY)).toContain('Bank A');
  });

  it('restores banks, names and screen after a reload, with clean history', () => {
    autosave.store.getState().setEnabled(true);
    const id = useAppStore.getState().createBank('Mój font', new Uint8Array(1024).fill(7));
    useAppStore.getState().setRowBank(2, id);
    useAppStore.getState().setScreenChar(2, 5, 200);
    vi.advanceTimersByTime(AUTOSAVE_DELAY_MS);
    autosave.stop();

    autosave = reload(storage);

    const state = useAppStore.getState();
    expect(autosave.store.getState().enabled).toBe(true);
    expect(state.banks[id].name).toBe('Mój font');
    expect(state.banks[id].data[1023]).toBe(7);
    expect(state.screenRows[2].bankId).toBe(id);
    expect(state.screenRows[2].charData[5]).toBe(200);
    expect(state.undoStack).toHaveLength(0);
  });

  it('groups quick edits into one save', () => {
    autosave.store.getState().setEnabled(true);
    const setItem = vi.spyOn(storage, 'setItem');
    for (let i = 0; i < 20; i++) useAppStore.getState().setScreenChar(0, i, i + 1);
    expect(setItem).not.toHaveBeenCalled();
    vi.advanceTimersByTime(AUTOSAVE_DELAY_MS);

    expect(setItem).toHaveBeenCalledTimes(1);
  });

  it('flush writes pending changes at once, but never without changes', () => {
    autosave.store.getState().setEnabled(true);
    const setItem = vi.spyOn(storage, 'setItem');
    autosave.flush();
    expect(setItem).not.toHaveBeenCalled();

    useAppStore.getState().createBank('Tuż przed zamknięciem');
    autosave.flush();
    expect(storage.getItem(AUTOSAVE_PROJECT_KEY)).toContain('Tuż przed zamknięciem');
  });

  it('removes the saved copy when switched off', () => {
    autosave.store.getState().setEnabled(true);
    useAppStore.getState().createBank('Bank A');
    autosave.store.getState().setEnabled(false);
    vi.advanceTimersByTime(AUTOSAVE_DELAY_MS * 2);

    expect(storage.getItem(AUTOSAVE_PROJECT_KEY)).toBeNull();
    expect(storage.getItem(AUTOSAVE_ENABLED_KEY)).toBeNull();
  });

  it('reports an error when the browser refuses to store, then recovers', () => {
    autosave.store.getState().setEnabled(true);
    storage.failWrites = true;
    useAppStore.getState().createBank('Bank A');
    vi.advanceTimersByTime(AUTOSAVE_DELAY_MS);
    expect(autosave.store.getState().status).toBe('error');

    storage.failWrites = false;
    useAppStore.getState().createBank('Bank B');
    vi.advanceTimersByTime(AUTOSAVE_DELAY_MS);
    expect(autosave.store.getState().status).toBe('saved');
  });

  it('starts normally when the saved copy is damaged', () => {
    autosave.stop();
    storage.data.set(AUTOSAVE_ENABLED_KEY, '1');
    storage.data.set(AUTOSAVE_PROJECT_KEY, '{broken');

    autosave = reload(storage);

    expect(useAppStore.getState().screenRows).toHaveLength(24);
    expect(autosave.store.getState().status).toBe('error');
  });

  it('works when the browser blocks storage entirely', () => {
    autosave.stop();
    autosave = createAutosave(() => {
      throw new Error('SecurityError');
    });
    autosave.start();
    autosave.store.getState().setEnabled(true);

    expect(autosave.store.getState().enabled).toBe(false);
    expect(autosave.store.getState().status).toBe('error');
  });

  it('restores a valid row selection when the saved one no longer exists', () => {
    autosave.store.getState().setEnabled(true);
    useAppStore.setState({ selectedRowIndex: 99 });
    vi.advanceTimersByTime(AUTOSAVE_DELAY_MS);
    autosave.stop();

    autosave = reload(storage);

    expect(useAppStore.getState().selectedRowIndex).toBe(23);
  });
});
