const { contextBridge, ipcRenderer } = require('electron');

function subscribe(channel, cb) {
  const handler = (_e, payload) => cb(payload);
  ipcRenderer.on(channel, handler);
  return () => ipcRenderer.removeListener(channel, handler);
}

contextBridge.exposeInMainWorld('hypernode', {
  sendCommand: (cmdLine) => ipcRenderer.invoke('dsa:command', cmdLine),
  scanMusicFolder: () => ipcRenderer.invoke('fs:scanFolder'),
  loadSampleTracks: () => ipcRenderer.invoke('fs:loadSamples'),
  listMusicFolders: () => ipcRenderer.invoke('fs:listFolders'),
  removeMusicFolder: (folderPath) => ipcRenderer.invoke('fs:removeFolder', folderPath),
  undoTimes: (times) => ipcRenderer.invoke('dsa:undoTimes', times),
  getCovers: () => ipcRenderer.invoke('fs:covers'),
  getLyrics: (fileUrl) => ipcRenderer.invoke('fs:lyrics', fileUrl),
  fileExists: (fileUrl) => ipcRenderer.invoke('fs:fileExists', fileUrl),
  getDataDir: () => ipcRenderer.invoke('fs:dataDir'),
  openDataDir: () => ipcRenderer.invoke('fs:openDataDir'),
  setMiniMode: (on) => ipcRenderer.invoke('window:setMini', on),
  reportPlayerState: (state) => ipcRenderer.send('player:state', state),
  onScanProgress: (cb) => subscribe('fs:scanProgress', cb),
  onControl: (cb) => subscribe('player:control', cb),
  onMiniChanged: (cb) => subscribe('window:mini-changed', cb)
});
