import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { autosave } from './store/autosave';
import './index.css';

// Restore the autosaved project before the first render, and never lose the last edits on close.
autosave.start();
window.addEventListener('pagehide', autosave.flush);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') autosave.flush();
});

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
