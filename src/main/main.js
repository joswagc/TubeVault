const { app, BrowserWindow, ipcMain, dialog, shell, nativeTheme, Notification, clipboard, Tray, Menu, nativeImage } = require('electron');
const path = require('path');
const fs = require('fs');
const { JsonStore } = require('./store');
const bins = require('./binaries');
const ytdlp = require('./ytdlp');
const { DownloadManager } = require('./downloads');
const { PlaylistManager } = require('./playlists');
const library = require('./library');

if (!app.requestSingleInstanceLock()) {
  app.quit();
  process.exit(0);
}

app.setAppUserModelId('com.tubevault.app');

const userData = app.getPath('userData');
const ICON = path.join(__dirname, '..', 'assets', 'icon.png');

const settings = new JsonStore(path.join(userData, 'settings.json'), {
  downloadDir: path.join(app.getPath('videos'), 'TubeVault'),
  theme: 'dark',
  maxConcurrent: 2,
  defaultMode: 'video',
  defaultQuality: '1080',
  videoFormat: 'mp4',
  audioFormat: 'mp3',
  preferH264: true,
  embedThumbnail: true,
  embedMetadata: true,
  subtitles: 'off',
  rateLimit: '',
  cookiesBrowser: 'none',
  autoSyncMinutes: 60,
  syncOnStartup: true,
  syncPaused: false,
  notifications: true,
  clipboardWatch: true,
  deleteToTrash: true,
  closeToTray: true,
  openAtLogin: false,
  lastYtdlpUpdate: 0,
});
const jobsStore = new JsonStore(path.join(userData, 'downloads.json'), { jobs: [], files: {} });
const plStore = new JsonStore(path.join(userData, 'playlists.json'), { items: [] });

const root = () => settings.data.downloadDir;
const downloads = new DownloadManager({ store: jobsStore, settings, tmpRoot: path.join(userData, 'tmp') });
const playlists = new PlaylistManager({ store: plStore, settings, downloads, root });

let win = null;
let tray = null;
let quitting = false;
let ready = null; // promesa: yt-dlp disponible

const send = (ch, payload) => { if (win && !win.isDestroyed()) win.webContents.send(ch, payload); };

function notify(title, body) {
  if (!settings.data.notifications || !Notification.isSupported()) return;
  const n = new Notification({ title, body, icon: ICON, silent: false });
  n.on('click', () => showWindow());
  n.show();
}

function themeColors() {
  const dark = nativeTheme.shouldUseDarkColors;
  return { color: dark ? '#0d0d10' : '#f6f6f8', symbolColor: dark ? '#e8e8ec' : '#1b1b1f', height: 40 };
}

function applyTheme() {
  nativeTheme.themeSource = ['dark', 'light', 'system'].includes(settings.data.theme) ? settings.data.theme : 'dark';
  if (win && !win.isDestroyed()) {
    try { win.setTitleBarOverlay(themeColors()); } catch { /* plataforma sin overlay */ }
    win.setBackgroundColor(themeColors().color);
  }
}

function createWindow() {
  win = new BrowserWindow({
    width: 1180,
    height: 780,
    minWidth: 880,
    minHeight: 600,
    show: false,
    title: 'TubeVault',
    icon: ICON,
    backgroundColor: themeColors().color,
    titleBarStyle: 'hidden',
    titleBarOverlay: themeColors(),
    webPreferences: {
      preload: path.join(__dirname, '..', 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
    },
  });
  win.removeMenu();
  win.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
  win.once('ready-to-show', () => {
    if (!process.argv.includes('--hidden')) win.show();
  });
  win.on('close', (e) => {
    if (!quitting && settings.data.closeToTray) {
      e.preventDefault();
      win.hide();
    }
  });
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e) => e.preventDefault());
}

function showWindow() {
  if (!win || win.isDestroyed()) createWindow();
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}

function createTray() {
  const img = nativeImage.createFromPath(ICON).resize({ width: 16, height: 16 });
  tray = new Tray(img);
  tray.setToolTip('TubeVault');
  const rebuild = () => {
    const sync = playlists.syncState();
    tray.setContextMenu(Menu.buildFromTemplate([
      { label: 'Abrir TubeVault', click: showWindow },
      { type: 'separator' },
      { label: 'Pausar todas las descargas', click: () => downloads.pauseAll() },
      { label: 'Reanudar descargas', click: () => downloads.resumeAll() },
      { label: 'Buscar videos nuevos ahora', click: () => playlists.checkAll() },
      { label: 'Pausar actualización automática', type: 'checkbox', checked: sync.schedulerPaused, click: (m) => playlists.setSchedulerPaused(m.checked) },
      { type: 'separator' },
      { label: 'Salir', click: () => { quitting = true; app.quit(); } },
    ]));
  };
  rebuild();
  tray.on('click', showWindow);
  playlists.on('sync', rebuild);
}

// ---------- Eventos de los gestores hacia la interfaz ----------

downloads.on('list', () => {
  send('jobs:list', downloads.list());
  send('pl:list', playlists.list());
});
downloads.on('job', (j) => send('jobs:update', j));
downloads.on('activity', () => {
  if (win && !win.isDestroyed()) win.setProgressBar(downloads.overallProgress());
});
setInterval(() => {
  if (win && !win.isDestroyed()) win.setProgressBar(downloads.overallProgress());
}, 1000);
downloads.on('done', (j) => {
  if (j.playlistId) send('pl:list', playlists.list());
  // Agrupa las notificaciones de playlists: solo avisa por videos sueltos.
  if (!j.playlistId && j.filePath) notify('Descarga completada', j.title);
  const stillBusy = downloads.jobs.some((x) => x.playlistId === j.playlistId && ['queued', 'downloading', 'processing'].includes(x.status));
  if (j.playlistId && !stillBusy) notify('Playlist al día', `${j.playlistTitle}: descargas terminadas`);
});
downloads.on('failed', (j) => notify('Error en la descarga', `${j.title}\n${j.error || ''}`));

playlists.on('list', () => send('pl:list', playlists.list()));
playlists.on('sync', (s) => send('sync:state', s));
playlists.on('newVideos', ({ playlist, count }) => {
  notify('Videos nuevos', `${playlist.title}: ${count} video${count === 1 ? '' : 's'} nuevo${count === 1 ? '' : 's'}`);
});

// ---------- IPC ----------

const handle = (ch, fn) => ipcMain.handle(ch, async (_e, ...args) => {
  try {
    return { ok: true, data: await fn(...args) };
  } catch (e) {
    return { ok: false, error: e.message || String(e) };
  }
});

handle('settings:get', () => settings.data);
handle('settings:set', (patch) => {
  const prevRoot = settings.data.downloadDir;
  Object.assign(settings.data, patch);
  settings.save();
  if ('theme' in patch) applyTheme();
  if ('openAtLogin' in patch) app.setLoginItemSettings({ openAtLogin: !!patch.openAtLogin, args: ['--hidden'] });
  if ('maxConcurrent' in patch) downloads.pump();
  if ('autoSyncMinutes' in patch) { playlists._lastAuto = Date.now(); playlists.emitSync(); }
  if (prevRoot !== settings.data.downloadDir) send('lib:changed');
  return settings.data;
});
handle('dialog:folder', async () => {
  const r = await dialog.showOpenDialog(win, { properties: ['openDirectory', 'createDirectory'], defaultPath: root() });
  return r.canceled ? null : r.filePaths[0];
});
handle('app:info', async () => ({
  version: app.getVersion(),
  ytdlp: await bins.ytdlpVersion(),
  userData,
}));
handle('ytdlp:update', async () => {
  const r = await bins.updateYtdlp();
  settings.data.lastYtdlpUpdate = Date.now();
  settings.save();
  return r;
});
handle('clipboard:read', () => clipboard.readText());

handle('analyze', async (url, opts) => {
  await ready;
  return ytdlp.analyze(url, settings.data, opts);
});

handle('download:video', ({ info, mode, quality, format }) => {
  const n = downloads.add([{
    url: info.url, videoId: info.id, title: info.title, thumbnail: info.thumbnail, duration: info.duration,
    mode, quality, format, outDir: path.join(root(), 'Videos'),
  }]);
  if (!n) throw new Error('Este video ya está en la cola');
  return n;
});

handle('download:playlist', ({ info, mode, quality, format, autoSync }) => {
  const r = playlists.add(info, { mode, quality, format, autoSync });
  return { queued: r.queued, folder: r.playlist.folder };
});

handle('jobs:list', () => downloads.list());
handle('jobs:action', (action, id) => {
  const fn = { pause: 'pause', resume: 'resume', cancel: 'cancel', remove: 'remove', retry: 'resume' }[action];
  if (fn) downloads[fn](id);
});
handle('jobs:pauseAll', () => downloads.pauseAll());
handle('jobs:resumeAll', () => downloads.resumeAll());
handle('jobs:clear', () => downloads.clearFinished());

handle('pl:list', () => playlists.list());
handle('pl:check', (ids) => (ids ? playlists.checkMany(ids) : playlists.checkAll()));
handle('pl:update', (id, patch) => playlists.update(id, patch));
handle('pl:remove', (id, deleteFiles) => playlists.remove(id, deleteFiles, shell));
handle('sync:state', () => playlists.syncState());
handle('sync:pause', () => playlists.pauseSync());
handle('sync:resume', () => playlists.resumeSync());
handle('sync:stop', () => playlists.stopSync());
handle('sync:scheduler', (paused) => playlists.setSchedulerPaused(paused));

handle('lib:scan', () => library.scan(root(), playlists.items));
handle('lib:delete', async (paths, { allowRedownload } = {}) => {
  const files = jobsStore.data.files;
  let deleted = 0;
  const errors = [];
  for (const p of paths) {
    try {
      if (settings.data.deleteToTrash) await shell.trashItem(p);
      else fs.rmSync(p, { force: true });
      deleted += 1;
      const meta = files[p];
      if (allowRedownload && meta?.archive) playlists.forgetVideo(meta.archive, meta.videoId);
      delete files[p];
    } catch (e) {
      errors.push(`${path.basename(p)}: ${e.message}`);
    }
  }
  jobsStore.save();
  send('pl:list', playlists.list());
  if (errors.length) throw new Error(`No se pudieron borrar ${errors.length} archivo(s). ¿Está abierto en otro programa?`);
  return deleted;
});
handle('shell:open', async (p) => {
  const err = await shell.openPath(p);
  if (err) throw new Error(err);
});
handle('shell:reveal', (p) => {
  if (!fs.existsSync(p)) throw new Error('El archivo ya no existe');
  shell.showItemInFolder(p);
});
handle('shell:openFolder', async (p) => {
  const dir = p || root();
  fs.mkdirSync(dir, { recursive: true });
  await shell.openPath(dir);
});
handle('shell:external', (url) => shell.openExternal(url));

// ---------- Arranque ----------

app.on('second-instance', showWindow);

app.whenReady().then(() => {
  applyTheme();
  nativeTheme.on('updated', applyTheme);
  createWindow();
  createTray();

  ready = bins.ensureYtdlp((p) => send('setup', { state: 'downloading', progress: p }))
    .then(() => {
      send('setup', { state: 'ready' });
      downloads.pump();
      playlists.startup();
      // Mantener yt-dlp al día (YouTube cambia a menudo).
      if (Date.now() - (settings.data.lastYtdlpUpdate || 0) > 3 * 24 * 3600 * 1000) {
        bins.updateYtdlp().then(() => { settings.data.lastYtdlpUpdate = Date.now(); settings.save(); });
      }
    })
    .catch((e) => {
      send('setup', { state: 'error', error: e.message });
      throw e;
    });
  ready.catch(() => {});

  ipcMain.on('renderer:ready', () => {
    bins.ytdlpVersion().then((v) => send('setup', v ? { state: 'ready' } : { state: 'downloading', progress: 0 }));
  });
});

app.on('before-quit', () => {
  quitting = true;
  downloads.shutdown();
  settings.flush();
  plStore.flush();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin' && !settings.data.closeToTray) app.quit();
});
