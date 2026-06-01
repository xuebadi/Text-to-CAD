const { app, BrowserWindow, ipcMain, dialog, Menu, shell, protocol, net } = require('electron');
const path = require('path');
const fs = require('fs');
const Store = require('electron-store');
const { pathToFileURL } = require('url');

// 注册自定义协议为特权协议（必须在 app.whenReady 之前）
protocol.registerSchemesAsPrivileged([
  { scheme: 'wasmfile', privileges: { bypassCSP: true, stream: true, supportFetchAPI: true, standard: false, secure: true } }
]);

const store = new Store();

let mainWindow = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 960,
    minWidth: 1024,
    minHeight: 680,
    title: '学霸帝 Text-to-CAD',
    icon: path.join(__dirname, '../assets/icon.png'),
    show: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      webgl: true,
    },
  });

  // 开发环境加载 Vite 开发服务器
  if (process.env.NODE_ENV === 'development' || !app.isPackaged) {
    mainWindow.loadURL('http://localhost:5173');
    mainWindow.webContents.openDevTools({ mode: 'detach' });
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }

  // 兜底：3秒后强制显示窗口
  setTimeout(() => {
    if (mainWindow && !mainWindow.isVisible()) {
      mainWindow.show();
    }
  }, 3000);

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// ==================== 应用菜单 ====================
function createMenu() {
  const template = [
    {
      label: '学霸帝Text-to-CAD',
      submenu: [
        { label: '关于学霸帝Text-to-CAD', click: showAbout },
        { type: 'separator' },
        { label: '偏好设置...', accelerator: 'CmdOrCtrl+,', click: () => mainWindow?.webContents.send('open-settings') },
        { type: 'separator' },
        { role: 'quit' },
      ],
    },
    {
      label: '文件',
      submenu: [
        { label: '新建模型', accelerator: 'CmdOrCtrl+N', click: () => mainWindow?.webContents.send('new-model') },
        { type: 'separator' },
        { label: '导出 STEP...', accelerator: 'CmdOrCtrl+S', click: () => mainWindow?.webContents.send('export-model', 'step') },
        { label: '导出 STL...', click: () => mainWindow?.webContents.send('export-model', 'stl') },
        { type: 'separator' },
        { label: '打开输出目录', click: () => shell.openPath(getOutputDir()) },
      ],
    },
    {
      label: '编辑',
      submenu: [
        { role: 'undo', label: '撤销' },
        { role: 'redo', label: '重做' },
        { type: 'separator' },
        { role: 'cut', label: '剪切' },
        { role: 'copy', label: '复制' },
        { role: 'paste', label: '粘贴' },
        { role: 'selectAll', label: '全选' },
      ],
    },
    {
      label: '视图',
      submenu: [
        { role: 'reload', label: '重新加载' },
        { role: 'forceReload', label: '强制重新加载' },
        { role: 'toggleDevTools', label: '开发者工具' },
        { type: 'separator' },
        { role: 'resetZoom', label: '重置缩放' },
        { role: 'zoomIn', label: '放大' },
        { role: 'zoomOut', label: '缩小' },
        { type: 'separator' },
        { role: 'togglefullscreen', label: '全屏' },
      ],
    },
  ];

  const menu = Menu.buildFromTemplate(template);
  Menu.setApplicationMenu(menu);
}

function showAbout() {
  dialog.showMessageBox(mainWindow, {
    type: 'info',
    title: '关于学霸帝Text-to-CAD',
    message: '学霸帝Text-to-CAD v1.0.0',
    detail: '中文版 AI 驱动 CAD 生成工具\n\n基于 build123d (Python CAD) + OpenCascade (WASM)\n从自然语言描述到精确 CAD 模型\n\n© 2026 学霸帝',
  });
}

// ==================== 工具函数 ====================

function getOutputDir() {
  const dir = store.get('outputDir', path.join(app.getPath('home'), 'Desktop', '学霸帝CAD'));
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

// ==================== IPC 通信 ====================

ipcMain.handle('get-app-info', () => ({
  name: '学霸帝Text-to-CAD',
  version: app.getVersion(),
  platform: process.platform,
  arch: process.arch,
}));

ipcMain.handle('get-output-dir', () => getOutputDir());

ipcMain.handle('set-output-dir', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: '选择输出目录',
    properties: ['openDirectory', 'createDirectory'],
  });
  if (!result.canceled && result.filePaths.length > 0) {
    store.set('outputDir', result.filePaths[0]);
    return result.filePaths[0];
  }
  return null;
});

ipcMain.handle('save-file', async (event, { content, filename, format }) => {
  const filters = {
    step: [{ name: 'STEP 文件', extensions: ['step', 'stp'] }],
    stl: [{ name: 'STL 文件', extensions: ['stl'] }],
    glb: [{ name: 'GLB 文件', extensions: ['glb'] }],
    dxf: [{ name: 'DXF 文件', extensions: ['dxf'] }],
    '3mf': [{ name: '3MF 文件', extensions: ['3mf'] }],
  };

  const result = await dialog.showSaveDialog(mainWindow, {
    title: '保存 CAD 文件',
    defaultPath: path.join(getOutputDir(), filename),
    filters: filters[format] || filters.step,
  });

  if (!result.canceled && result.filePath) {
    if (typeof content === 'string') {
      fs.writeFileSync(result.filePath, content, 'utf-8');
    } else {
      fs.writeFileSync(result.filePath, Buffer.from(content));
    }
    return { success: true, path: result.filePath };
  }
  return { success: false };
});

ipcMain.handle('open-file', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: '打开 CAD 文件',
    filters: [
      { name: 'CAD 文件', extensions: ['step', 'stp', 'stl', 'glb', '3mf', 'dxf'] },
      { name: '所有文件', extensions: ['*'] },
    ],
    properties: ['openFile', 'multiSelections'],
  });
  if (!result.canceled) {
    return result.filePaths;
  }
  return [];
});

ipcMain.handle('open-in-finder', (event, filePath) => {
  shell.showItemInFolder(filePath);
});

ipcMain.handle('store-get', (event, key) => store.get(key));
ipcMain.handle('store-set', (event, key, value) => store.set(key, value));
ipcMain.handle('store-delete', (event, key) => store.delete(key));

// 返回 WASM 文件名给 preload（在主进程中扫描文件系统）
ipcMain.handle('get-wasm-filename', () => {
  try {
    const assetsDir = path.join(__dirname, '..', 'dist', 'assets');
    const files = fs.readdirSync(assetsDir);
    const wasmFile = files.find(f => f.endsWith('.wasm') && f.includes('opencascade'));
    return wasmFile || null;
  } catch (e) {
    return null;
  }
});

// ==================== 应用生命周期 ====================

app.whenReady().then(() => {
  // 注册 wasmfile:// 协议，让前端可以从 app.asar.unpacked 加载 WASM 文件
  // asar 不支持 WebAssembly.compileStreaming，必须从真实文件系统加载
  protocol.handle('wasmfile', async (request) => {
    const url = new URL(request.url);
    // URL 格式: wasmfile://dist/assets/xxx.wasm -> hostname="dist", pathname="/assets/xxx.wasm"
    const urlPath = url.hostname + url.pathname;
    // 在 asar.unpacked 目录中查找
    const appPath = app.getAppPath();
    const unpackedPath = appPath.replace('app.asar', 'app.asar.unpacked');
    const fullPath = path.join(unpackedPath, urlPath);
    // 直接读取文件并返回 Response，设置正确的 Content-Type
    const buffer = fs.readFileSync(fullPath);
    return new Response(buffer, {
      headers: {
        'content-type': 'application/wasm',
        'content-length': buffer.length.toString(),
      },
      status: 200,
    });
  });

  createMenu();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    } else {
      mainWindow?.show();
    }
  });
});

app.on('window-all-closed', () => {
  app.quit();
});
