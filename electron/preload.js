const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  // 应用信息
  getAppInfo: () => ipcRenderer.invoke('get-app-info'),

  // WASM 文件名（供前端 CAD 引擎使用，异步获取）
  getWasmFileName: () => ipcRenderer.invoke('get-wasm-filename'),

  // 文件操作
  saveFile: (content, filename, format) =>
    ipcRenderer.invoke('save-file', { content, filename, format }),
  openFileDialog: () => ipcRenderer.invoke('open-file'),
  openInFinder: (filePath) => ipcRenderer.invoke('open-in-finder', filePath),

  // 输出目录
  getOutputDir: () => ipcRenderer.invoke('get-output-dir'),
  setOutputDir: () => ipcRenderer.invoke('set-output-dir'),

  // 持久化存储
  storeGet: (key) => ipcRenderer.invoke('store-get', key),
  storeSet: (key, value) => ipcRenderer.invoke('store-set', key, value),
  storeDelete: (key) => ipcRenderer.invoke('store-delete', key),

  // 事件监听
  onNewModel: (callback) => {
    ipcRenderer.on('new-model', (_event, ...args) => callback(...args));
  },
  onExportModel: (callback) => {
    ipcRenderer.on('export-model', (_event, ...args) => callback(...args));
  },
  onOpenSettings: (callback) => {
    ipcRenderer.on('open-settings', () => callback());
  },
});
