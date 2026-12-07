import React from 'react';
import ReactDOM from 'react-dom/client';
import 'leaflet/dist/leaflet.css';
import './index.css';
import { I18nProvider } from 'react-aria-components';
import { App } from './App';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    {/* Serbian (Latin) locale for React Aria / Untitled UI: dd.mm.yyyy dates, 24h time, Monday-first calendar. */}
    <I18nProvider locale="sr-Latn-RS">
      <App />
    </I18nProvider>
  </React.StrictMode>,
);

if (import.meta.env.DEV) {
  // debugging hook for local development only
  import('./store/db').then((m) => ((window as unknown as Record<string, unknown>).__stDb = m.useDb));
}
