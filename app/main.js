const { app, BrowserWindow, dialog, ipcMain } = require('electron');
const fs = require('fs');
const path = require('path');

let win;
function getActiveWindow(sender) {
  const w = sender ? BrowserWindow.fromWebContents(sender) : win;
  return w && !w.isDestroyed() ? w : (win && !win.isDestroyed() ? win : null);
}

function createWindow() {
  win = new BrowserWindow({
    width: 1400, height: 900, minWidth: 1024, minHeight: 640,
    title: '标签编辑打印',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (ev, url) => {
    if (!url.startsWith('file://')) ev.preventDefault();
  });
  win.loadFile(path.join(__dirname, 'index.html'));
}

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });

ipcMain.handle('save-template', async (e, content, defaultName) => {
  const w = getActiveWindow(e.sender);
  const r = await dialog.showSaveDialog(w, {
    title: '保存模板',
    defaultPath: defaultName || '标签模板.json',
    filters: [{ name: '标签模板', extensions: ['json'] }]
  });
  if (r.canceled || !r.filePath) return { canceled: true };
  try {
    fs.writeFileSync(r.filePath, content, 'utf8');
    return { canceled: false, filePath: r.filePath };
  } catch (err) {
    return { canceled: false, error: err && err.message ? err.message : String(err) };
  }
});

ipcMain.handle('open-template', async (e) => {
  const w = getActiveWindow(e.sender);
  const r = await dialog.showOpenDialog(w, {
    title: '打开模板 / DLabel(.ddl) / PDF 标签',
    properties: ['openFile'],
    filters: [{ name: '模板 / DLabel / PDF', extensions: ['json', 'ddl', 'dlabel', 'pdf'] }]
  });
  if (r.canceled || !r.filePaths.length) return { canceled: true };
  try {
    const fp = r.filePaths[0];
    const ext = path.extname(fp).slice(1).toLowerCase();
    if (ext === 'pdf') {
      const buf = fs.readFileSync(fp);
      return { canceled: false, filePath: fp, ext: 'pdf', base64: buf.toString('base64') };
    }
    if (ext === 'ddl' || ext === 'dlabel') {
      const buf = fs.readFileSync(fp);
      return { canceled: false, filePath: fp, ext, base64: buf.toString('base64') };
    }
    return { canceled: false, filePath: fp, ext: 'json', content: fs.readFileSync(fp, 'utf8') };
  } catch (err) {
    return { canceled: false, error: err && err.message ? err.message : String(err) };
  }
});

ipcMain.handle('open-pdf', async (e) => {
  const w = getActiveWindow(e.sender);
  const r = await dialog.showOpenDialog(w, {
    title: '导入 PDF 标签（产品条码 / FBA 箱唛）',
    properties: ['openFile'],
    filters: [{ name: 'PDF 文件', extensions: ['pdf'] }]
  });
  if (r.canceled || !r.filePaths.length) return { canceled: true };
  try {
    const buf = fs.readFileSync(r.filePaths[0]);
    return { canceled: false, filePath: r.filePaths[0], base64: buf.toString('base64') };
  } catch (err) {
    return { canceled: false, error: err && err.message ? err.message : String(err) };
  }
});

ipcMain.handle('open-data-file', async (e) => {
  const w = getActiveWindow(e.sender);
  const r = await dialog.showOpenDialog(w, {
    title: '打开 Excel / CSV 数据',
    properties: ['openFile'],
    filters: [{ name: '数据文件', extensions: ['xlsx', 'xls', 'csv', 'txt'] }]
  });
  if (r.canceled || !r.filePaths.length) return { canceled: true };
  try {
    const buf = fs.readFileSync(r.filePaths[0]);
    return { canceled: false, filePath: r.filePaths[0], base64: buf.toString('base64') };
  } catch (err) {
    return { canceled: false, error: err && err.message ? err.message : String(err) };
  }
});

/* 打印机：列出系统打印机（名称/是否默认） */
ipcMain.handle('list-printers', async (e) => {
  const w = getActiveWindow(e.sender);
  if (!w) return [];
  try {
    const printers = await w.webContents.getPrintersAsync();
    return printers.map(p => ({
      name: p.name,
      displayName: p.displayName || p.name,
      description: p.description || '',
      isDefault: !!p.isDefault,
      status: p.status
    }));
  } catch (_err) {
    return [];
  }
});

/* 打印：silent=true 直打所选打印机不弹框；false 弹系统对话框（预选该打印机）。
   纸张按标签总宽高（mm -> 微米）设置，边距无、背景开、100% 缩放 */
function doPrint(sender, opts, silent) {
  const w = getActiveWindow(sender);
  if (!w) return Promise.resolve({ success: false, failureReason: '窗口不可用' });
  return new Promise(resolve => {
    const widthMm = Number(opts.pageWidthMm) || 102;
    const heightMm = Number(opts.pageHeightMm) || 32;
    const options = {
      silent: !!silent,
      printBackground: true,
      color: !!opts.color,
      margins: { marginType: 'none' },
      scaleFactor: 100,
      preferCSSPageSize: true,
      pageSize: {
        width: Math.max(1000, Math.round(widthMm * 1000)),
        height: Math.max(1000, Math.round(heightMm * 1000))
      }
    };
    if (opts.deviceName) options.deviceName = opts.deviceName;
    let done = false;
    const timer = silent ? setTimeout(() => {
      if (!done) { done = true; resolve({ success: false, failureReason: '打印超时（30秒无响应），检查打印机是否开机/连线' }); }
    }, 30000) : null;
    try {
      w.webContents.print(options, (success, failureReason) => {
        if (done) return;
        done = true;
        if (timer) clearTimeout(timer);
        resolve({ success: !!success, failureReason: failureReason || '' });
      });
    } catch (err) {
      if (!done) { done = true; if (timer) clearTimeout(timer); resolve({ success: false, failureReason: String(err && err.message || err) }); }
    }
  });
}
ipcMain.handle('print-silent', async (e, opts) => doPrint(e.sender, opts || {}, true));
ipcMain.handle('print-dialog', async (e, opts) => doPrint(e.sender, opts || {}, false));

ipcMain.handle('export-pdf', async (e, opts) => {
  const w = getActiveWindow(e.sender);
  if (!w) return { canceled: true };
  const defaultName = (opts && opts.defaultName) || '标签打印.pdf';
  const r = await dialog.showSaveDialog(w, {
    title: '导出 PDF',
    defaultPath: defaultName,
    filters: [{ name: 'PDF 文件', extensions: ['pdf'] }]
  });
  if (r.canceled || !r.filePath) return { canceled: true };
  try {
    const widthMm = Number(opts && opts.pageWidthMm) || 102;
    const heightMm = Number(opts && opts.pageHeightMm) || 32;
    const pdfData = await w.webContents.printToPDF({
      printBackground: true,
      margins: { marginType: 'none' },
      preferCSSPageSize: true,
      pageSize: {
        width: widthMm / 25.4,
        height: heightMm / 25.4
      }
    });
    fs.writeFileSync(r.filePath, pdfData);
    return { canceled: false, filePath: r.filePath };
  } catch (err) {
    return { canceled: false, error: err && err.message ? err.message : String(err) };
  }
});

ipcMain.handle('open-image', async (e) => {
  const w = getActiveWindow(e.sender);
  const r = await dialog.showOpenDialog(w, {
    title: '选择图片',
    properties: ['openFile'],
    filters: [{ name: '图片', extensions: ['png', 'jpg', 'jpeg', 'gif', 'bmp', 'webp', 'svg'] }]
  });
  if (r.canceled || !r.filePaths.length) return { canceled: true };
  try {
    const ext = path.extname(r.filePaths[0]).slice(1).toLowerCase();
    const mime = ext === 'jpg' ? 'image/jpeg' : ext === 'svg' ? 'image/svg+xml' : 'image/' + ext;
    const buf = fs.readFileSync(r.filePaths[0]);
    return { canceled: false, dataUrl: 'data:' + mime + ';base64,' + buf.toString('base64'), bytes: buf.length };
  } catch (err) {
    return { canceled: false, error: err && err.message ? err.message : String(err) };
  }
});

ipcMain.handle('save-zpl', async (e, content, defaultName) => {
  const w = getActiveWindow(e.sender);
  const r = await dialog.showSaveDialog(w, {
    title: '导出 ZPL 打印指令',
    defaultPath: defaultName || '标签打印.zpl',
    filters: [{ name: 'ZPL 指令文件', extensions: ['zpl'] }]
  });
  if (r.canceled || !r.filePath) return { canceled: true };
  try {
    fs.writeFileSync(r.filePath, content, 'utf8');
    return { canceled: false, filePath: r.filePath };
  } catch (err) {
    return { canceled: false, error: err && err.message ? err.message : String(err) };
  }
});
