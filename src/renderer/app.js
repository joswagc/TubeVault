'use strict';
/* global api */ // expuesto por preload.js

/* ================= Utilidades ================= */

const ICONS = {
  download: '<path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5z"/><path d="m3 13 9 5 9-5"/>',
  playlist: '<path d="M3 6h13M3 12h13M3 18h8"/><path d="m16 15 5 3-5 3z"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  sliders: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>',
  pause: '<rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/>',
  play: '<path d="M7 4.5v15l12.5-7.5z"/>',
  stop: '<rect x="6" y="6" width="12" height="12" rx="2"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v5M14 11v5"/>',
  refresh: '<path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/>',
  retry: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>',
  clipboard: '<rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/>',
  music: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
  film: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="M7 4v16M17 4v16M2 9h5M2 15h5M17 9h5M17 15h5"/>',
  check: '<path d="m5 12 5 5L20 7"/>',
  alert: '<circle cx="12" cy="12" r="9"/><path d="M12 8v4M12 16h.01"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 16v-4M12 8h.01"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>',
  external: '<path d="M14 4h6v6M20 4l-9 9"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
  playCircle: '<circle cx="12" cy="12" r="9"/><path d="m10 8.5 5.5 3.5-5.5 3.5z"/>',
  broom: '<path d="M14 4 9.5 8.5M4 20l5.5-5.5"/><path d="m8 10 6 6-2.5 2.5c-2 2-6 2.5-8 1.5-1-2-.5-6 1.5-8z"/>',
  sync: '<path d="M4 12a8 8 0 0 1 14-5.3L20 9M20 4v5h-5"/><path d="M20 12a8 8 0 0 1-14 5.3L4 15M4 20v-5h5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  zap: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
};

const icon = (name) => `<svg class="i" viewBox="0 0 24 24">${ICONS[name] || ''}</svg>`;
const ic = (name) => {
  const t = document.createElement('template');
  t.innerHTML = icon(name);
  return t.content.firstChild;
};
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];

function hydrateIcons(root = document) {
  $$('i[data-icon]', root).forEach((el) => el.replaceWith(ic(el.dataset.icon)));
}

const PROPS = new Set(['value', 'checked', 'disabled', 'selected', 'hidden']);
function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'html') el.innerHTML = v;
    else if (PROPS.has(k)) el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(Infinity)) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c.nodeType ? c : document.createTextNode(String(c)));
  }
  return el;
}

function fmtBytes(n) {
  if (!n || n < 0) return '';
  const u = ['B', 'KB', 'MB', 'GB', 'TB'];
  let i = 0;
  while (n >= 1024 && i < u.length - 1) { n /= 1024; i += 1; }
  return `${n.toFixed(n >= 100 || i === 0 ? 0 : 1)} ${u[i]}`;
}
function fmtDur(s) {
  s = Math.round(s || 0);
  if (!s) return '';
  const hh = Math.floor(s / 3600);
  const mm = Math.floor((s % 3600) / 60);
  const ss = s % 60;
  return hh ? `${hh}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}` : `${mm}:${String(ss).padStart(2, '0')}`;
}
function fmtEta(s) {
  if (s === null || s === undefined) return '';
  if (s < 60) return `${Math.round(s)} s`;
  if (s < 3600) return `${Math.round(s / 60)} min`;
  return `${(s / 3600).toFixed(1)} h`;
}
function timeAgo(ts) {
  if (!ts) return 'nunca';
  const d = (Date.now() - ts) / 1000;
  if (d < 60) return 'hace un momento';
  if (d < 3600) return `hace ${Math.round(d / 60)} min`;
  if (d < 86400) return `hace ${Math.round(d / 3600)} h`;
  return `hace ${Math.round(d / 86400)} d`;
}
function fmtDate(ts) {
  return new Date(ts).toLocaleDateString('es', { day: '2-digit', month: 'short', year: 'numeric' });
}
function fmtTime(ts) {
  return new Date(ts).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' });
}
const plural = (n, a, b) => `${n} ${n === 1 ? a : b}`;
const isYouTube = (t) => /^(https?:\/\/)?((www|m|music)\.)?(youtube\.com|youtu\.be)\/\S+$/i.test((t || '').trim());

function joinPath(...parts) {
  const sep = (S.settings?.downloadDir || '').includes('\\') ? '\\' : '/';
  return parts.join(sep);
}
function safeName(name) {
  return (String(name || 'Playlist').replace(/[<>:"/\\|?*\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().replace(/[. ]+$/, '') || 'Playlist').slice(0, 120);
}

function toast(msg, type = 'ok') {
  const name = type === 'err' ? 'alert' : type === 'info' ? 'info' : 'check';
  const el = h('div', { class: `toast ${type}` }, ic(name), h('span', null, msg));
  $('#toasts').append(el);
  setTimeout(() => { el.style.transition = 'opacity .3s'; el.style.opacity = '0'; }, 3800);
  setTimeout(() => el.remove(), 4200);
}

function confirmBox({ title, text, ok = 'Aceptar', danger = false, checkbox = null }) {
  return new Promise((resolve) => {
    const wrap = $('#modal');
    const cb = checkbox ? h('input', { type: 'checkbox', checked: !!checkbox.checked }) : null;
    const close = (accepted) => {
      wrap.hidden = true;
      wrap.innerHTML = '';
      document.removeEventListener('keydown', onKey);
      resolve({ ok: accepted, checked: cb ? cb.checked : false });
    };
    const onKey = (e) => { if (e.key === 'Escape') close(false); if (e.key === 'Enter') close(true); };
    wrap.innerHTML = '';
    wrap.append(h('div', { class: 'modal' },
      h('h3', null, title),
      text && h('p', null, text),
      cb && h('label', { class: 'check' }, cb, h('span', null, checkbox.label)),
      h('div', { class: 'btns' },
        h('button', { class: 'btn ghost', onclick: () => close(false) }, 'Cancelar'),
        h('button', { class: `btn ${danger ? 'danger' : 'primary'}`, onclick: () => close(true) }, ok))));
    wrap.onclick = (e) => { if (e.target === wrap) close(false); };
    wrap.hidden = false;
    document.addEventListener('keydown', onKey);
  });
}

async function attempt(fn, okMsg) {
  try {
    const r = await fn();
    if (okMsg) toast(typeof okMsg === 'function' ? okMsg(r) : okMsg);
    return r;
  } catch (e) {
    toast(e.message, 'err');
    return undefined;
  }
}

/* ================= Estado ================= */

const S = {
  settings: null,
  jobs: new Map(),
  playlists: [],
  sync: null,
  analysis: null,
  analyzing: false,
  opts: { mode: 'video', quality: '1080', format: 'mp4', autoSync: true },
  jobFilter: 'active',
  lib: { groups: [], search: '', group: 'all', sel: new Set() },
  view: 'home',
  lastClip: '',
};

const ACTIVE = new Set(['queued', 'downloading', 'processing', 'paused']);
const STATUS = {
  queued: 'En cola', downloading: 'Descargando', processing: 'Procesando', paused: 'En pausa',
  done: 'Completado', error: 'Error', canceled: 'Cancelado',
};
const VIDEO_FORMATS = [
  { v: 'mp4', label: 'MP4', note: 'Compatible' },
  { v: 'mkv', label: 'MKV', note: 'Sin recodificar' },
];
const AUDIO_FORMATS = [
  { v: 'mp3', label: 'MP3', note: 'Universal' },
  { v: 'm4a', label: 'M4A', note: 'AAC' },
  { v: 'opus', label: 'OPUS', note: 'Original' },
  { v: 'flac', label: 'FLAC', note: 'Sin pérdida' },
  { v: 'wav', label: 'WAV', note: 'Sin comprimir' },
];
const GENERIC_QUALITIES = [
  { v: 'best', label: 'Máxima' }, { v: '2160', label: '4K' }, { v: '1440', label: '2K' },
  { v: '1080', label: '1080p' }, { v: '720', label: '720p' }, { v: '480', label: '480p' }, { v: '360', label: '360p' },
];
const qualityText = (q) => (q === 'best' ? 'Máxima' : GENERIC_QUALITIES.find((x) => x.v === String(q))?.label || `${q}p`);

/* ================= Navegación ================= */

function setView(name) {
  S.view = name;
  $$('.nav-item').forEach((b) => b.classList.toggle('active', b.dataset.view === name));
  $$('.view').forEach((v) => v.classList.toggle('active', v.id === `view-${name}`));
  if (name === 'library') loadLibrary();
  if (name === 'settings') renderSettings();
  if (name === 'queue') renderJobs();
  if (name === 'playlists') { renderSync(); renderPlaylists(); }
  if (name === 'home') setTimeout(() => $('#urlInput').focus(), 50);
}

/* ================= Inicio / análisis ================= */

function defaultsFor(info) {
  const s = S.settings;
  const mode = s.defaultMode === 'audio' ? 'audio' : 'video';
  let quality = s.defaultQuality || '1080';
  if (info.type === 'video' && info.qualities.length) {
    const target = quality === 'best' ? Infinity : Number(quality);
    const pick = info.qualities.find((q) => q.height <= target) || info.qualities[info.qualities.length - 1];
    quality = String(pick.height);
  }
  return {
    mode,
    quality,
    format: mode === 'audio' ? s.audioFormat : s.videoFormat,
    autoSync: true,
  };
}

async function analyze(url, opts) {
  url = (url || '').trim();
  if (!url) { $('#urlInput').focus(); return; }
  $('#urlInput').value = url;
  $('#clipSuggest').hidden = true;
  S.analyzing = true;
  S.analysis = null;
  $('#analyzeBtn').disabled = true;
  $('#analyzeBtn').textContent = 'Analizando…';
  renderResult();
  try {
    const info = await api.analyze(url, opts);
    S.analysis = info;
    S.opts = defaultsFor(info);
  } catch (e) {
    S.analysis = { type: 'error', message: e.message };
  } finally {
    S.analyzing = false;
    $('#analyzeBtn').disabled = false;
    $('#analyzeBtn').textContent = 'Analizar';
    renderResult();
  }
}

function segmented(options, value, onChange) {
  return h('div', { class: 'segmented' }, options.map((o) =>
    h('button', { class: o.v === value ? 'active' : '', onclick: () => onChange(o.v) }, o.icon && ic(o.icon), o.label)));
}

function chips(options, value, onChange) {
  return h('div', { class: 'chips' }, options.map((o) =>
    h('button', { class: `chip${String(o.v) === String(value) ? ' active' : ''}`, onclick: () => onChange(o.v) },
      o.tag && h('span', { class: 'tag' }, o.tag),
      h('b', null, o.label),
      o.note && h('small', null, o.note))));
}

function setOpt(k, v) {
  S.opts[k] = v;
  if (k === 'mode') S.opts.format = v === 'audio' ? S.settings.audioFormat : S.settings.videoFormat;
  renderResult();
}

function optionRows(info) {
  const o = S.opts;
  const rows = [
    h('div', { class: 'opt-row' }, h('label', null, 'Tipo'),
      h('div', null, segmented([{ v: 'video', label: 'Video', icon: 'film' }, { v: 'audio', label: 'Solo audio', icon: 'music' }], o.mode, (v) => setOpt('mode', v)))),
  ];
  if (o.mode === 'video') {
    let qs;
    if (info.type === 'video') {
      qs = info.qualities.map((q) => ({
        v: String(q.height),
        label: q.label,
        note: [q.fps > 30 ? `${q.fps}fps` : null, q.size ? `~${fmtBytes(q.size)}` : null].filter(Boolean).join(' · ') || ' ',
        tag: q.hdr ? 'HDR' : null,
      }));
    } else {
      qs = GENERIC_QUALITIES.map((q) => ({ ...q, note: q.v === 'best' ? 'La mejor' : 'o menor' }));
    }
    rows.push(h('div', { class: 'opt-row' }, h('label', null, 'Resolución'), chips(qs, o.quality, (v) => setOpt('quality', v))));
    rows.push(h('div', { class: 'opt-row' }, h('label', null, 'Formato'), chips(VIDEO_FORMATS, o.format, (v) => setOpt('format', v))));
  } else {
    const note = info.type === 'video' && info.audioSize ? ` (~${fmtBytes(info.audioSize)})` : '';
    rows.push(h('div', { class: 'opt-row' }, h('label', null, `Formato${note}`), chips(AUDIO_FORMATS, o.format, (v) => setOpt('format', v))));
  }
  return rows;
}

function renderFeatures() {
  const f = (i, t, d) => h('div', { class: 'card feature' }, ic(i), h('h3', null, t), h('p', null, d));
  return h('div', { class: 'features' },
    f('film', 'Hasta 8K', 'Elige la resolución exacta o descarga solo el audio en MP3, FLAC y más.'),
    f('sync', 'Playlists siempre al día', 'Sigue una playlist y TubeVault descargará los videos nuevos automáticamente.'),
    f('folder', 'Todo ordenado', 'Cada playlist en su carpeta; los videos sueltos juntos en otra.'));
}

function renderResult() {
  const box = $('#analyzeResult');
  box.innerHTML = '';
  if (S.analyzing) {
    box.append(h('div', { class: 'card loading' },
      h('div', { class: 'sk', style: 'aspect-ratio:16/9' }),
      h('div', { style: 'display:grid;gap:12px;align-content:start' },
        h('div', { class: 'sk', style: 'height:22px;width:80%' }),
        h('div', { class: 'sk', style: 'height:14px;width:40%' }),
        h('div', { class: 'sk', style: 'height:40px;width:100%;margin-top:18px' }),
        h('div', { class: 'sk', style: 'height:40px;width:70%' }))));
    return;
  }
  const info = S.analysis;
  if (!info) { box.append(renderFeatures()); return; }
  if (info.type === 'error') {
    box.append(h('div', { class: 'card result' },
      h('div', { class: 'empty', style: 'padding:30px' }, ic('alert'),
        h('h3', null, 'No se pudo analizar el enlace'),
        h('p', null, info.message))));
    return;
  }

  const isPl = info.type === 'playlist';
  const tracked = isPl ? S.playlists.find((p) => p.id === info.id) : null;
  const avail = isPl ? info.entries.filter((e) => !e.unavailable) : [];

  const thumb = h('div', { class: 'thumb' },
    info.thumbnail && h('img', { src: info.thumbnail, alt: '' }),
    !isPl && info.duration ? h('span', { class: 'dur' }, fmtDur(info.duration)) : null,
    isPl && h('div', { class: 'count' }, ic('playlist'), plural(info.entries.length, 'video', 'videos')));

  const sub = isPl
    ? [info.uploader, plural(avail.length, 'video disponible', 'videos disponibles'),
      info.entries.length - avail.length ? `${info.entries.length - avail.length} privados o eliminados` : null]
    : [info.uploader, fmtDur(info.duration), info.isLive ? 'EN VIVO' : null];

  const meta = h('div', { class: 'meta' },
    h('h3', null, info.title),
    h('div', { class: 'sub' }, sub.filter(Boolean).map((t) => h('span', null, t))),
    !isPl && info.playlistUrl && h('div', { class: 'notice' }, ic('playlist'),
      h('span', null, 'Este video forma parte de una playlist.'),
      h('button', { class: 'btn ghost sm', onclick: () => analyze(info.playlistUrl, { forcePlaylist: true }) }, 'Ver playlist')),
    tracked && h('div', { class: 'notice' }, ic('sync'), h('span', { id: 'trackedNote' }, trackedText(tracked))));

  const card = h('div', { class: 'card result' }, h('div', { class: 'result-top' }, thumb, meta), ...optionRows(info));

  if (isPl) {
    const sw = h('input', { type: 'checkbox', checked: S.opts.autoSync, onchange: (e) => { S.opts.autoSync = e.target.checked; } });
    card.append(h('div', { class: 'opt-row' }, h('label', null, 'Sincronizar'),
      h('label', { class: 'check' }, h('span', { class: 'switch' }, sw, h('span')),
        h('span', null, 'Buscar y descargar los videos nuevos que se añadan a la playlist'))));
    const shown = info.entries.slice(0, 400);
    card.append(h('div', { class: 'entries' },
      shown.map((e, i) => h('div', { class: `entry${e.unavailable ? ' off' : ''}` },
        h('span', { class: 'n' }, i + 1),
        h('img', { src: e.thumbnail, loading: 'lazy', alt: '' }),
        h('span', { class: 't', title: e.title }, e.title),
        h('span', { class: 'faint' }, fmtDur(e.duration)))),
      info.entries.length > shown.length && h('div', { class: 'entry' }, h('span'), h('span'), h('span', { class: 'muted' }, `y ${info.entries.length - shown.length} más…`), h('span'))));
  }

  const dest = isPl
    ? (tracked ? tracked.folder : joinPath(S.settings.downloadDir, 'Playlists', safeName(info.title)))
    : joinPath(S.settings.downloadDir, 'Videos');
  const btn = h('button', { class: 'btn primary lg', onclick: () => startDownload(btn) }, ic('download'),
    isPl ? `Descargar playlist (${avail.length})` : 'Descargar');
  if (!isPl && info.isLive) btn.disabled = true;
  card.append(h('div', { class: 'result-foot' },
    h('div', { class: 'dest' }, ic('folder'), h('span', null, 'Se guardará en'), h('code', { title: dest }, dest)),
    btn));
  box.append(card);
}

function trackedText(p) {
  return `Ya sigues esta playlist · ${p.downloaded} de ${p.total} descargados${p.pending ? ` · ${p.pending} en cola` : ''}. Solo se bajarán los que falten.`;
}

async function startDownload(btn) {
  const info = S.analysis;
  const { mode, quality, format, autoSync } = S.opts;
  btn.disabled = true;
  if (info.type === 'playlist') {
    const r = await attempt(() => api.downloadPlaylist({ info, mode, quality, format, autoSync }));
    if (r) {
      toast(r.queued ? `${plural(r.queued, 'video añadido', 'videos añadidos')} a la cola` : 'La playlist ya está al día', r.queued ? 'ok' : 'info');
      S.playlists = await api.playlists.list();
      renderResult();
    }
  } else {
    const r = await attempt(() => api.downloadVideo({ info, mode, quality, format }));
    if (r) toast('Añadido a la cola de descargas');
  }
  btn.disabled = false;
}

async function checkClipboard() {
  if (!S.settings?.clipboardWatch || S.view !== 'home' || S.analyzing) return;
  let text = '';
  try { text = (await api.readClipboard() || '').trim(); } catch { return; }
  if (!isYouTube(text) || text === S.lastClip || text === $('#urlInput').value.trim()) return;
  S.lastClip = text;
  const box = $('#clipSuggest');
  box.innerHTML = '';
  box.append(ic('clipboard'), h('span', null, 'Enlace copiado:'), h('code', null, text),
    h('button', { class: 'btn primary sm', onclick: () => analyze(text) }, 'Analizar'),
    h('button', { class: 'icon-btn', title: 'Descartar', onclick: () => { box.hidden = true; } }, ic('x')));
  box.hidden = false;
}

/* ================= Cola de descargas ================= */

function jobMatches(j, f) {
  if (f === 'active') return ACTIVE.has(j.status);
  if (f === 'done') return j.status === 'done';
  if (f === 'failed') return j.status === 'error' || j.status === 'canceled';
  return true;
}

function sortedJobs() {
  const order = { downloading: 0, processing: 0, queued: 1, paused: 2, error: 3, canceled: 4, done: 5 };
  return [...S.jobs.values()].sort((a, b) => {
    if (S.jobFilter === 'done' || (a.status === 'done' && b.status === 'done')) return (b.finishedAt || 0) - (a.finishedAt || 0);
    return (order[a.status] - order[b.status]) || (a.createdAt - b.createdAt);
  });
}

function jobButtons(j) {
  const b = (iconName, title, action, cls = '') => h('button', { class: `icon-btn ${cls}`, title, onclick: () => jobAction(j.id, action) }, ic(iconName));
  switch (j.status) {
    case 'downloading':
    case 'processing':
    case 'queued':
      return [b('pause', 'Pausar', 'pause'), b('x', 'Cancelar', 'cancel', 'danger')];
    case 'paused':
      return [b('play', 'Reanudar', 'resume'), b('x', 'Cancelar', 'cancel', 'danger')];
    case 'error':
    case 'canceled':
      return [b('retry', 'Reintentar', 'retry'), b('trash', 'Quitar de la lista', 'remove', 'danger')];
    case 'done':
      return [
        j.filePath && b('playCircle', 'Abrir', 'open'),
        j.filePath && b('folder', 'Mostrar en carpeta', 'reveal'),
        b('x', 'Quitar de la lista', 'remove'),
      ];
    default:
      return [];
  }
}

function fillJob(row, j) {
  const bar = $('.bar', row);
  const pct = Math.max(0, Math.min(100, j.progress || 0));
  bar.className = `bar${j.status === 'processing' || (j.status === 'downloading' && !pct) ? ' indet' : ''}${j.status === 'paused' ? ' paused' : ''}${j.status === 'done' ? ' done' : ''}`;
  $('span', bar).style.width = `${j.status === 'done' ? 100 : pct}%`;
  bar.hidden = ['error', 'canceled'].includes(j.status) || (j.status === 'queued' && !pct);

  const parts = [h('span', { class: `status s-${j.status}` }, STATUS[j.status] || j.status)];
  if (j.status === 'downloading' && pct) parts.push(h('span', null, `${pct.toFixed(1)}%`));
  if (j.stage && ['downloading', 'processing'].includes(j.status)) parts.push(h('span', null, j.stage));
  if (j.size) parts.push(h('span', null, fmtBytes(j.size)));
  if (j.speed) parts.push(h('span', null, `${fmtBytes(j.speed)}/s`));
  if (j.eta) parts.push(h('span', null, `quedan ${fmtEta(j.eta)}`));
  if (j.note) parts.push(h('span', null, j.note));
  parts.push(h('span', { class: 'pill' }, j.mode === 'audio' ? `Audio · ${(j.format || '').toUpperCase()}` : `${qualityText(j.quality)} · ${(j.format || '').toUpperCase()}`));
  parts.push(h('span', null, j.playlistTitle ? `▸ ${j.playlistTitle}` : 'Video suelto'));
  const line = $('.line', row);
  line.innerHTML = '';
  line.append(...parts);

  const err = $('.err', row);
  err.hidden = !j.error;
  err.textContent = j.error || '';
  err.title = j.error || '';

  const btns = $('.btns', row);
  btns.innerHTML = '';
  btns.append(...jobButtons(j).filter(Boolean));
}

function jobRow(j) {
  const row = h('div', { class: 'job', 'data-id': j.id },
    h('div', { class: 'thumb' }, j.thumbnail && h('img', { src: j.thumbnail, alt: '', loading: 'lazy' }),
      j.duration ? h('span', { class: 'dur' }, fmtDur(j.duration)) : null),
    h('div', { class: 'info' },
      h('div', { class: 'title', title: j.title }, j.title),
      h('div', { class: 'bar' }, h('span')),
      h('div', { class: 'line' }),
      h('div', { class: 'err' })),
    h('div', { class: 'btns' }));
  fillJob(row, j);
  return row;
}

function renderJobs() {
  const list = $('#jobList');
  const jobs = sortedJobs().filter((j) => jobMatches(j, S.jobFilter));
  list.innerHTML = '';
  if (!jobs.length) {
    const msgs = {
      active: ['No hay descargas en curso', 'Pega un enlace en «Descargar» para empezar.'],
      done: ['Aún no hay descargas completadas', ''],
      failed: ['Sin errores', 'Todo ha ido bien.'],
      all: ['La lista está vacía', ''],
    };
    const [t, d] = msgs[S.jobFilter];
    list.append(h('div', { class: 'empty' }, ic('layers'), h('h3', null, t), h('p', null, d)));
  } else {
    // Limita el DOM con listas enormes.
    jobs.slice(0, 300).forEach((j) => list.append(jobRow(j)));
    if (jobs.length > 300) list.append(h('p', { class: 'muted', style: 'text-align:center;padding:10px' }, `y ${jobs.length - 300} más…`));
  }
  updateQueueMeta();
}

function updateQueueMeta() {
  const all = [...S.jobs.values()];
  const counts = {
    active: all.filter((j) => ACTIVE.has(j.status)).length,
    done: all.filter((j) => j.status === 'done').length,
    failed: all.filter((j) => j.status === 'error' || j.status === 'canceled').length,
    all: all.length,
  };
  $$('#jobTabs button').forEach((b) => {
    const label = { active: 'En curso', done: 'Completadas', failed: 'Con errores', all: 'Todas' }[b.dataset.filter];
    b.innerHTML = '';
    b.append(label, h('em', null, counts[b.dataset.filter]));
  });
  const running = all.filter((j) => j.status === 'downloading' || j.status === 'processing');
  const waiting = all.filter((j) => j.status === 'queued').length;
  const speed = running.reduce((s, j) => s + (j.speed || 0), 0);
  $('#queueSummary').textContent = running.length || waiting
    ? `${plural(running.length, 'activa', 'activas')} · ${waiting} en cola${speed ? ` · ${fmtBytes(speed)}/s` : ''}`
    : 'Nada descargándose ahora mismo';
  const badge = $('#badgeQueue');
  const n = running.length + waiting;
  badge.hidden = !n;
  badge.textContent = n;
  $('#totalSpeed').textContent = speed ? `↓ ${fmtBytes(speed)}/s` : '';
}

function onJobUpdate(j) {
  const prev = S.jobs.get(j.id);
  S.jobs.set(j.id, j);
  if (S.view === 'queue') {
    const row = $(`.job[data-id="${j.id}"]`);
    const matches = jobMatches(j, S.jobFilter);
    if (row && matches) fillJob(row, j);
    else if (row || matches) renderJobs();
  }
  if (!prev || prev.status !== j.status || j.speed !== prev.speed) updateQueueMeta();
}

async function jobAction(id, action) {
  const j = S.jobs.get(id);
  if (action === 'open') return attempt(() => api.shell.open(j.filePath));
  if (action === 'reveal') return attempt(() => api.shell.reveal(j.filePath));
  return attempt(() => api.jobs.action(action, id));
}

/* ================= Playlists ================= */

const INTERVALS = [
  { v: 0, label: 'Nunca' }, { v: 15, label: 'Cada 15 min' }, { v: 30, label: 'Cada 30 min' },
  { v: 60, label: 'Cada hora' }, { v: 180, label: 'Cada 3 horas' }, { v: 360, label: 'Cada 6 horas' },
  { v: 720, label: 'Cada 12 horas' }, { v: 1440, label: 'Una vez al día' },
];

function renderSync() {
  const s = S.sync;
  const panel = $('#syncPanel');
  if (!s) return;
  panel.className = 'card sync-panel';
  panel.innerHTML = '';
  let orbCls = '';
  let title;
  let detail;
  if (s.state === 'running' || s.state === 'stopped') {
    orbCls = 'run';
    title = s.state === 'stopped' ? 'Deteniendo…' : `Revisando «${s.currentTitle || '…'}»`;
    detail = `Playlist ${s.index} de ${s.total}${s.found ? ` · ${plural(s.found, 'video nuevo', 'videos nuevos')}` : ''}`;
  } else if (s.state === 'paused') {
    orbCls = 'pause';
    title = 'Revisión en pausa';
    detail = `Playlist ${s.index} de ${s.total}. Pulsa reanudar para continuar.`;
  } else if (s.schedulerPaused) {
    orbCls = 'pause';
    title = 'Actualización automática en pausa';
    detail = 'Las playlists no se revisarán hasta que la reactives.';
  } else if (!s.intervalMin) {
    title = 'Actualización automática desactivada';
    detail = 'Puedes revisar manualmente cuando quieras.';
  } else {
    title = `Actualización automática: ${INTERVALS.find((i) => i.v === s.intervalMin)?.label.toLowerCase() || `cada ${s.intervalMin} min`}`;
    detail = s.nextRun ? `Próxima revisión a las ${fmtTime(s.nextRun)}` : '';
  }
  panel.append(h('div', { class: 'sync-status' },
    h('div', { class: `orb ${orbCls}` }, ic(s.state === 'paused' || (s.state === 'idle' && s.schedulerPaused) ? 'pause' : 'sync')),
    h('div', null, h('b', null, title), h('small', null, detail))));

  const ctrl = h('div', { class: 'sync-ctrl' });
  if (s.state === 'running') {
    ctrl.append(
      h('button', { class: 'btn ghost sm', onclick: () => attempt(api.sync.pause) }, ic('pause'), 'Pausar'),
      h('button', { class: 'btn ghost sm', onclick: () => attempt(api.sync.stop) }, ic('stop'), 'Detener'),
      h('span', { class: 'sep' }));
  } else if (s.state === 'paused') {
    ctrl.append(
      h('button', { class: 'btn primary sm', onclick: () => attempt(api.sync.resume) }, ic('play'), 'Reanudar'),
      h('button', { class: 'btn ghost sm', onclick: () => attempt(api.sync.stop) }, ic('stop'), 'Detener'),
      h('span', { class: 'sep' }));
  }
  const sw = h('input', {
    type: 'checkbox',
    checked: !s.schedulerPaused,
    onchange: async (e) => { await attempt(() => api.sync.setSchedulerPaused(!e.target.checked)); },
  });
  ctrl.append(
    h('label', { class: 'check', title: 'Pausar o reanudar la actualización automática' }, h('span', { class: 'switch' }, sw, h('span')), h('span', null, 'Automática')),
    h('select', {
      onchange: async (e) => { S.settings = await api.settings.set({ autoSyncMinutes: Number(e.target.value) }); },
    }, INTERVALS.map((i) => h('option', { value: String(i.v), selected: i.v === s.intervalMin }, i.label))));
  panel.append(ctrl);

  $('#badgeSync').hidden = s.state !== 'running';
  $('#checkAllBtn').disabled = s.state === 'running' && !s.total;
}

function renderPlaylists() {
  const list = $('#plList');
  list.innerHTML = '';
  if (!S.playlists.length) {
    list.style.display = 'block';
    list.append(h('div', { class: 'empty' }, ic('playlist'),
      h('h3', null, 'Aún no sigues ninguna playlist'),
      h('p', null, 'Analiza el enlace de una playlist y descárgala: aparecerá aquí y se mantendrá al día.')));
    return;
  }
  list.style.display = '';
  const checking = S.sync && S.sync.state === 'running' ? S.sync.currentTitle : null;
  for (const p of S.playlists) {
    const sw = h('input', { type: 'checkbox', checked: p.autoSync, onchange: (e) => attempt(() => api.playlists.update(p.id, { autoSync: e.target.checked })) });
    const isChecking = checking && checking === p.title;
    const refresh = h('button', { class: 'icon-btn', title: 'Buscar videos nuevos', onclick: () => attempt(() => api.playlists.check([p.id])) }, ic('refresh'));
    if (isChecking) refresh.firstChild.style.animation = 'spin 1s linear infinite';
    list.append(h('div', { class: 'card pl' },
      h('div', { class: 'thumb' }, p.thumbnail && h('img', { src: p.thumbnail, alt: '', loading: 'lazy' }),
        p.pending ? h('span', { class: 'new' }, `${p.pending} descargando`) : null),
      h('div', { class: 'pl-body' },
        h('div', null, h('h3', { title: p.title }, p.title), p.uploader && h('small', { class: 'muted' }, p.uploader)),
        h('div', { class: 'pl-stats' },
          h('span', null, h('b', null, p.downloaded), ` / ${p.total} descargados`),
          h('span', null, p.mode === 'audio' ? `Audio · ${p.format.toUpperCase()}` : `${qualityText(p.quality)} · ${p.format.toUpperCase()}`),
          h('span', null, `Revisada ${timeAgo(p.lastChecked)}`)),
        p.lastError && h('div', { class: 'warn', title: p.lastError }, `⚠ ${p.lastError}`),
        !p.exists && h('div', { class: 'warn' }, '⚠ La carpeta no existe; se volverá a crear al descargar.')),
      h('div', { class: 'pl-foot' },
        h('label', { class: 'check', title: 'Incluir en la actualización automática' }, h('span', { class: 'switch' }, sw, h('span')), h('span', null, 'Auto')),
        h('div', { style: 'display:flex' },
          refresh,
          h('button', { class: 'icon-btn', title: 'Abrir carpeta', onclick: () => attempt(() => api.shell.openFolder(p.folder)) }, ic('folder')),
          h('button', { class: 'icon-btn', title: 'Abrir en YouTube', onclick: () => api.shell.external(p.url) }, ic('external')),
          h('button', { class: 'icon-btn danger', title: 'Dejar de seguir', onclick: () => removePlaylist(p) }, ic('trash'))))));
  }
}

async function removePlaylist(p) {
  const r = await confirmBox({
    title: 'Dejar de seguir la playlist',
    text: `«${p.title}» ya no se revisará y se cancelarán sus descargas pendientes.`,
    ok: 'Dejar de seguir',
    danger: true,
    checkbox: { label: `Borrar también la carpeta y sus ${p.downloaded} archivos${S.settings.deleteToTrash ? ' (a la papelera)' : ''}`, checked: false },
  });
  if (!r.ok) return;
  await attempt(() => api.playlists.remove(p.id, r.checked), 'Playlist eliminada');
}

/* ================= Biblioteca ================= */

async function loadLibrary() {
  const groups = await attempt(api.library.scan);
  if (!groups) return;
  S.lib.groups = groups;
  const known = new Set(groups.map((g) => g.id));
  for (const p of [...S.lib.sel]) if (!groups.some((g) => g.files.some((f) => f.path === p))) S.lib.sel.delete(p);
  if (S.lib.group !== 'all' && !known.has(S.lib.group)) S.lib.group = 'all';
  const sel = $('#libGroup');
  sel.innerHTML = '';
  sel.append(h('option', { value: 'all' }, 'Todas las carpetas'),
    groups.map((g) => h('option', { value: g.id, selected: g.id === S.lib.group }, `${g.title} (${g.files.length})`)));
  renderLibrary();
}

function renderLibrary() {
  const box = $('#libList');
  box.innerHTML = '';
  const q = S.lib.search.toLowerCase();
  let totalFiles = 0;
  let totalSize = 0;
  for (const g of S.lib.groups) for (const f of g.files) { totalFiles += 1; totalSize += f.size; }
  $('#libSummary').textContent = totalFiles ? `${plural(totalFiles, 'archivo', 'archivos')} · ${fmtBytes(totalSize)}` : 'Tus descargas aparecerán aquí';

  let shown = 0;
  for (const g of S.lib.groups) {
    if (S.lib.group !== 'all' && g.id !== S.lib.group) continue;
    const files = g.files.filter((f) => !q || f.name.toLowerCase().includes(q));
    if (!files.length) continue;
    shown += files.length;
    const size = files.reduce((s, f) => s + f.size, 0);
    box.append(h('div', { class: 'lib-group' },
      h('div', { class: 'lib-group-head' }, ic(g.id === 'singles' ? 'film' : 'playlist'), h('h3', null, g.title),
        h('small', null, `${plural(files.length, 'archivo', 'archivos')} · ${fmtBytes(size)}`),
        h('button', { class: 'icon-btn', title: 'Abrir carpeta', onclick: () => attempt(() => api.shell.openFolder(g.folder)) }, ic('folder'))),
      h('div', { class: 'files' }, files.map((f) => fileRow(f, g)))));
  }
  if (!shown) {
    box.append(h('div', { class: 'empty' }, ic('folder'),
      h('h3', null, q ? 'Sin resultados' : 'La biblioteca está vacía'),
      h('p', null, q ? `Nada coincide con «${S.lib.search}».` : 'Los videos y audios que descargues aparecerán aquí.')));
  }
  updateLibSelection();
}

function fileRow(f, g) {
  const cb = h('input', {
    type: 'checkbox',
    checked: S.lib.sel.has(f.path),
    onchange: (e) => {
      if (e.target.checked) S.lib.sel.add(f.path); else S.lib.sel.delete(f.path);
      row.classList.toggle('sel', e.target.checked);
      updateLibSelection();
    },
  });
  const row = h('div', { class: `file${S.lib.sel.has(f.path) ? ' sel' : ''}`, ondblclick: () => attempt(() => api.shell.open(f.path)) },
    h('label', { class: 'check' }, cb),
    h('div', { class: 'ico' }, ic(f.kind === 'audio' ? 'music' : 'film')),
    h('div', { class: 'name', title: f.name }, f.name, h('small', null, f.ext)),
    h('div', { class: 'num' }, fmtBytes(f.size)),
    h('div', { class: 'num' }, fmtDate(f.mtime)),
    h('div', { class: 'btns' },
      h('button', { class: 'icon-btn', title: 'Reproducir', onclick: () => attempt(() => api.shell.open(f.path)) }, ic('playCircle')),
      h('button', { class: 'icon-btn', title: 'Mostrar en carpeta', onclick: () => attempt(() => api.shell.reveal(f.path)) }, ic('folder')),
      h('button', { class: 'icon-btn danger', title: 'Borrar', onclick: () => deleteFiles([f.path], !!g.playlistId) }, ic('trash'))));
  return row;
}

function updateLibSelection() {
  const n = S.lib.sel.size;
  $('#libSelection').hidden = !n;
  $('#libSelCount').textContent = `${plural(n, 'seleccionado', 'seleccionados')}`;
}

async function deleteFiles(paths, fromPlaylist) {
  const many = paths.length > 1;
  const name = many ? '' : paths[0].split(/[\\/]/).pop();
  const where = S.settings.deleteToTrash ? 'Se moverán a la papelera de reciclaje.' : 'Se borrarán de forma permanente.';
  const r = await confirmBox({
    title: many ? `¿Borrar ${paths.length} archivos?` : '¿Borrar este archivo?',
    text: many ? where : `«${name}». ${where}`,
    ok: 'Borrar',
    danger: true,
    checkbox: fromPlaylist ? { label: 'Permitir que se vuelva a descargar al revisar la playlist', checked: false } : null,
  });
  if (!r.ok) return;
  const n = await attempt(() => api.library.remove(paths, { allowRedownload: r.checked }));
  if (n !== undefined) toast(many ? `${n} archivos borrados` : 'Archivo borrado');
  paths.forEach((p) => S.lib.sel.delete(p));
  loadLibrary();
}

/* ================= Ajustes ================= */

async function setSetting(key, value) {
  S.settings = await api.settings.set({ [key]: value });
  if (key === 'downloadDir' || key === 'deleteToTrash') renderSettings();
  if (key === 'autoSyncMinutes') { S.sync = await api.sync.state(); renderSync(); }
}

function renderSettings() {
  const s = S.settings;
  const body = $('#settingsBody');
  body.innerHTML = '';
  const row = (label, hint, ctl) => h('div', { class: 'set-row' },
    h('div', { class: 'lbl' }, h('b', null, label), hint && h('small', null, hint)),
    h('div', { class: 'ctl' }, ctl));
  const toggle = (key) => h('label', { class: 'switch' },
    h('input', { type: 'checkbox', checked: !!s[key], onchange: (e) => setSetting(key, e.target.checked) }), h('span'));
  const select = (key, options, cast = String) => h('select', { onchange: (e) => setSetting(key, cast(e.target.value)) },
    options.map(([v, l]) => h('option', { value: String(v), selected: String(s[key]) === String(v) }, l)));
  const group = (title, ...rows) => h('div', { class: 'card set-group' }, h('h3', null, title), ...rows);

  const ytdlpRow = h('span', { class: 'muted' }, '…');
  api.appInfo().then((i) => { ytdlpRow.textContent = i.ytdlp ? `v${i.ytdlp}` : 'no instalado'; aboutVer.textContent = `TubeVault v${i.version}`; });
  const aboutVer = h('span');
  const updBtn = h('button', {
    class: 'btn ghost sm',
    onclick: async () => {
      updBtn.disabled = true;
      updBtn.textContent = 'Actualizando…';
      const r = await attempt(api.updateYtdlp);
      if (r) {
        ytdlpRow.textContent = r.version ? `v${r.version}` : ytdlpRow.textContent;
        toast(/up to date|actualizad/i.test(r.output) ? 'yt-dlp ya está en la última versión' : r.ok ? 'yt-dlp actualizado' : 'No se pudo actualizar', r.ok ? 'ok' : 'err');
      }
      updBtn.disabled = false;
      updBtn.textContent = 'Buscar actualización';
    },
  }, 'Buscar actualización');

  const theme = segmented([{ v: 'dark', label: 'Oscuro' }, { v: 'light', label: 'Claro' }, { v: 'system', label: 'Sistema' }], s.theme, async (v) => {
    await setSetting('theme', v);
    renderSettings();
  });

  body.append(
    group('Almacenamiento',
      row('Carpeta de descargas', h('span', null, h('code', { title: s.downloadDir }, s.downloadDir)), [
        h('button', { class: 'btn ghost sm', onclick: async () => { const p = await attempt(api.settings.pickFolder); if (p) setSetting('downloadDir', p); } }, 'Cambiar'),
        h('button', { class: 'icon-btn', title: 'Abrir', onclick: () => attempt(() => api.shell.openFolder()) }, ic('folder')),
      ]),
      row('Al borrar archivos', 'Desde la biblioteca o al dejar de seguir una playlist', select('deleteToTrash', [[true, 'Enviar a la papelera'], [false, 'Borrar permanentemente']], (v) => v === 'true'))),

    group('Descargas',
      row('Tipo predeterminado', null, select('defaultMode', [['video', 'Video'], ['audio', 'Solo audio']])),
      row('Resolución preferida', 'Se usa la más cercana disponible sin pasarse', select('defaultQuality', GENERIC_QUALITIES.map((q) => [q.v, q.label]))),
      row('Formato de video', null, select('videoFormat', VIDEO_FORMATS.map((f) => [f.v, `${f.label} — ${f.note}`]))),
      row('Formato de audio', null, select('audioFormat', AUDIO_FORMATS.map((f) => [f.v, `${f.label} — ${f.note}`]))),
      row('Descargas simultáneas', null, select('maxConcurrent', [1, 2, 3, 4, 5].map((n) => [n, String(n)]), Number)),
      row('Límite de velocidad', null, select('rateLimit', [['', 'Sin límite'], ['500K', '500 KB/s'], ['1M', '1 MB/s'], ['2M', '2 MB/s'], ['5M', '5 MB/s'], ['10M', '10 MB/s']])),
      row('Priorizar compatibilidad', 'Prefiere H.264/AAC para que el video se reproduzca en cualquier dispositivo', toggle('preferH264')),
      row('Incrustar miniatura', 'Guarda la portada dentro del archivo', toggle('embedThumbnail')),
      row('Incrustar metadatos y capítulos', null, toggle('embedMetadata')),
      row('Subtítulos', 'Se incrustan en el video si están disponibles', select('subtitles', [['off', 'No descargar'], ['es.*', 'Español'], ['en.*', 'Inglés'], ['es.*,en.*', 'Español e inglés']]))),

    group('Playlists',
      row('Buscar videos nuevos', 'Revisa en segundo plano las playlists con «Auto» activado', select('autoSyncMinutes', INTERVALS.map((i) => [i.v, i.label]), Number)),
      row('Revisar al abrir la app', null, toggle('syncOnStartup'))),

    group('Aplicación',
      row('Tema', null, theme),
      row('Notificaciones', 'Avisar al terminar descargas o encontrar videos nuevos', toggle('notifications')),
      row('Detectar enlaces copiados', 'Sugiere analizar un enlace de YouTube que tengas en el portapapeles', toggle('clipboardWatch')),
      row('Seguir en segundo plano al cerrar', 'La app queda en la bandeja del sistema para seguir descargando y revisando playlists', toggle('closeToTray')),
      row('Iniciar con Windows', 'Arranca minimizada en la bandeja', toggle('openAtLogin'))),

    group('Avanzado',
      row('Cookies del navegador', 'Úsalo solo si un video pide iniciar sesión (restricción de edad, miembros…)', select('cookiesBrowser', [['none', 'No usar'], ['firefox', 'Firefox'], ['chrome', 'Chrome'], ['edge', 'Edge'], ['brave', 'Brave']]))),
    group('Motor de descarga',
      row('yt-dlp', 'Se actualiza solo cada pocos días; YouTube cambia a menudo', [ytdlpRow, updBtn]),
      row('Acerca de', 'Usa yt-dlp y FFmpeg. Descarga solo contenido que tengas derecho a guardar.', aboutVer)));
}

/* ================= Arranque ================= */

function bindStatic() {
  hydrateIcons();
  $$('.nav-item').forEach((b) => b.addEventListener('click', () => setView(b.dataset.view)));

  $('#urlForm').addEventListener('submit', (e) => { e.preventDefault(); analyze($('#urlInput').value); });
  $('#pasteBtn').addEventListener('click', async () => {
    const t = (await api.readClipboard() || '').trim();
    if (!t) return toast('El portapapeles está vacío', 'info');
    S.lastClip = t;
    analyze(t);
  });

  $$('#jobTabs button').forEach((b) => b.addEventListener('click', () => {
    S.jobFilter = b.dataset.filter;
    $$('#jobTabs button').forEach((x) => x.classList.toggle('active', x === b));
    renderJobs();
  }));
  $('#pauseAllBtn').addEventListener('click', () => attempt(api.jobs.pauseAll));
  $('#resumeAllBtn').addEventListener('click', () => attempt(api.jobs.resumeAll));
  $('#clearBtn').addEventListener('click', () => attempt(api.jobs.clear));

  $('#checkAllBtn').addEventListener('click', () => {
    if (!S.playlists.length) return toast('Aún no sigues ninguna playlist', 'info');
    attempt(() => api.playlists.check());
  });

  $('#libSearch').addEventListener('input', (e) => { S.lib.search = e.target.value; renderLibrary(); });
  $('#libGroup').addEventListener('change', (e) => { S.lib.group = e.target.value; renderLibrary(); });
  $('#libRefresh').addEventListener('click', loadLibrary);
  $('#libOpenRoot').addEventListener('click', () => attempt(() => api.shell.openFolder()));
  $('#libClearSel').addEventListener('click', () => { S.lib.sel.clear(); renderLibrary(); });
  $('#libDeleteSel').addEventListener('click', () => {
    const paths = [...S.lib.sel];
    const fromPl = S.lib.groups.some((g) => g.playlistId && g.files.some((f) => S.lib.sel.has(f.path)));
    deleteFiles(paths, fromPl);
  });

  // Arrastrar y soltar un enlace sobre la ventana.
  let dragDepth = 0;
  window.addEventListener('dragenter', (e) => { e.preventDefault(); dragDepth += 1; $('#dropHint').hidden = false; });
  window.addEventListener('dragleave', () => { dragDepth -= 1; if (dragDepth <= 0) { dragDepth = 0; $('#dropHint').hidden = true; } });
  window.addEventListener('dragover', (e) => e.preventDefault());
  window.addEventListener('drop', (e) => {
    e.preventDefault();
    dragDepth = 0;
    $('#dropHint').hidden = true;
    const text = (e.dataTransfer.getData('text/uri-list') || e.dataTransfer.getData('text/plain') || '').split(/\r?\n/)[0];
    if (text) { setView('home'); analyze(text); }
  });

  // Ctrl+V fuera de un campo de texto: pegar y analizar.
  document.addEventListener('paste', (e) => {
    if (e.target instanceof HTMLInputElement) return;
    const t = e.clipboardData.getData('text').trim();
    if (isYouTube(t)) { setView('home'); analyze(t); }
  });

  window.addEventListener('focus', checkClipboard);
}

async function init() {
  bindStatic();

  api.on.setup((s) => {
    const el = $('#setup');
    if (s.state === 'ready') { el.hidden = true; return; }
    el.hidden = false;
    if (s.state === 'downloading') {
      $('#setupText').textContent = 'Descargando el motor de descargas (yt-dlp)… solo la primera vez.';
      $('#setupBar').style.width = `${Math.round((s.progress || 0) * 100)}%`;
    } else if (s.state === 'error') {
      $('#setupText').textContent = `No se pudo descargar yt-dlp: ${s.error}. Revisa tu conexión y reinicia la app.`;
    }
  });
  api.on.jobs((list) => {
    S.jobs = new Map(list.map((j) => [j.id, j]));
    if (S.view === 'queue') renderJobs(); else updateQueueMeta();
  });
  api.on.job(onJobUpdate);
  api.on.playlists((list) => {
    S.playlists = list;
    if (S.view === 'playlists') renderPlaylists();
    const note = $('#trackedNote');
    const tracked = S.analysis?.type === 'playlist' && list.find((p) => p.id === S.analysis.id);
    if (note && tracked) note.textContent = trackedText(tracked);
  });
  api.on.sync((s) => {
    S.sync = s;
    renderSync();
    if (S.view === 'playlists') renderPlaylists();
  });
  api.on.libChanged(() => { if (S.view === 'library') loadLibrary(); });

  S.settings = await api.settings.get();
  const [jobs, pls, sync] = await Promise.all([api.jobs.list(), api.playlists.list(), api.sync.state()]);
  S.jobs = new Map(jobs.map((j) => [j.id, j]));
  S.playlists = pls;
  S.sync = sync;
  S.opts = { mode: S.settings.defaultMode, quality: S.settings.defaultQuality, format: S.settings.videoFormat, autoSync: true };

  renderResult();
  updateQueueMeta();
  renderSync();
  api.ready();
  $('#urlInput').focus();
  checkClipboard();

  // Refresca textos relativos («hace 5 min», próxima revisión).
  setInterval(async () => {
    S.sync = await api.sync.state();
    renderSync();
    if (S.view === 'playlists') renderPlaylists();
  }, 30000);
}

init();
