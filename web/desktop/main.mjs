// Desktop window for Opalescent on macOS and Windows.
// `npm run dev:desktop` plays the source with live reload. `npm run desktop` plays the production build.
import { app, BrowserWindow, dialog, Menu, shell } from 'electron';
import path from 'node:path';
import { applyFrameRate, rememberUnlimited, wantsUnlimited } from './frameRate.mjs';
import { registerOrigin, root, serveBuild } from './serve.mjs';

const NAME = 'Opalescent';
// Fixed, because saves belong to the address. Differs from the browser's ports so both can run at once.
const DEV_PORT = 5175;
const icon = path.join(root, 'public/icons/icon-512.png');
const dev = !app.isPackaged && process.argv.includes('--dev');

let win;

app.setName(NAME);
app.setPath('userData', path.join(app.getPath('appData'), dev ? `${NAME} Dev` : NAME));
registerOrigin();
const unlimited = wantsUnlimited(app);
applyFrameRate(app, unlimited);

async function serveSource() {
  const { createServer } = await import('vite');
  const server = await createServer({ root, server: { host: '127.0.0.1', port: DEV_PORT, strictPort: true, open: false } });
  await server.listen();
  return `http://127.0.0.1:${DEV_PORT}/?qa`;
}

function openWindow(url) {
  win = new BrowserWindow({
    title: NAME,
    icon,
    width: 1280,
    height: 720,
    minWidth: 960,
    minHeight: 540,
    useContentSize: true,
    backgroundColor: '#050407',
    autoHideMenuBar: true,
    webPreferences: { devTools: dev }
  });
  // Web links open in the browser. The window only ever shows the game.
  win.webContents.setWindowOpenHandler((link) => {
    if (link.url.startsWith('https://')) void shell.openExternal(link.url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (event) => {
    if (new URL(event.url).host !== new URL(url).host) event.preventDefault();
  });
  return win.loadURL(url);
}

/** The display's own rate is the default. Changing it needs a new window, and a run in progress is already saved. */
async function setUnlimited(item) {
  rememberUnlimited(app, item.checked);
  const { response } = await dialog.showMessageBox(win, {
    message: 'Restart Opalescent to change the frame rate', detail: 'A battle in progress starts over.', buttons: ['Restart', 'Later'], defaultId: 0, cancelId: 1
  });
  if (response === 1) return;
  app.relaunch();
  app.quit();
}

function buildMenu() {
  const mac = process.platform === 'darwin';
  return Menu.buildFromTemplate([
    ...(mac ? [{ role: 'appMenu' }, { role: 'editMenu' }] : []),
    {
      label: 'View',
      submenu: [...(dev ? [{ role: 'reload' }, { role: 'toggleDevTools' }] : []), { label: 'Unlimited Frame Rate', type: 'checkbox', checked: unlimited, click: setUnlimited }, { role: 'togglefullscreen' }]
    },
    ...(mac ? [{ role: 'windowMenu' }] : [])
  ]);
}

async function start() {
  await app.whenReady();
  Menu.setApplicationMenu(buildMenu());
  if (!app.isPackaged) app.dock?.setIcon(icon);
  await openWindow(dev ? await serveSource() : serveBuild());
}

// A second launch brings the open window forward, since two copies would fight over one save.
if (app.requestSingleInstanceLock()) {
  app.on('second-instance', () => {
    if (win?.isMinimized()) win.restore();
    win?.focus();
  });
  app.on('window-all-closed', () => app.quit());
  start().catch((error) => {
    console.error(error);
    app.exit(1);
  });
} else {
  console.log(`${NAME} is already open.`);
  app.quit();
}
