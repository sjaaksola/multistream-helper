const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('viewerDesktop', {
  initialize: () => ipcRenderer.invoke('desktop:init'),
  copyUrl: () => ipcRenderer.invoke('desktop:copy-url'),
  refreshAccounts: () => ipcRenderer.invoke('accounts:refresh'),
  saveDisplay: display => ipcRenderer.invoke('display:save', display),
  setPreview: design => ipcRenderer.invoke('design:preview', design),
  saveDesign: design => ipcRenderer.invoke('design:save', design),
  connect: (platform, inputs) => ipcRenderer.invoke('account:connect', platform, inputs),
  cancel: () => ipcRenderer.invoke('account:cancel'),
  disconnect: platform => ipcRenderer.invoke('account:disconnect', platform),
  onAccounts: callback => ipcRenderer.on('accounts:changed', (_event, accounts) => callback(accounts))
});
