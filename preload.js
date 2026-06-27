const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('electronAPI', {
  openFileDialog: () => ipcRenderer.invoke('open-file-dialog'),
  openFolderDialog: () => ipcRenderer.invoke('open-folder-dialog'),
  convertPdf: (args) => ipcRenderer.invoke('convert-pdf', args),
  showItemInFolder: (filePath) => ipcRenderer.invoke('show-item-in-folder', filePath),
})
