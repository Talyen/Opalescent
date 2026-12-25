// The production build at a fixed address, for the desktop window and the performance check.
import { net, protocol } from 'electron';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const ORIGIN = 'opalescent://game';
export const root = fileURLToPath(new URL('..', import.meta.url));
const dist = path.join(root, 'dist');

/** Call before the app is ready. */
export function registerOrigin() {
  protocol.registerSchemesAsPrivileged([
    { scheme: 'opalescent', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }
  ]);
}

/** Serves the production build, and nothing outside it. */
export function serveBuild() {
  protocol.handle('opalescent', (request) => {
    const file = path.join(dist, decodeURIComponent(new URL(request.url).pathname));
    const missing = () => new Response('Not found', { status: 404 });
    if (!file.startsWith(dist + path.sep)) return missing();
    const page = file === dist + path.sep ? path.join(dist, 'index.html') : file;
    return net.fetch(pathToFileURL(page).href).catch(missing);
  });
  return `${ORIGIN}/`;
}
