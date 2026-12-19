const { EventEmitter } = require('events');
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const bins = require('./binaries');
const { buildDownloadArgs } = require('./ytdlp');

const ACTIVE = new Set(['downloading', 'processing']);
const FINISHED = new Set(['done', 'error', 'canceled']);

const num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

class DownloadManager extends EventEmitter {
  constructor({ store, settings, tmpRoot }) {
    super();
    this.store = store;          // { jobs: [] , files: {} }
    this.settings = settings;    // JsonStore de ajustes
    this.tmpRoot = tmpRoot;
    this.procs = new Map();
    this._emitTimers = new Map();
    // Tras reiniciar, lo que estaba descargando vuelve a la cola.
    for (const j of this.jobs) {
      if (ACTIVE.has(j.status)) j.status = 'queued';
      j.speed = null; j.eta = null;
    }
  }

  get jobs() { return this.store.data.jobs; }

  list() { return this.jobs.map((j) => this.snapshot(j)); }

  snapshot(j) {
    const { ...rest } = j;
    return rest;
  }

  find(id) { return this.jobs.find((j) => j.id === id); }

  isPending(it) {
    return this.jobs.some((j) => j.videoId === it.videoId && j.outDir === it.outDir &&
      j.mode === it.mode && j.format === it.format && !FINISHED.has(j.status));
  }

  add(items) {
    const added = [];
    for (const it of items) {
      if (it.videoId && this.isPending(it)) continue;
      const id = crypto.randomUUID();
      const job = {
        id,
        url: it.url,
        videoId: it.videoId || null,
        title: it.title || it.url,
        thumbnail: it.thumbnail || null,
        duration: it.duration || 0,
        mode: it.mode,                 // 'video' | 'audio'
        quality: it.quality || 'best', // altura máx o 'best'
        format: it.format,             // mp4/mkv | mp3/m4a/opus/flac/wav
        outDir: it.outDir,
        archive: it.archive || null,
        playlistId: it.playlistId || null,
        playlistTitle: it.playlistTitle || null,
        tmpDir: path.join(this.tmpRoot, id),
        status: 'queued',
        progress: 0,
        stage: null,
        speed: null,
        eta: null,
        size: null,
        filePath: null,
        error: null,
        note: null,
        createdAt: Date.now(),
        finishedAt: null,
      };
      this.jobs.push(job);
      added.push(job);
    }
    if (added.length) {
      this.persist();
      this.emit('list');
      this.pump();
    }
    return added.length;
  }

  persist() { this.store.save(); }

  update(job, patch, immediate = false) {
    Object.assign(job, patch);
    if (immediate) {
      clearTimeout(this._emitTimers.get(job.id));
      this._emitTimers.delete(job.id);
      this.emit('job', this.snapshot(job));
      this.persist();
      return;
    }
    if (this._emitTimers.has(job.id)) return;
    this._emitTimers.set(job.id, setTimeout(() => {
      this._emitTimers.delete(job.id);
      this.emit('job', this.snapshot(job));
    }, 200));
  }

  activeCount() { return this.jobs.filter((j) => ACTIVE.has(j.status)).length; }

  pump() {
    const max = Math.max(1, Math.min(8, Number(this.settings.data.maxConcurrent) || 2));
    while (this.activeCount() < max) {
      const next = this.jobs.find((j) => j.status === 'queued');
      if (!next) break;
      this.start(next);
    }
    this.emit('activity');
  }

  start(job) {
    fs.mkdirSync(job.outDir, { recursive: true });
    fs.mkdirSync(job.tmpDir, { recursive: true });
    const args = buildDownloadArgs(job, this.settings.data);
    this.update(job, { status: 'downloading', error: null, note: null, stage: 'Iniciando…', speed: null, eta: null }, true);

    const proc = spawn(bins.ytdlpPath(), args, { env: bins.childEnv(), windowsHide: true });
    this.procs.set(job.id, proc);
    let errBuf = '';
    let outBuf = '';
    let streams = 0;
    let lastVcodec = null;

    const onLine = (line) => {
      if (line.startsWith('__P__')) {
        const [status, dl, total, est, speed, eta, vcodec] = line.slice(5).split('|');
        if (vcodec !== lastVcodec) { streams += 1; lastVcodec = vcodec; }
        const t = num(total) || num(est);
        const d = num(dl);
        const isAudio = vcodec === 'none' || job.mode === 'audio';
        const pct = t && d !== null ? Math.min(100, (d / t) * 100) : job.progress;
        const label = isAudio ? 'audio' : 'video';
        if (status === 'finished') {
          this.update(job, {
            status: 'processing', progress: 100, speed: null, eta: null, size: t || job.size,
            stage: job.mode === 'audio' ? 'Convirtiendo audio…' : 'Procesando…',
          }, true);
        } else {
          this.update(job, {
            status: 'downloading',
            progress: pct,
            speed: num(speed),
            eta: num(eta),
            size: t || job.size,
            stage: job.mode === 'video' && streams > 1 ? `Descargando ${label} (${streams}/2)` : `Descargando ${label}`,
          });
        }
      } else if (line.startsWith('__F__')) {
        job.filePath = line.slice(5).trim();
      }
    };

    proc.stdout.on('data', (d) => {
      outBuf += d.toString('utf8');
      let i;
      while ((i = outBuf.search(/\r?\n/)) >= 0) {
        const line = outBuf.slice(0, i).trim();
        outBuf = outBuf.slice(outBuf[i] === '\r' ? i + 2 : i + 1);
        if (line) onLine(line);
      }
    });
    proc.stderr.on('data', (d) => { errBuf += d.toString('utf8'); });

    proc.on('error', (e) => {
      this.procs.delete(job.id);
      this.update(job, { status: 'error', error: String(e.message || e), speed: null, eta: null }, true);
      this.pump();
    });

    proc.on('close', (code) => {
      this.procs.delete(job.id);
      if (outBuf.trim()) onLine(outBuf.trim());
      const reason = proc.stopReason;
      if (reason === 'shutdown') return;
      if (reason === 'pause') {
        this.update(job, { status: 'paused', speed: null, eta: null, stage: null }, true);
      } else if (reason === 'cancel') {
        this.cleanupTmp(job);
        this.update(job, { status: 'canceled', speed: null, eta: null, stage: null, finishedAt: Date.now() }, true);
      } else if (code === 0) {
        this.cleanupTmp(job);
        let size = job.size;
        try { if (job.filePath) size = fs.statSync(job.filePath).size; } catch { /* nada */ }
        const note = job.filePath ? null : 'Ya estaba descargado';
        if (job.filePath) {
          this.store.data.files[job.filePath] = { videoId: job.videoId, archive: job.archive };
        }
        this.update(job, {
          status: 'done', progress: 100, speed: null, eta: null, stage: null,
          size, note, finishedAt: Date.now(),
        }, true);
        this.emit('done', job);
      } else {
        const lines = errBuf.split(/\r?\n/).filter((l) => l.startsWith('ERROR'));
        const msg = (lines.pop() || errBuf.trim().split(/\r?\n/).pop() || `Código ${code}`)
          .replace(/^ERROR:\s*/, '').replace(/^\[[^\]]+\]\s*[\w-]+:\s*/, '');
        this.update(job, { status: 'error', error: msg, speed: null, eta: null, stage: null }, true);
        this.emit('failed', job);
      }
      this.pump();
    });
  }

  stopProc(job, reason) {
    const proc = this.procs.get(job.id);
    if (!proc) return false;
    proc.stopReason = reason;
    bins.killTree(proc);
    return true;
  }

  cleanupTmp(job) {
    fs.rm(job.tmpDir, { recursive: true, force: true }, () => {});
  }

  pause(id) {
    const job = this.find(id);
    if (!job) return;
    if (ACTIVE.has(job.status)) {
      this.update(job, { stage: 'Pausando…' }, true);
      this.stopProc(job, 'pause');
    } else if (job.status === 'queued') {
      this.update(job, { status: 'paused' }, true);
    }
  }

  resume(id) {
    const job = this.find(id);
    if (!job || !['paused', 'error', 'canceled'].includes(job.status)) return;
    this.update(job, { status: 'queued', error: null, progress: job.status === 'canceled' ? 0 : job.progress }, true);
    this.pump();
  }

  cancel(id) {
    const job = this.find(id);
    if (!job || FINISHED.has(job.status)) return;
    if (!this.stopProc(job, 'cancel')) {
      this.cleanupTmp(job);
      this.update(job, { status: 'canceled', finishedAt: Date.now() }, true);
    }
  }

  remove(id) {
    const job = this.find(id);
    if (!job) return;
    if (!FINISHED.has(job.status) && job.status !== 'paused' && job.status !== 'queued') this.cancel(id);
    if (this.procs.has(id)) {
      this.procs.get(id).once('close', () => this.remove(id));
      return;
    }
    if (!FINISHED.has(job.status)) this.cleanupTmp(job);
    this.store.data.jobs = this.jobs.filter((j) => j.id !== id);
    this.persist();
    this.emit('list');
    this.pump();
  }

  pauseAll() {
    for (const j of this.jobs) if (j.status === 'queued' || ACTIVE.has(j.status)) this.pause(j.id);
  }

  resumeAll() {
    for (const j of this.jobs) if (j.status === 'paused') j.status = 'queued';
    this.persist();
    this.emit('list');
    this.pump();
  }

  clearFinished() {
    this.store.data.jobs = this.jobs.filter((j) => !FINISHED.has(j.status));
    this.persist();
    this.emit('list');
  }

  removeForPlaylist(playlistId) {
    for (const j of [...this.jobs]) if (j.playlistId === playlistId) this.remove(j.id);
  }

  overallProgress() {
    const act = this.jobs.filter((j) => ACTIVE.has(j.status));
    if (!act.length) return -1;
    return act.reduce((s, j) => s + (j.progress || 0), 0) / act.length / 100;
  }

  shutdown() {
    for (const [id] of this.procs) {
      const job = this.find(id);
      if (!job) continue;
      this.stopProc(job, 'shutdown');
      job.status = 'queued';
    }
    this.store.flush();
  }
}

module.exports = { DownloadManager };
