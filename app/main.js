const { app, BrowserWindow, dialog, ipcMain } = require('electron');
const fs = require('fs');
const path = require('path');

let win;
function createWindow() {
  win = new BrowserWindow({
    width: 1400, height: 900, minWidth: 1024, minHeight: 640,
    title: '标签编辑打印',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });
  win.loadFile(path.join(__dirname, 'index.html'));
}

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });

ipcMain.handle('save-template', async (_e, content, defaultName) => {
  const r = await dialog.showSaveDialog(win, {
    title: '保存模板',
    defaultPath: defaultName || '标签模板.json',
    filters: [{ name: '标签模板', extensions: ['json'] }]
  });
  if (r.canceled || !r.filePath) return { canceled: true };
  fs.writeFileSync(r.filePath, content, 'utf8');
  return { canceled: false, filePath: r.filePath };
});

ipcMain.handle('open-template', async () => {
  const r = await dialog.showOpenDialog(win, {
    title: '打开模板',
    properties: ['openFile'],
    filters: [{ name: '标签模板', extensions: ['json'] }]
  });
  if (r.canceled || !r.filePaths.length) return { canceled: true };
  return { canceled: false, filePath: r.filePaths[0], content: fs.readFileSync(r.filePaths[0], 'utf8') };
});

ipcMain.handle('open-data-file', async () => {
  const r = await dialog.showOpenDialog(win, {
    title: '打开 Excel / CSV 数据',
    properties: ['openFile'],
    filters: [{ name: '数据文件', extensions: ['xlsx', 'xls', 'csv', 'txt'] }]
  });
  if (r.canceled || !r.filePaths.length) return { canceled: true };
  const buf = fs.readFileSync(r.filePaths[0]);
  return { canceled: false, filePath: r.filePaths[0], base64: buf.toString('base64') };
});

/* 打印机：列出系统打印机（名称/是否默认） */
ipcMain.handle('list-printers', async () => {
  const printers = await win.webContents.getPrintersAsync();
  return printers.map(p => ({
    name: p.name,
    displayName: p.displayName || p.name,
    description: p.description || '',
    isDefault: !!p.isDefault,
    status: p.status
  }));
});

/* 打印：silent=true 直打所选打印机不弹框；false 弹系统对话框（预选该打印机）。
   纸张按标签总宽高（mm -> 微米）设置，边距无、背景开、100% 缩放 */
function doPrint(opts, silent) {
  return new Promise(resolve => {
    const options = {
      silent: !!silent,
      printBackground: true,
      color: false,
      margins: { marginType: 'none' },
      scaleFactor: 100,
      pageSize: {
        width: Math.round((opts.pageWidthMm || 102) * 1000),
        height: Math.round((opts.pageHeightMm || 32) * 1000)
      }
    };
    if (opts.deviceName) options.deviceName = opts.deviceName;
    let done = false;
    const timer = setTimeout(() => {
      if (!done) { done = true; resolve({ success: false, failureReason: '打印超时（30秒无响应），检查打印机是否开机/连线' }); }
    }, 30000);
    try {
      win.webContents.print(options, (success, failureReason) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        resolve({ success: !!success, failureReason: failureReason || '' });
      });
    } catch (e) {
      if (!done) { done = true; clearTimeout(timer); resolve({ success: false, failureReason: String(e && e.message || e) }); }
    }
  });
}
ipcMain.handle('print-silent', async (_e, opts) => doPrint(opts || {}, true));
ipcMain.handle('print-dialog', async (_e, opts) => doPrint(opts || {}, false));

ipcMain.handle('open-image', async () => {
  const r = await dialog.showOpenDialog(win, {
    title: '选择图片',
    properties: ['openFile'],
    filters: [{ name: '图片', extensions: ['png', 'jpg', 'jpeg', 'gif', 'bmp', 'webp'] }]
  });
  if (r.canceled || !r.filePaths.length) return { canceled: true };
  const ext = path.extname(r.filePaths[0]).slice(1).toLowerCase().replace('jpg', 'jpeg');
  const buf = fs.readFileSync(r.filePaths[0]);
  return { canceled: false, dataUrl: 'data:image/' + ext + ';base64,' + buf.toString('base64') };
});
