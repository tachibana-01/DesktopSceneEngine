import { createRoot } from 'react-dom/client';
import './spike.css';
import {ThemeProvider} from './themes/theme.tsx';
import './themes/appearance.css';
import './themes/launcher.css';
import './themes/main.css';
import './themes/music.css';
import './themes/miku.css';
import './themes/orbit.css';
import './themes/redbull.css';
import './themes/ferrari.css';
import './themes/marlboro.css';
import { launcherEntryMode } from './ProductionLauncherFacade.ts';
import { isModelCSessionPage } from './sessionComposition.ts';
import './sessionComposition.css';

// Personal prints are optional. The built-in edition works without this ignored directory.
import.meta.glob('./themes/art/miku.local/*.css', {eager:true});

const rootElement = document.getElementById('root');
if (rootElement === null) throw new Error('The application root element is missing.');
const mode = launcherEntryMode(window.location.search, false);
const view = new URLSearchParams(window.location.search).get('view');
// Set before the first React paint. A URL flag alone cannot make a prototype,
// Launcher, or nonnative Session transparent.
if(isModelCSessionPage(window.location.search))document.documentElement.dataset.sessionComposition='model-c-production';
else delete document.documentElement.dataset.sessionComposition;
document.title = 'DSEF — ' + (view === 'background-music' ? 'Music' : view === 'session' ? 'Main Window' : 'Launcher');
async function loadSurface() {
  if (mode === 'production' && view === 'background-music') {
    const {ProductionBackgroundMusicShell} = await import('./ProductionBackgroundMusicShell');
    return <ProductionBackgroundMusicShell />;
  }
  if (mode === 'production' && view === 'session') {
    const {ProductionSessionShell} = await import('./ProductionSessionShell');
    return <ProductionSessionShell />;
  }
  const {LauncherEntryFailure, ProductionLauncherShell} = await import('./ProductionLauncherShell');
  return mode === 'production' ? <ProductionLauncherShell /> : <LauncherEntryFailure />;
}
const root = createRoot(rootElement);
void loadSurface().then(surface => root.render(<ThemeProvider>{surface}</ThemeProvider>));
