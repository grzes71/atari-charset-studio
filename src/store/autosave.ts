import { createStore, StoreApi } from 'zustand/vanilla';
import { parseProject, serializeProject } from '../utils/projectIO';
import { useAppStore } from './appStore';

export const AUTOSAVE_ENABLED_KEY = 'atari-charset-studio:autosave';
export const AUTOSAVE_PROJECT_KEY = 'atari-charset-studio:autosave-project';
export const AUTOSAVE_DELAY_MS = 800;

export type AutosaveStatus = 'idle' | 'saved' | 'error';

export interface AutosaveState {
  enabled: boolean;
  status: AutosaveStatus;
  savedAt: Date | null;
  setEnabled: (enabled: boolean) => void;
}

type AutosaveStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export interface Autosave {
  store: StoreApi<AutosaveState>;
  /** Restores the saved project (when enabled) and starts watching for changes. */
  start: () => void;
  stop: () => void;
  /** Writes pending changes immediately. Does nothing when there are none. */
  flush: () => void;
}

/**
 * Optional autosave of the whole project in the browser. The storage is resolved lazily,
 * because merely reading `window.localStorage` throws when the browser blocks it.
 */
export function createAutosave(getStorage: () => AutosaveStorage): Autosave {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let unsubscribe: (() => void) | null = null;

  const cancelPending = () => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
  };

  const save = () => {
    cancelPending();
    try {
      getStorage().setItem(AUTOSAVE_PROJECT_KEY, serializeProject(useAppStore.getState()));
      store.setState({ status: 'saved', savedAt: new Date() });
    } catch (err) {
      console.error('Autosave failed:', err);
      store.setState({ status: 'error' });
    }
  };

  const store = createStore<AutosaveState>((set) => ({
    enabled: false,
    status: 'idle',
    savedAt: null,
    setEnabled: (enabled) => {
      cancelPending();
      try {
        const storage = getStorage();
        if (enabled) {
          storage.setItem(AUTOSAVE_ENABLED_KEY, '1');
        } else {
          storage.removeItem(AUTOSAVE_ENABLED_KEY);
          storage.removeItem(AUTOSAVE_PROJECT_KEY);
        }
      } catch (err) {
        console.error('Autosave setting could not be stored:', err);
        set({ enabled: false, status: 'error' });
        return;
      }
      set({ enabled, status: 'idle', savedAt: null });
      if (enabled) save();
    },
  }));

  const restore = () => {
    try {
      const storage = getStorage();
      if (storage.getItem(AUTOSAVE_ENABLED_KEY) !== '1') return;
      store.setState({ enabled: true });

      const saved = storage.getItem(AUTOSAVE_PROJECT_KEY);
      if (!saved) return;
      useAppStore.getState().importProject(parseProject(saved));
      // The restored project is the starting point, so there is nothing to undo.
      useAppStore.setState({ undoStack: [], redoStack: [] });
    } catch (err) {
      console.error('Autosaved project could not be restored:', err);
      store.setState({ status: 'error' });
    }
  };

  return {
    store,
    start: () => {
      if (unsubscribe) return;
      restore();
      unsubscribe = useAppStore.subscribe(() => {
        if (!store.getState().enabled) return;
        cancelPending();
        timer = setTimeout(save, AUTOSAVE_DELAY_MS);
      });
    },
    stop: () => {
      cancelPending();
      unsubscribe?.();
      unsubscribe = null;
    },
    flush: () => {
      if (timer !== null) save();
    },
  };
}

export const autosave = createAutosave(() => window.localStorage);
