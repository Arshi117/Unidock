import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { browser } from 'wxt/browser';
import { App } from '../../pages/App';
import '../../pages/app.css';
import { openDatabase } from '../../store/database';

const root = document.getElementById('root');
if (!root) throw new Error('app/index.html has no #root');

createRoot(root).render(
  <StrictMode>
    <App
      language="en"
      version={browser.runtime.getManifest().version}
      openStore={openDatabase}
    />
  </StrictMode>,
);
