const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('pet', {
  getStore: () => ipcRenderer.invoke('store:get'),
  setStore: (patch) => ipcRenderer.invoke('store:set', patch),

  setIgnoreMouse: (ignore) => ipcRenderer.send('mouse:ignore', ignore),
  screenInfo: () => ipcRenderer.invoke('screen:info'),
  cursorPos: () => ipcRenderer.invoke('cursor:pos'),
  openExternal: (url) => ipcRenderer.send('open:external', url),

  providers: () => ipcRenderer.invoke('ai:providers'),
  chat: (message, history) => ipcRenderer.invoke('ai:chat', { message, history }),
  idleThought: (context) => ipcRenderer.invoke('ai:idle-thought', context),

  onCommand: (cb) => ipcRenderer.on('cmd', (_e, p) => cb(p)),
  onSettings: (cb) => ipcRenderer.on('settings', (_e, p) => cb(p)),
  onTrayPoke: (cb) => ipcRenderer.on('tray:poke', () => cb())
});
