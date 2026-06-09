const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  confirmNewNote: () => ipcRenderer.invoke('dialog:newNoteConfirm'),
  saveAs: (content) => ipcRenderer.invoke('dialog:saveAs', content),
  openFile: () => ipcRenderer.invoke('dialog:openFile'),
  smartSave: (payload) => ipcRenderer.invoke('file:smartSave', payload),

  getNotes: () => ipcRenderer.invoke('notes:get'),
  saveNotes: (notes) => ipcRenderer.invoke('notes:save', notes),

  getSettings: () => ipcRenderer.invoke('settings:get'),
  saveSettings: (settings) => ipcRenderer.invoke('settings:save', settings),

  saveImage: (payload) => ipcRenderer.invoke('file:saveImage', payload),
  exportHTML: (payload) => ipcRenderer.invoke('dialog:exportHTML', payload),
  exportPDF: (payload) => ipcRenderer.invoke('dialog:exportPDF', payload),

  encryptNote: (payload) => ipcRenderer.invoke('crypto:encrypt', payload),
  decryptNote: (payload) => ipcRenderer.invoke('crypto:decrypt', payload),

  onMenuNewNote: (callback) => ipcRenderer.on('menu-new-note', callback),
  onMenuOpenFile: (callback) => ipcRenderer.on('menu-open-file', callback),
  onMenuSave: (callback) => ipcRenderer.on('menu-save', callback),
  onMenuSaveAs: (callback) => ipcRenderer.on('menu-save-as', callback)
});