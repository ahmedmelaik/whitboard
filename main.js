// BAM Board — العملية الرئيسية لـ Electron
const { app, BrowserWindow, ipcMain, dialog, Menu } = require('electron');
const path = require('path');
const fs = require('fs');

let win;
let pendingOpen = null; // ملف .board اتفتح بدبل كليك

const BOARDS_DIR = () => path.join(app.getPath('userData'), 'boards');
const INDEX_FILE = () => path.join(BOARDS_DIR(), 'index.json');
const safeId = (id) => String(id).replace(/[^a-zA-Z0-9_-]/g, '');

function ensureDir() {
  fs.mkdirSync(BOARDS_DIR(), { recursive: true });
}

// كتابة آمنة: نكتب ملف مؤقت وبعدين نبدّله، عشان لو الجهاز قفل فجأة الملف ما يبوظش
function writeAtomic(file, text) {
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, text);
  fs.renameSync(tmp, file);
}

function readIndex() {
  ensureDir();
  try {
    return JSON.parse(fs.readFileSync(INDEX_FILE(), 'utf8'));
  } catch {
    // نعيد بناء الفهرس من الملفات
    const idx = [];
    for (const f of fs.readdirSync(BOARDS_DIR())) {
      if (!f.endsWith('.board')) continue;
      try {
        const d = JSON.parse(fs.readFileSync(path.join(BOARDS_DIR(), f), 'utf8'));
        idx.push({ id: d.id || f.replace(/\.board$/, ''), name: d.name, created: d.created, updated: d.updated, pages: (d.pages || []).length });
      } catch { /* ملف بايظ */ }
    }
    writeAtomic(INDEX_FILE(), JSON.stringify(idx));
    return idx;
  }
}

function writeIndex(idx) {
  ensureDir();
  writeAtomic(INDEX_FILE(), JSON.stringify(idx));
}

function createWindow() {
  win = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 900,
    minHeight: 600,
    title: 'BAM Board',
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
  // قبل القفل: نخلّي الواجهة تحفظ آخر تعديل
  win.on('close', (e) => {
    if (quitting) return;
    e.preventDefault();
    win.webContents.send('flush-and-close');
    setTimeout(() => { quitting = true; if (win) win.close(); }, 4000);
  });
  win.on('closed', () => { win = null; });
}

let quitting = false;
ipcMain.on('close-now', () => { quitting = true; if (win) win.close(); });

function boardArg(argv) {
  return argv.find((a) => /\.(board|bambackup)$/i.test(a) && fs.existsSync(a)) || null;
}

/* ---------- مخزن السبورات ---------- */
ipcMain.handle('store-list', () => readIndex());

ipcMain.handle('store-load', (_e, id) => {
  try {
    return fs.readFileSync(path.join(BOARDS_DIR(), safeId(id) + '.board'), 'utf8');
  } catch {
    return null;
  }
});

ipcMain.handle('store-save', (_e, { meta, text }) => {
  ensureDir();
  writeAtomic(path.join(BOARDS_DIR(), safeId(meta.id) + '.board'), text);
  const idx = readIndex().filter((m) => m.id !== meta.id);
  idx.push(meta);
  writeIndex(idx);
  return true;
});

ipcMain.handle('store-meta', (_e, meta) => {
  const idx = readIndex();
  const i = idx.findIndex((m) => m.id === meta.id);
  if (i >= 0) idx[i] = { ...idx[i], ...meta };
  writeIndex(idx);
  return true;
});

ipcMain.handle('store-delete', (_e, id) => {
  try { fs.unlinkSync(path.join(BOARDS_DIR(), safeId(id) + '.board')); } catch { /* ignore */ }
  writeIndex(readIndex().filter((m) => m.id !== id));
  return true;
});

/* ---------- ملفات ---------- */
ipcMain.handle('save-file', async (_e, { defaultName, filters, data }) => {
  const { canceled, filePath } = await dialog.showSaveDialog(win, { title: 'حفظ', defaultPath: defaultName, filters });
  if (canceled || !filePath) return { ok: false };
  fs.writeFileSync(filePath, Buffer.from(data));
  return { ok: true, path: filePath };
});

ipcMain.handle('save-files', async (_e, { files }) => {
  const { canceled, filePaths } = await dialog.showOpenDialog(win, {
    title: 'اختار الفولدر اللي هتتحفظ فيه الصور',
    properties: ['openDirectory', 'createDirectory'],
  });
  if (canceled || !filePaths || !filePaths[0]) return { ok: false };
  for (const f of files) fs.writeFileSync(path.join(filePaths[0], f.name), Buffer.from(f.data));
  return { ok: true, path: filePaths[0] };
});

ipcMain.handle('open-file', async (_e, opts = {}) => {
  const { canceled, filePaths } = await dialog.showOpenDialog(win, {
    title: opts.title || 'فتح',
    filters: opts.filters || [{ name: 'ملف سبورة', extensions: ['board', 'json'] }],
    properties: ['openFile'],
  });
  if (canceled || !filePaths || !filePaths[0]) return { ok: false };
  const text = fs.readFileSync(filePaths[0], 'utf8');
  return { ok: true, text, name: path.basename(filePaths[0]).replace(/\.[^.]+$/, '') };
});

// ملف اتفتح بدبل كليك
ipcMain.handle('pending-open', () => {
  const f = pendingOpen;
  pendingOpen = null;
  if (!f) return null;
  try {
    return { text: fs.readFileSync(f, 'utf8'), name: path.basename(f).replace(/\.[^.]+$/, ''), backup: /\.bambackup$/i.test(f) };
  } catch {
    return null;
  }
});

ipcMain.on('set-title', (_e, title) => { if (win) win.setTitle(title); });

/* ---------- نقل بيانات النسخة القديمة (اسمها كان Whiteboard) ---------- */
function migrateOldData() {
  try {
    const now = app.getPath('userData');
    const old = path.join(path.dirname(now), 'Whiteboard');
    const src = path.join(old, 'Local Storage');
    const dst = path.join(now, 'Local Storage');
    if (fs.existsSync(src) && !fs.existsSync(dst)) fs.cpSync(src, dst, { recursive: true });
  } catch { /* ignore */ }
}

/* ---------- نسخة واحدة بس من البرنامج ---------- */
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', (_e, argv) => {
    const f = boardArg(argv);
    if (win) {
      if (win.isMinimized()) win.restore();
      win.focus();
      if (f) { pendingOpen = f; win.webContents.send('open-request'); }
    }
  });
  migrateOldData();
  pendingOpen = boardArg(process.argv);
  app.whenReady().then(createWindow);
  app.on('window-all-closed', () => app.quit());
}
