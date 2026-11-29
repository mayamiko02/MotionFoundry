const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('motionFoundryDesktop', {
  isDesktopApp: true,
  getConnection: () => ipcRenderer.invoke('mf:get-connection'),
  connectRemote: (config) => ipcRenderer.invoke('mf:connect-remote', config)
});
