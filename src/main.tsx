import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import './styles/tokens.css';
import './styles/base.css';
import { App } from './App';
import { useUI } from './store/useUI';

const updateSW = registerSW({
  onNeedRefresh() {
    useUI.getState().setSwUpdateReady(true);
  },
  onOfflineReady() {
    // Offline precache ready silently.
  },
});

(window as unknown as { __poe2UpdateSW?: (reload?: boolean) => Promise<void> }).__poe2UpdateSW = updateSW;

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
