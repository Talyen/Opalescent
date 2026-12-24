// Desktop window for Opalescent on macOS and Windows.
// `npm run dev:desktop` plays the source with live reload. `npm run desktop` plays the production build.
import { app, BrowserWindow, Menu, net, protocol, shell } from 'electron';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const NAME = 'Opalescent';
const ORIGIN = 'opalescent://game';
// Fixed, because saves belong to the address. Differs from the browser's ports so both can run at once.
const DEV_PORT = 5175;
const root = fileURLToPath(new URL('..', import.meta.url));
const dist = path.join(root, 'dist');
const icon = path.join(root, 'public/icons/icon-512.png');
const dev = !app.isPackaged && process.argv.includes('--dev');

let win;

app.setName(NAME);
app.setPath('userData', path.join(app.getPath('appData'), dev ? `${NAME} Dev` : NAME));
protocol.registerSchemesAsPrivileged([
  { scheme: 'opalescent', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }
]);

/** Serves the production build, and nothing outside it. */
function serveBuild() {
  protocol.handle('opalescent', (request) => {
    const file = path.join(dist, decodeURIComponent(new URL(request.url).pathname));
    const missing = () => new Response('Not found', { status: 404 });
    if (!file.startsWith(dist + path.sep)) return missing();
    const page = file === dist + path.sep ? path.join(dist, 'index.html') : file;
    return net.fetch(pathToFileURL(page).href).catch(missing);
  });
  return `${ORIGIN}/`;
}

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

function buildMenu() {
  const mac = process.platform === 'darwin';
  return Menu.buildFromTemplate([
    ...(mac ? [{ role: 'appMenu' }, { role: 'editMenu' }] : []),
    {
      label: 'View',
      submenu: [...(dev ? [{ role: 'reload' }, { role: 'toggleDevTools' }] : []), { role: 'togglefullscreen' }]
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
