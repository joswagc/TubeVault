const bins = require('./binaries');

const UNAVAILABLE = /^\[(private|deleted|unavailable) video\]$/i;

function normalizeUrl(raw) {
  let url = String(raw || '').trim();
  if (!url) throw new Error('Pega un enlace de YouTube');
  if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
  const u = new URL(url);
  // Un canal sin pestaña devuelve sub-listas: usar directamente sus videos.
  if (/(^|\.)youtube\.com$/i.test(u.hostname) &&
      /^\/(@[^/]+|channel\/[^/]+|c\/[^/]+)\/?$/.test(u.pathname)) {
    u.pathname = u.pathname.replace(/\/?$/, '/videos');
  }
  return u.toString();
}

function playlistIdFromUrl(url) {
  try {
    return new URL(url).searchParams.get('list');
  } catch { return null; }
}

function commonArgs(settings) {
  const a = ['--no-colors', '--encoding', 'utf-8', ...bins.jsRuntimeArgs()];
  if (settings.cookiesBrowser && settings.cookiesBrowser !== 'none') {
    a.push('--cookies-from-browser', settings.cookiesBrowser);
  }
  return a;
}

function thumbFor(id) {
  return `https://i.ytimg.com/vi/${id}/mqdefault.jpg`;
}

function qualityLabel(h) {
  if (h >= 4320) return '8K';
  if (h >= 2160) return '4K';
  if (h >= 1440) return '2K';
  return `${h}p`;
}

function sizeOf(f) {
  return f.filesize || f.filesize_approx || 0;
}

function summarizeVideo(info) {
  const formats = info.formats || [];
  const audios = formats.filter((f) => f.vcodec === 'none' && f.acodec && f.acodec !== 'none');
  const bestAudio = audios.reduce((b, f) => ((f.abr || 0) > (b?.abr || 0) ? f : b), null);
  const audioSize = bestAudio ? sizeOf(bestAudio) : 0;

  const byHeight = new Map();
  for (const f of formats) {
    if (!f.height || !f.vcodec || f.vcodec === 'none') continue;
    if ((f.format_note || '').toLowerCase().includes('storyboard')) continue;
    const cur = byHeight.get(f.height);
    const better = !cur ||
      (!!sizeOf(f) > !!sizeOf(cur)) ||
      (!!sizeOf(f) === !!sizeOf(cur) && (f.tbr || 0) > (cur.tbr || 0));
    if (better) byHeight.set(f.height, f);
  }
  const qualities = [...byHeight.entries()]
    .sort((a, b) => b[0] - a[0])
    .map(([height, f]) => ({
      height,
      label: qualityLabel(height),
      fps: f.fps || null,
      hdr: /hdr/i.test(f.dynamic_range || ''),
      size: sizeOf(f) ? sizeOf(f) + (f.acodec === 'none' ? audioSize : 0) : 0,
    }));

  const pl = playlistIdFromUrl(info.webpage_url || info.original_url || '');
  return {
    type: 'video',
    id: info.id,
    url: info.webpage_url || `https://www.youtube.com/watch?v=${info.id}`,
    title: info.title,
    uploader: info.uploader || info.channel || '',
    duration: info.duration || 0,
    thumbnail: info.thumbnail || thumbFor(info.id),
    isLive: !!info.is_live,
    qualities,
    audioSize,
    playlistUrl: pl ? `https://www.youtube.com/playlist?list=${pl}` : null,
  };
}

function summarizePlaylist(info) {
  const entries = (info.entries || [])
    .filter((e) => e && e.id && (e._type === 'url' || e._type === undefined || e.ie_key === 'Youtube'))
    .map((e) => ({
      id: e.id,
      title: e.title || e.id,
      duration: e.duration || 0,
      url: e.url && /^https?:/.test(e.url) ? e.url : `https://www.youtube.com/watch?v=${e.id}`,
      thumbnail: thumbFor(e.id),
      unavailable: UNAVAILABLE.test(e.title || '') || e.availability === 'private',
    }));
  const thumbs = info.thumbnails || [];
  return {
    type: 'playlist',
    id: info.id,
    url: info.webpage_url || info.original_url,
    title: info.title || 'Playlist',
    uploader: info.uploader || info.channel || '',
    thumbnail: thumbs.length ? thumbs[thumbs.length - 1].url : entries[0]?.thumbnail || null,
    entries,
  };
}

// Analiza un enlace. Devuelve un resumen de video o playlist.
async function analyze(rawUrl, settings, { forcePlaylist = false } = {}) {
  let url = normalizeUrl(rawUrl);
  const u = new URL(url);
  const isWatch = u.searchParams.has('v') || /youtu\.be$/i.test(u.hostname) || u.pathname.startsWith('/shorts/');
  const args = [...commonArgs(settings), '-J', '--flat-playlist', '--no-warnings'];
  if (isWatch && !forcePlaylist) args.push('--no-playlist');
  args.push('--', url);
  const r = await bins.runCapture(args, { timeout: 180000 });
  if (r.code !== 0 || !r.out.trim()) {
    const msg = (r.err.match(/ERROR:\s*(.+)/) || [])[1] || 'No se pudo leer el enlace';
    throw new Error(msg.replace(/^\[[^\]]+\]\s*/, ''));
  }
  const info = JSON.parse(r.out);
  if (info._type === 'playlist') return summarizePlaylist(info);
  return summarizeVideo(info);
}

async function fetchPlaylistEntries(url, settings, registerProc) {
  return new Promise((resolve, reject) => {
    const { spawn } = require('child_process');
    const args = [...commonArgs(settings), '-J', '--flat-playlist', '--no-warnings', '--', url];
    const proc = spawn(bins.ytdlpPath(), args, { env: bins.childEnv(), windowsHide: true });
    registerProc?.(proc);
    let out = '';
    let err = '';
    proc.stdout.on('data', (d) => { out += d.toString('utf8'); });
    proc.stderr.on('data', (d) => { err += d.toString('utf8'); });
    proc.on('error', reject);
    proc.on('close', (code) => {
      registerProc?.(null);
      if (proc.killedByUser) return reject(Object.assign(new Error('Cancelado'), { aborted: true }));
      if (code !== 0) {
        const msg = (err.match(/ERROR:\s*(.+)/) || [])[1] || `yt-dlp terminó con código ${code}`;
        return reject(new Error(msg));
      }
      try { resolve(summarizePlaylist(JSON.parse(out))); } catch (e) { reject(e); }
    });
  });
}

// Argumentos de descarga de un trabajo.
function buildDownloadArgs(job, settings) {
  const a = [
    ...commonArgs(settings),
    '--newline', '--progress', '--quiet', '--no-warnings', '--no-playlist', '--continue',
    '--progress-template',
    'download:__P__%(progress.status)s|%(progress.downloaded_bytes)s|%(progress.total_bytes)s|%(progress.total_bytes_estimate)s|%(progress.speed)s|%(progress.eta)s|%(info.vcodec)s',
    '--print', 'after_move:__F__%(filepath)s',
    '--ffmpeg-location', bins.ffmpegPath(),
    '-P', job.outDir,
    '-P', `temp:${job.tmpDir}`,
    '-o', '%(title).180B.%(ext)s',
  ];
  if (job.archive) a.push('--download-archive', job.archive);
  if (settings.embedMetadata) a.push('--embed-metadata', '--embed-chapters');
  if (settings.embedThumbnail && !(job.mode === 'audio' && job.format === 'wav')) a.push('--embed-thumbnail');
  if (settings.rateLimit) a.push('-r', settings.rateLimit);

  if (job.mode === 'audio') {
    a.push('-f', 'ba/b', '-x', '--audio-format', job.format || 'mp3', '--audio-quality', '0');
  } else {
    const sort = [];
    sort.push(job.quality && job.quality !== 'best' ? `res:${job.quality}` : 'res');
    if (settings.preferH264) sort.push('vcodec:h264', 'acodec:aac');
    a.push('-f', 'bv*+ba/b');
    if (sort.length) a.push('-S', sort.join(','));
    a.push('--merge-output-format', job.format || 'mp4');
    if (settings.subtitles && settings.subtitles !== 'off') {
      a.push('--write-subs', '--embed-subs', '--sub-langs', settings.subtitles);
    }
  }
  a.push('--', job.url);
  return a;
}

module.exports = { analyze, fetchPlaylistEntries, buildDownloadArgs, normalizeUrl, qualityLabel };
