import './ui/styles.css';
import { App } from './core/App.js';

const app = new App({
  canvas: document.querySelector('#world-canvas'),
  uiRoot: document.querySelector('#ui-root'),
  labelLayer: document.querySelector('#label-layer')
});

if (import.meta.env.DEV) {
  window.__NICOLOX_APP__ = app;
}

app.start().catch((error) => {
  console.error(error);
  const root = document.querySelector('#ui-root');
  root.innerHTML = `<div class="fatal-panel"><strong>Boot failed</strong><span>${error.message}</span></div>`;
});

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`, { scope: import.meta.env.BASE_URL }).catch((error) => {
      console.warn('Service worker registration failed', error);
    });
  });
}
