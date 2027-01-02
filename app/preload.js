const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('labelApp', {
  isElectron: true,
  saveTemplate: (content, name) => ipcRenderer.invoke('save-template', content, name),
  openTemplate: () => ipcRenderer.invoke('open-template'),
  openDataFile: () => ipcRenderer.invoke('open-data-file'),
  openImage: () => ipcRenderer.invoke('open-image'),
  openPdf: () => ipcRenderer.invoke('open-pdf'),
  listPrinters: () => ipcRenderer.invoke('list-printers'),
  printSilent: (opts) => ipcRenderer.invoke('print-silent', opts),
  printDialog: (opts) => ipcRenderer.invoke('print-dialog', opts),
  exportPDF: (opts) => ipcRenderer.invoke('export-pdf', opts),
  saveZPL: (content, name) => ipcRenderer.invoke('save-zpl', content, name)
});
