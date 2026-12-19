const { contextBridge, ipcRenderer } = require('electron');

const call = async (ch, ...args) => {
  const r = await ipcRenderer.invoke(ch, ...args);
  if (!r.ok) throw new Error(r.error);
  return r.data;
};

const on = (ch) => (cb) => {
  const fn = (_e, data) => cb(data);
  ipcRenderer.on(ch, fn);
  return () => ipcRenderer.removeListener(ch, fn);
};

contextBridge.exposeInMainWorld('api', {
  ready: () => ipcRenderer.send('renderer:ready'),
  settings: {
    get: () => call('settings:get'),
    set: (patch) => call('settings:set', patch),
    pickFolder: () => call('dialog:folder'),
  },
  appInfo: () => call('app:info'),
  updateYtdlp: () => call('ytdlp:update'),
  readClipboard: () => call('clipboard:read'),
  analyze: (url, opts) => call('analyze', url, opts),
  downloadVideo: (payload) => call('download:video', payload),
  downloadPlaylist: (payload) => call('download:playlist', payload),
  jobs: {
    list: () => call('jobs:list'),
    action: (action, id) => call('jobs:action', action, id),
    pauseAll: () => call('jobs:pauseAll'),
    resumeAll: () => call('jobs:resumeAll'),
    clear: () => call('jobs:clear'),
  },
  playlists: {
    list: () => call('pl:list'),
    check: (ids) => call('pl:check', ids),
    update: (id, patch) => call('pl:update', id, patch),
    remove: (id, deleteFiles) => call('pl:remove', id, deleteFiles),
  },
  sync: {
    state: () => call('sync:state'),
    pause: () => call('sync:pause'),
    resume: () => call('sync:resume'),
    stop: () => call('sync:stop'),
    setSchedulerPaused: (v) => call('sync:scheduler', v),
  },
  library: {
    scan: () => call('lib:scan'),
    remove: (paths, opts) => call('lib:delete', paths, opts),
  },
  shell: {
    open: (p) => call('shell:open', p),
    reveal: (p) => call('shell:reveal', p),
    openFolder: (p) => call('shell:openFolder', p),
    external: (u) => call('shell:external', u),
  },
  on: {
    jobs: on('jobs:list'),
    job: on('jobs:update'),
    playlists: on('pl:list'),
    sync: on('sync:state'),
    setup: on('setup'),
    libChanged: on('lib:changed'),
  },
});
