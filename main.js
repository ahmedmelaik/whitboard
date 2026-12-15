// السبورة البيضاء - العملية الرئيسية لـ Electron
const { app, BrowserWindow, ipcMain, dialog, Menu } = require('electron');
const path = require('path');
const fs = require('fs');

let win;

function createWindow() {
  win = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 900,
    minHeight: 600,
    title: 'السبورة البيضاء',
    backgroundColor: '#0d0a19',
    icon: path.join(__dirname, 'build', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  Menu.setApplicationMenu(null);
  win.maximize();
  // نمنع زووم الصفحة كلها؛ الزووم بالصباعين بيتعمل جوه السبورة نفسها
  win.webContents.setVisualZoomLevelLimits(1, 1);
  win.loadFile(path.join(__dirname, 'src', 'index.html'));
}

// حفظ ملف واحد (PDF أو صورة أو مشروع)
ipcMain.handle('save-file', async (_e, { defaultName, filters, data }) => {
  const { canceled, filePath } = await dialog.showSaveDialog(win, {
    title: 'حفظ',
    defaultPath: defaultName,
    filters,
  });
  if (canceled || !filePath) return { ok: false };
  fs.writeFileSync(filePath, Buffer.from(data));
  return { ok: true, path: filePath };
});

// حفظ عدة ملفات (صورة لكل صفحة) داخل مجلد يختاره المستخدم
ipcMain.handle('save-files', async (_e, { files }) => {
  const { canceled, filePaths } = await dialog.showOpenDialog(win, {
    title: 'اختر المجلد الذي ستُحفظ فيه الصور',
    properties: ['openDirectory', 'createDirectory'],
  });
  if (canceled || !filePaths || !filePaths[0]) return { ok: false };
  const dir = filePaths[0];
  for (const f of files) {
    fs.writeFileSync(path.join(dir, f.name), Buffer.from(f.data));
  }
  return { ok: true, path: dir };
});

// فتح مشروع محفوظ
ipcMain.handle('open-file', async () => {
  const { canceled, filePaths } = await dialog.showOpenDialog(win, {
    title: 'فتح سبورة',
    filters: [{ name: 'ملف سبورة', extensions: ['board', 'json'] }],
    properties: ['openFile'],
  });
  if (canceled || !filePaths || !filePaths[0]) return { ok: false };
  const text = fs.readFileSync(filePaths[0], 'utf8');
  return { ok: true, text, name: path.basename(filePaths[0]).replace(/\.(board|json)$/i, '') };
});

ipcMain.on('set-title', (_e, title) => {
  if (win) win.setTitle(title);
});

app.whenReady().then(createWindow);
app.on('window-all-closed', () => app.quit());
