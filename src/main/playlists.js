const { EventEmitter } = require('events');
const fs = require('fs');
const path = require('path');
const { fetchPlaylistEntries } = require('./ytdlp');
const bins = require('./binaries');

const ARCHIVE_NAME = '.tubevault-archive.txt';

function safeName(name) {
  const cleaned = String(name || 'Playlist')
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[. ]+$/, '');
  return (cleaned || 'Playlist').slice(0, 120);
}

function readArchive(file) {
  try {
    return new Set(fs.readFileSync(file, 'utf8').split(/\r?\n/).map((l) => l.trim().split(/\s+/)[1]).filter(Boolean));
  } catch {
    return new Set();
  }
}

class PlaylistManager extends EventEmitter {
  constructor({ store, settings, downloads, root }) {
    super();
    this.store = store;        // { items: [] }
    this.settings = settings;
    this.downloads = downloads;
    this.root = root;          // función que devuelve la carpeta raíz
    this.sync = { state: 'idle', current: null, index: 0, total: 0, queue: [], found: 0 };
    this.proc = null;
    this._lastAuto = 0;
    this._timer = setInterval(() => this.tick(), 30 * 1000);
  }

  get items() { return this.store.data.items; }

  find(id) { return this.items.find((p) => p.id === id); }

  playlistsDir() { return path.join(this.root(), 'Playlists'); }

  list() {
    return this.items.map((p) => {
      const archive = readArchive(path.join(p.folder, ARCHIVE_NAME));
      const pending = this.downloads.jobs.filter((j) => j.playlistId === p.id && !['done', 'error', 'canceled'].includes(j.status)).length;
      return { ...p, downloaded: archive.size, pending, exists: fs.existsSync(p.folder) };
    });
  }

  changed() {
    this.store.save();
    this.emit('list');
  }

  // Empieza a seguir una playlist (o la reutiliza) y encola sus videos.
  add(info, opts) {
    let p = this.find(info.id);
    if (!p) {
      let folder = path.join(this.playlistsDir(), safeName(info.title));
      if (this.items.some((x) => x.folder === folder)) folder += ` (${info.id.slice(-6)})`;
      p = {
        id: info.id,
        url: info.url || `https://www.youtube.com/playlist?list=${info.id}`,
        title: info.title,
        uploader: info.uploader || '',
        thumbnail: info.thumbnail || null,
        folder,
        mode: opts.mode,
        quality: opts.quality,
        format: opts.format,
        autoSync: opts.autoSync !== false,
        total: info.entries.length,
        lastChecked: Date.now(),
        lastNew: 0,
        lastError: null,
        addedAt: Date.now(),
      };
      this.items.push(p);
    } else {
      Object.assign(p, { mode: opts.mode, quality: opts.quality, format: opts.format, autoSync: opts.autoSync !== false });
      p.total = info.entries.length;
      p.lastChecked = Date.now();
    }
    fs.mkdirSync(p.folder, { recursive: true });
    const queued = this.enqueueMissing(p, info.entries);
    this.changed();
    return { playlist: p, queued };
  }

  enqueueMissing(p, entries) {
    const archive = readArchive(path.join(p.folder, ARCHIVE_NAME));
    const missing = entries.filter((e) => !e.unavailable && !archive.has(e.id));
    return this.downloads.add(missing.map((e) => ({
      url: e.url,
      videoId: e.id,
      title: e.title,
      thumbnail: e.thumbnail,
      duration: e.duration,
      mode: p.mode,
      quality: p.quality,
      format: p.format,
      outDir: p.folder,
      archive: path.join(p.folder, ARCHIVE_NAME),
      playlistId: p.id,
      playlistTitle: p.title,
    })));
  }

  update(id, patch) {
    const p = this.find(id);
    if (!p) return;
    const allowed = ['autoSync', 'mode', 'quality', 'format'];
    for (const k of allowed) if (k in patch) p[k] = patch[k];
    this.changed();
  }

  async remove(id, deleteFiles, shell) {
    const p = this.find(id);
    if (!p) return;
    this.sync.queue = this.sync.queue.filter((x) => x !== id);
    if (this.sync.current === id) this.abortCurrent();
    this.downloads.removeForPlaylist(id);
    this.store.data.items = this.items.filter((x) => x.id !== id);
    this.changed();
    if (deleteFiles && fs.existsSync(p.folder)) {
      if (this.settings.data.deleteToTrash) await shell.trashItem(p.folder);
      else fs.rmSync(p.folder, { recursive: true, force: true });
    }
  }

  // Permite que un video borrado vuelva a descargarse en la próxima revisión.
  forgetVideo(archiveFile, videoId) {
    if (!archiveFile || !videoId) return;
    try {
      const lines = fs.readFileSync(archiveFile, 'utf8').split(/\r?\n/)
        .filter((l) => l.trim() && l.trim().split(/\s+/)[1] !== videoId);
      fs.writeFileSync(archiveFile, lines.join('\n') + (lines.length ? '\n' : ''));
    } catch { /* sin archivo */ }
  }

  // ---------- Sincronización ----------

  syncState() {
    const cur = this.sync.current ? this.find(this.sync.current) : null;
    return {
      state: this.sync.state,
      currentTitle: cur?.title || null,
      index: this.sync.index,
      total: this.sync.total,
      found: this.sync.found,
      schedulerPaused: !!this.settings.data.syncPaused,
      intervalMin: Number(this.settings.data.autoSyncMinutes) || 0,
      nextRun: this.nextRun(),
    };
  }

  nextRun() {
    const min = Number(this.settings.data.autoSyncMinutes) || 0;
    if (!min || this.settings.data.syncPaused) return null;
    return (this._lastAuto || Date.now()) + min * 60000;
  }

  emitSync() { this.emit('sync', this.syncState()); }

  // Revisa una o varias playlists. Si ya hay una revisión en curso, las añade.
  checkMany(ids) {
    const valid = ids.filter((id) => this.find(id));
    if (!valid.length) return;
    if (this.sync.state === 'idle') {
      this.sync = { state: 'running', current: null, index: 0, total: 0, queue: [], found: 0 };
    } else if (this.sync.state === 'stopped') {
      this.sync.state = 'running';
    }
    for (const id of valid) {
      if (!this.sync.queue.includes(id) && this.sync.current !== id) {
        this.sync.queue.push(id);
        this.sync.total += 1;
      }
    }
    this.emitSync();
    if (!this._looping) this.loop();
  }

  checkAll(auto = false) {
    const ids = this.items.filter((p) => !auto || p.autoSync).map((p) => p.id);
    if (auto) this._lastAuto = Date.now();
    this.checkMany(ids);
  }

  async loop() {
    this._looping = true;
    while (this.sync.queue.length && this.sync.state !== 'idle') {
      if (this.sync.state === 'paused') {
        await new Promise((r) => { this._resumeWaiter = r; });
        continue;
      }
      const id = this.sync.queue[0];
      this.sync.current = id;
      this.sync.index = this.sync.total - this.sync.queue.length + 1;
      this.emitSync();
      const p = this.find(id);
      if (!p) { this.sync.queue.shift(); continue; }
      try {
        const info = await fetchPlaylistEntries(p.url, this.settings.data, (proc) => { this.proc = proc; });
        const archive = readArchive(path.join(p.folder, ARCHIVE_NAME));
        const fresh = info.entries.filter((e) => !e.unavailable && !archive.has(e.id));
        const queued = this.enqueueMissing(p, info.entries);
        Object.assign(p, {
          title: info.title || p.title,
          thumbnail: info.thumbnail || p.thumbnail,
          total: info.entries.length,
          lastChecked: Date.now(),
          lastNew: fresh.length,
          lastError: null,
        });
        this.sync.found += queued;
        if (queued) this.emit('newVideos', { playlist: p, count: queued });
        this.sync.queue.shift();
      } catch (e) {
        if (e.aborted) {
          // Pausa: se reintenta esta playlist al reanudar. Detener: se vacía la cola.
          if (this.sync.state !== 'paused') this.sync.queue.shift();
        } else {
          p.lastError = e.message;
          p.lastChecked = Date.now();
          this.sync.queue.shift();
        }
      }
      this.sync.current = null;
      this.changed();
    }
    this._looping = false;
    const found = this.sync.found;
    const wasRunning = this.sync.state === 'running';
    this.sync = { state: 'idle', current: null, index: 0, total: 0, queue: [], found: 0 };
    this.emitSync();
    if (wasRunning) this.emit('syncDone', { found });
  }

  abortCurrent() {
    if (this.proc) {
      this.proc.killedByUser = true;
      bins.killTree(this.proc);
    }
  }

  pauseSync() {
    if (this.sync.state !== 'running') return;
    this.sync.state = 'paused';
    this.abortCurrent();
    this.emitSync();
  }

  resumeSync() {
    if (this.sync.state !== 'paused') return;
    this.sync.state = 'running';
    this._resumeWaiter?.();
    this._resumeWaiter = null;
    this.emitSync();
  }

  stopSync() {
    if (this.sync.state === 'idle') return;
    this.sync.queue = [];
    this.sync.state = 'stopped';
    this.abortCurrent();
    this._resumeWaiter?.();
    this._resumeWaiter = null;
    this.emitSync();
  }

  setSchedulerPaused(paused) {
    this.settings.data.syncPaused = !!paused;
    if (!paused) this._lastAuto = Date.now();
    this.settings.save();
    this.emitSync();
  }

  tick() {
    const min = Number(this.settings.data.autoSyncMinutes) || 0;
    if (!min || this.settings.data.syncPaused || this.sync.state !== 'idle') return;
    if (!this._lastAuto) this._lastAuto = Date.now();
    if (Date.now() - this._lastAuto >= min * 60000) this.checkAll(true);
  }

  startup() {
    this._lastAuto = Date.now();
    if (this.settings.data.syncOnStartup && !this.settings.data.syncPaused && this.items.some((p) => p.autoSync)) {
      setTimeout(() => this.checkAll(true), 4000);
    }
  }
}

module.exports = { PlaylistManager, safeName, ARCHIVE_NAME };
