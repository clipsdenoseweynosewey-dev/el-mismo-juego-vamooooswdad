/* Envoltura de escritorio (Windows / macOS / Linux) con Electron.
   El juego se sirve con un protocolo propio (app://pares/) en lugar de file://, así:
   - localStorage (récords, monedas, ajustes) mantiene siempre el mismo origen y no se pierde;
   - fetch() de los sonidos funciona y se usa el audio de baja latencia (Web Audio). */
const { app, BrowserWindow, protocol, Menu } = require('electron');
const path = require('path');
const fs = require('fs');

const WWW = path.join(__dirname, '..', 'www');
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png',
  '.mp3': 'audio/mpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon'
};

protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }
]);

function createWindow() {
  const win = new BrowserWindow({
    width: 600, height: 880, minWidth: 380, minHeight: 600,
    backgroundColor: '#0F1115', title: 'Pares de color', autoHideMenuBar: true,
    icon: path.join(WWW, 'icons', 'icon-512.png'),
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, autoplayPolicy: 'no-user-gesture-required' }
  });
  win.loadURL('app://pares/index.html');
  /* Nada de abrir ventanas nuevas ni navegar fuera del juego. */
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('app://pares/')) e.preventDefault(); });
  /* F11 = pantalla completa. */
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type === 'keyDown' && input.key === 'F11') { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); }
  });
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    const w = BrowserWindow.getAllWindows()[0];
    if (w) { if (w.isMinimized()) w.restore(); w.focus(); }
  });
  app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    protocol.handle('app', async (request) => {
      try {
        let rel = decodeURIComponent(new URL(request.url).pathname);
        if (rel === '/' || rel === '') rel = '/index.html';
        const file = path.normalize(path.join(WWW, rel));
        if (file !== WWW && !file.startsWith(WWW + path.sep)) return new Response('Prohibido', { status: 403 });
        const data = await fs.promises.readFile(file);   /* fs entiende el empaquetado .asar */
        return new Response(data, { headers: { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream' } });
      } catch (err) {
        return new Response('No encontrado', { status: 404 });
      }
    });
    createWindow();
    app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
  });
  app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
}
