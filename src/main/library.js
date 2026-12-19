const fs = require('fs');
const path = require('path');

const MEDIA = new Set(['.mp4', '.mkv', '.webm', '.mov', '.m4v', '.mp3', '.m4a', '.opus', '.ogg', '.flac', '.wav', '.aac']);
const AUDIO = new Set(['.mp3', '.m4a', '.opus', '.ogg', '.flac', '.wav', '.aac']);

function listMedia(dir) {
  let names = [];
  try { names = fs.readdirSync(dir, { withFileTypes: true }); } catch { return []; }
  const files = [];
  for (const d of names) {
    if (!d.isFile()) continue;
    const ext = path.extname(d.name).toLowerCase();
    if (!MEDIA.has(ext)) continue;
    const full = path.join(dir, d.name);
    try {
      const st = fs.statSync(full);
      files.push({
        path: full,
        name: d.name.slice(0, -ext.length),
        ext: ext.slice(1),
        kind: AUDIO.has(ext) ? 'audio' : 'video',
        size: st.size,
        mtime: st.mtimeMs,
      });
    } catch { /* archivo en uso */ }
  }
  return files.sort((a, b) => b.mtime - a.mtime);
}

// Agrupa los archivos: videos sueltos + una sección por carpeta de playlist.
function scan(root, playlists) {
  const groups = [];
  const singles = path.join(root, 'Videos');
  groups.push({ id: 'singles', title: 'Videos sueltos', folder: singles, files: listMedia(singles) });

  const known = new Map(playlists.map((p) => [path.resolve(p.folder).toLowerCase(), p]));
  const plRoot = path.join(root, 'Playlists');
  let dirs = [];
  try { dirs = fs.readdirSync(plRoot, { withFileTypes: true }).filter((d) => d.isDirectory()); } catch { /* aún no existe */ }
  for (const d of dirs) {
    const folder = path.join(plRoot, d.name);
    const p = known.get(path.resolve(folder).toLowerCase());
    groups.push({ id: p?.id || folder, title: p?.title || d.name, folder, playlistId: p?.id || null, files: listMedia(folder) });
  }
  return groups;
}

module.exports = { scan };
