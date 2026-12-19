const { app } = require('electron');
const fs = require('fs');
const path = require('path');
const https = require('https');
const { spawn } = require('child_process');

const isWin = process.platform === 'win32';

const RELEASE_ASSET = isWin ? 'yt-dlp.exe' : process.platform === 'darwin' ? 'yt-dlp_macos' : 'yt-dlp_linux';
const YTDLP_URL = `https://github.com/yt-dlp/yt-dlp/releases/latest/download/${RELEASE_ASSET}`;

function binDir() {
  return path.join(app.getPath('userData'), 'bin');
}

function ytdlpPath() {
  return path.join(binDir(), isWin ? 'yt-dlp.exe' : 'yt-dlp');
}

function ffmpegPath() {
  // Dentro del instalador el binario queda fuera del archivo asar.
  return require('ffmpeg-static').replace('app.asar', 'app.asar.unpacked');
}

// Entorno común para lanzar yt-dlp. YouTube exige un motor JavaScript:
// usamos el propio ejecutable de Electron en modo Node.
function childEnv() {
  return {
    ...process.env,
    PYTHONIOENCODING: 'utf-8',
    PYTHONUTF8: '1',
    ELECTRON_RUN_AS_NODE: '1',
  };
}

function jsRuntimeArgs() {
  return ['--js-runtimes', `node:${process.execPath}`];
}

function download(url, dest, onProgress, redirects = 0) {
  return new Promise((resolve, reject) => {
    if (redirects > 8) return reject(new Error('Demasiadas redirecciones'));
    const req = https.get(url, { headers: { 'User-Agent': 'TubeVault' } }, (res) => {
      if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
        res.resume();
        return resolve(download(new URL(res.headers.location, url).toString(), dest, onProgress, redirects + 1));
      }
      if (res.statusCode !== 200) {
        res.resume();
        return reject(new Error(`Error HTTP ${res.statusCode} al descargar yt-dlp`));
      }
      const total = Number(res.headers['content-length']) || 0;
      let done = 0;
      const tmp = dest + '.download';
      const out = fs.createWriteStream(tmp);
      res.on('data', (chunk) => {
        done += chunk.length;
        if (total && onProgress) onProgress(done / total);
      });
      res.pipe(out);
      out.on('finish', () => out.close(() => {
        fs.renameSync(tmp, dest);
        if (!isWin) fs.chmodSync(dest, 0o755);
        resolve();
      }));
      out.on('error', reject);
    });
    req.on('error', reject);
  });
}

async function ensureYtdlp(onProgress) {
  const p = ytdlpPath();
  if (fs.existsSync(p)) return p;
  fs.mkdirSync(binDir(), { recursive: true });
  await download(YTDLP_URL, p, onProgress);
  return p;
}

function runCapture(args, { timeout = 120000 } = {}) {
  return new Promise((resolve) => {
    const proc = spawn(ytdlpPath(), args, { env: childEnv(), windowsHide: true });
    let out = '';
    let err = '';
    const t = setTimeout(() => proc.kill(), timeout);
    proc.stdout.on('data', (d) => { out += d.toString('utf8'); });
    proc.stderr.on('data', (d) => { err += d.toString('utf8'); });
    proc.on('close', (code) => { clearTimeout(t); resolve({ code, out, err }); });
    proc.on('error', (e) => { clearTimeout(t); resolve({ code: -1, out, err: String(e) }); });
  });
}

async function ytdlpVersion() {
  if (!fs.existsSync(ytdlpPath())) return null;
  const r = await runCapture(['--version'], { timeout: 20000 });
  return r.code === 0 ? r.out.trim() : null;
}

async function updateYtdlp() {
  const r = await runCapture(['-U'], { timeout: 180000 });
  return { ok: r.code === 0, output: (r.out + '\n' + r.err).trim(), version: await ytdlpVersion() };
}

// Termina un proceso y todos sus hijos (yt-dlp lanza ffmpeg).
function killTree(proc) {
  if (!proc || proc.exitCode !== null) return;
  if (isWin) {
    spawn('taskkill', ['/pid', String(proc.pid), '/T', '/F'], { windowsHide: true });
  } else {
    proc.kill('SIGTERM');
  }
}

module.exports = {
  ytdlpPath, ffmpegPath, childEnv, jsRuntimeArgs, ensureYtdlp,
  ytdlpVersion, updateYtdlp, runCapture, killTree,
};
