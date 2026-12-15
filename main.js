// BAM Board — العملية الرئيسية لـ Electron
const { app, BrowserWindow, ipcMain, dialog, Menu, screen, shell } = require('electron');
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
  // شاشة الطلبة: بتفتح على الشاشة التانية (البروجيكتور) بملء الشاشة
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/audience\.html/.test(url)) {
      const displays = screen.getAllDisplays();
      const primary = screen.getPrimaryDisplay();
      const ext = displays.find((d) => d.id !== primary.id);
      const b = (ext || primary).bounds;
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          x: ext ? b.x : b.x + 80, y: ext ? b.y : b.y + 80,
          width: ext ? b.width : 960, height: ext ? b.height : 600,
          fullscreen: !!ext, autoHideMenuBar: true, backgroundColor: '#000000', title: 'BAM Board — شاشة الطلبة',
          icon: path.join(__dirname, 'build', 'icon.png'),
          webPreferences: { contextIsolation: true, nodeIntegration: false },
        },
      };
    }
    // أي رابط لموقع بيفتح في المتصفح
    if (/^https?:/i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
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
  return argv.find((a) => /\.(board|bambackup|pdf)$/i.test(a) && fs.existsSync(a)) || null;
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
  meta = { ...meta, mtime: Date.now() };
  writeAtomic(path.join(BOARDS_DIR(), safeId(meta.id) + '.board'), text);
  const idx = readIndex().filter((m) => m.id !== meta.id);
  idx.push(meta);
  writeIndex(idx);
  pushOne(meta, text);
  return true;
});

ipcMain.handle('store-meta', (_e, meta) => {
  const idx = readIndex();
  const i = idx.findIndex((m) => m.id === meta.id);
  if (i >= 0) idx[i] = { ...idx[i], ...meta, mtime: Date.now() };
  writeIndex(idx);
  if (i >= 0) {
    try { pushOne(idx[i], fs.readFileSync(path.join(BOARDS_DIR(), safeId(meta.id) + '.board'), 'utf8')); } catch { /* ignore */ }
  }
  return true;
});

ipcMain.handle('store-delete', (_e, id) => {
  try { fs.unlinkSync(path.join(BOARDS_DIR(), safeId(id) + '.board')); } catch { /* ignore */ }
  writeIndex(readIndex().filter((m) => m.id !== id));
  removeRemote(id);
  return true;
});

/* ---------- المزامنة مع فولدر Google Drive / OneDrive ---------- */
const SETTINGS_FILE = () => path.join(app.getPath('userData'), 'settings.json');
function readSettings() { try { return JSON.parse(fs.readFileSync(SETTINGS_FILE(), 'utf8')); } catch { return {}; } }
function writeSettings(st) { try { writeAtomic(SETTINGS_FILE(), JSON.stringify(st, null, 2)); } catch { /* ignore */ } }

function syncRoot() {
  const dir = readSettings().syncDir;
  if (!dir || !fs.existsSync(dir)) return null;
  const root = path.join(dir, 'BAM Board');
  try { fs.mkdirSync(root, { recursive: true }); } catch { return null; }
  return root;
}
const readJSON = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };

function pushOne(meta, text) {
  const root = syncRoot();
  if (!root) return;
  try {
    writeAtomic(path.join(root, safeId(meta.id) + '.board'), text);
    writeAtomic(path.join(root, safeId(meta.id) + '.meta.json'), JSON.stringify(meta));
  } catch (err) { console.error('sync push', err); }
}

function removeRemote(id) {
  const root = syncRoot();
  if (!root) return;
  for (const ext of ['.board', '.meta.json']) { try { fs.unlinkSync(path.join(root, safeId(id) + ext)); } catch { /* ignore */ } }
  const tomb = readJSON(path.join(root, 'deleted.json'), {});
  tomb[id] = Date.now();
  try { writeAtomic(path.join(root, 'deleted.json'), JSON.stringify(tomb)); } catch { /* ignore */ }
}

const rev = (m) => (m && (m.mtime || m.updated)) || 0;

function syncNow() {
  const root = syncRoot();
  if (!root) return { ok: false };
  const res = { ok: true, pulled: [], pushed: 0, deleted: [], at: Date.now() };
  const tomb = readJSON(path.join(root, 'deleted.json'), {});
  let idx = readIndex();
  const remote = new Map();
  for (const f of fs.readdirSync(root)) {
    if (!f.endsWith('.meta.json')) continue;
    const m = readJSON(path.join(root, f), null);
    if (m && m.id && fs.existsSync(path.join(root, safeId(m.id) + '.board'))) remote.set(m.id, m);
  }
  // اتحذفت من جهاز تاني
  for (const m of idx.slice()) {
    if (tomb[m.id] && tomb[m.id] >= rev(m) && !remote.has(m.id)) {
      try { fs.unlinkSync(path.join(BOARDS_DIR(), safeId(m.id) + '.board')); } catch { /* ignore */ }
      idx = idx.filter((x) => x.id !== m.id);
      res.deleted.push(m.id);
    }
  }
  // نجيب الأحدث من الفولدر
  for (const [id, m] of remote) {
    const mine = idx.find((x) => x.id === id);
    if (mine && rev(mine) >= rev(m)) continue;
    try {
      const text = fs.readFileSync(path.join(root, safeId(id) + '.board'), 'utf8');
      JSON.parse(text); // نتأكد إن الملف كامل (ممكن يكون لسه بيتنزل)
      writeAtomic(path.join(BOARDS_DIR(), safeId(id) + '.board'), text);
      idx = idx.filter((x) => x.id !== id);
      idx.push(m);
      res.pulled.push(id);
    } catch { /* ملف لسه بيتنزل */ }
  }
  // نرفع اللي عندنا أحدث
  for (const m of idx) {
    if (rev(remote.get(m.id)) >= rev(m)) continue;
    try { pushOne(m, fs.readFileSync(path.join(BOARDS_DIR(), safeId(m.id) + '.board'), 'utf8')); res.pushed++; } catch { /* ignore */ }
  }
  writeIndex(idx);
  const st = readSettings();
  st.lastSync = res.at;
  writeSettings(st);
  return res;
}

// فولدرات Google Drive / OneDrive / Dropbox الموجودة على الجهاز
function syncCandidates() {
  const out = [];
  const add = (name, dir) => { if (dir && fs.existsSync(dir) && !out.some((c) => c.dir === dir)) out.push({ name, dir }); };
  add('OneDrive', process.env.OneDriveConsumer);
  add('OneDrive', process.env.OneDrive);
  add('OneDrive (العمل)', process.env.OneDriveCommercial);
  const home = app.getPath('home');
  add('Google Drive', path.join(home, 'Google Drive'));
  add('Google Drive', path.join(home, 'My Drive'));
  add('Dropbox', path.join(home, 'Dropbox'));
  if (process.platform === 'win32') {
    for (const L of 'DEFGHIJKLMNOPQRSTUVWXYZ') {
      for (const n of ['My Drive', 'ملفاتي', 'Mon Drive', 'Meine Ablage']) add('Google Drive', `${L}:\\${n}`);
    }
  }
  return out;
}

ipcMain.handle('sync-get', () => {
  const st = readSettings();
  return { dir: st.syncDir || null, lastSync: st.lastSync || null, candidates: syncCandidates() };
});
ipcMain.handle('sync-set', async (_e, dir) => {
  if (dir === 'pick') {
    const r = await dialog.showOpenDialog(win, { title: 'اختار فولدر Google Drive أو OneDrive', properties: ['openDirectory', 'createDirectory'] });
    if (r.canceled || !r.filePaths[0]) return { ok: false };
    dir = r.filePaths[0];
  }
  const st = readSettings();
  st.syncDir = dir || null;
  writeSettings(st);
  return { ok: true, dir: st.syncDir, result: dir ? syncNow() : null };
});
ipcMain.handle('sync-now', () => syncNow());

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
  const name0 = path.basename(filePaths[0]).replace(/\.[^.]+$/, '');
  if (opts.binary || /\.pdf$/i.test(filePaths[0])) return { ok: true, pdf: new Uint8Array(fs.readFileSync(filePaths[0])), name: name0 };
  const text = fs.readFileSync(filePaths[0], 'utf8');
  return { ok: true, text, name: path.basename(filePaths[0]).replace(/\.[^.]+$/, '') };
});

// ملف اتفتح بدبل كليك
ipcMain.handle('pending-open', () => {
  const f = pendingOpen;
  pendingOpen = null;
  if (!f) return null;
  try {
    const name = path.basename(f).replace(/\.[^.]+$/, '');
    if (/\.pdf$/i.test(f)) return { pdf: new Uint8Array(fs.readFileSync(f)), name };
    return { text: fs.readFileSync(f, 'utf8'), name, backup: /\.bambackup$/i.test(f) };
  } catch {
    return null;
  }
});

ipcMain.handle('displays', () => screen.getAllDisplays().length);
ipcMain.on('open-url', (_e, url) => { if (/^https?:\/\//i.test(url)) shell.openExternal(url); });

/* ---------- تحويل خط الإيد لكتابة ---------- */
// 1) التعرف اللي في ويندوز نفسه (من غير نت)
const HWR_PS = String.raw`
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.UI.Input.Inking.InkStrokeContainer, Windows.UI.Input.Inking, ContentType = WindowsRuntime]
$null = [Windows.UI.Input.Inking.InkRecognizerContainer, Windows.UI.Input.Inking, ContentType = WindowsRuntime]
$null = [Windows.UI.Input.Inking.InkStrokeBuilder, Windows.UI.Input.Inking, ContentType = WindowsRuntime]
$null = [Windows.Foundation.Point, Windows.Foundation, ContentType = WindowsRuntime]
$asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation${'`'}1' })[0]
function Await($op, [Type]$t) { $task = $asTask.MakeGenericMethod($t).Invoke($null, @($op)); $null = $task.Wait(-1); $task.Result }
$data = [Console]::In.ReadToEnd() | ConvertFrom-Json
$builder = New-Object Windows.UI.Input.Inking.InkStrokeBuilder
$container = New-Object Windows.UI.Input.Inking.InkStrokeContainer
foreach ($s in $data.strokes) {
  $pts = New-Object 'System.Collections.Generic.List[Windows.Foundation.Point]'
  for ($i = 0; $i -lt $s.Count - 1; $i += 2) { $pts.Add((New-Object Windows.Foundation.Point -ArgumentList ([double]$s[$i]), ([double]$s[$i + 1]))) }
  if ($pts.Count -gt 0) { $container.AddStroke($builder.CreateStroke($pts)) }
}
$rc = New-Object Windows.UI.Input.Inking.InkRecognizerContainer
$recs = @($rc.GetRecognizers())
$pick = $recs | Where-Object { $_.Name -match $data.match } | Select-Object -First 1
if ($pick) { $rc.SetDefaultRecognizer($pick) }
$res = Await ($rc.RecognizeAsync($container, [Windows.UI.Input.Inking.InkRecognitionTarget]::All)) ([System.Collections.Generic.IReadOnlyList[Windows.UI.Input.Inking.InkRecognitionResult]])
$words = @($res | ForEach-Object { $_.GetTextCandidates()[0] })
@{ ok = $true; text = ($words -join ' '); used = $(if ($pick) { $pick.Name } else { '' }); recognizers = @($recs | ForEach-Object { $_.Name }) } | ConvertTo-Json -Compress
`;

function hwrWindows(strokes, lang) {
  return new Promise((resolve) => {
    if (process.platform !== 'win32') { resolve({ ok: false, error: 'not-windows' }); return; }
    const { spawn } = require('child_process');
    const script = Buffer.from(HWR_PS, 'utf16le').toString('base64');
    const ps = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', script], { windowsHide: true });
    let out = '', err = '';
    const t = setTimeout(() => { ps.kill(); resolve({ ok: false, error: 'timeout' }); }, 20000);
    ps.stdout.on('data', (d) => (out += d));
    ps.stderr.on('data', (d) => (err += d));
    ps.on('error', (e) => { clearTimeout(t); resolve({ ok: false, error: e.message }); });
    ps.on('close', () => {
      clearTimeout(t);
      try { resolve(JSON.parse(out.trim().split(/\r?\n/).pop())); } catch { resolve({ ok: false, error: (err || out).slice(0, 300) }); }
    });
    const match = lang === 'ar' ? 'Arab|عرب' : 'English|إنجليز|انجليز';
    ps.stdin.end(JSON.stringify({ strokes, match }));
  });
}

// 2) التعرف أونلاين (جوجل) — بيشتغل بس لو المستخدم فعّله
async function hwrOnline(strokes, lang, w, h) {
  try {
    const ink = strokes.map((s) => { const xs = [], ys = []; for (let i = 0; i < s.length - 1; i += 2) { xs.push(Math.round(s[i])); ys.push(Math.round(s[i + 1])); } return [xs, ys]; });
    const r = await fetch('https://inputtools.google.com/request?ime=handwriting&app=mobilesearch&cs=1&oe=UTF-8', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ options: 'enable_pre_space', requests: [{ writing_guide: { writing_area_width: Math.round(w), writing_area_height: Math.round(h) }, ink, language: lang === 'ar' ? 'ar' : 'en' }] }),
    });
    const j = await r.json();
    if (j[0] !== 'SUCCESS') return { ok: false, error: 'online-failed' };
    return { ok: true, text: j[1][0][1][0] || '', candidates: j[1][0][1].slice(0, 5), used: 'online' };
  } catch (e) { return { ok: false, error: 'offline' }; }
}

ipcMain.handle('hwr', async (_e, { strokes, lang, online, w, h }) => {
  const win1 = await hwrWindows(strokes, lang);
  if (win1.ok && win1.text && win1.text.trim()) return win1;
  if (online) {
    const r = await hwrOnline(strokes, lang, w, h);
    if (r.ok) return r;
    return { ...r, winError: win1.error || 'empty' };
  }
  return { ok: false, error: win1.error || 'empty', recognizers: win1.recognizers };
});

/* ---------- مشاركة الشرح بكود QR (على نفس الواي فاي) ---------- */
let shareSrv = null;
const shared = { token: '', name: '', bytes: null };
function lanAddresses() {
  const os = require('os');
  const out = [];
  for (const [name, list] of Object.entries(os.networkInterfaces())) {
    for (const a of list || []) if (a.family === 'IPv4' && !a.internal && !/^169\.254/.test(a.address)) out.push({ name, address: a.address });
  }
  // نقدّم الواي فاي والشبكات المنزلية
  return out.sort((a, b) => (/^192\.168/.test(b.address) - /^192\.168/.test(a.address)) || (/wi-?fi|wlan/i.test(b.name) - /wi-?fi|wlan/i.test(a.name)));
}
ipcMain.handle('share-start', async (_e, { name, bytes }) => {
  shared.token = require('crypto').randomBytes(6).toString('hex');
  shared.name = name;
  shared.bytes = Buffer.from(bytes);
  if (!shareSrv) {
    const http = require('http');
    shareSrv = http.createServer((req, res) => {
      const u = decodeURIComponent(req.url || '');
      if (!shared.bytes || !u.startsWith('/' + shared.token)) { res.writeHead(404); res.end('Not found'); return; }
      if (u.endsWith('.pdf')) {
        res.writeHead(200, { 'Content-Type': 'application/pdf', 'Content-Length': shared.bytes.length, 'Content-Disposition': `inline; filename*=UTF-8''${encodeURIComponent(shared.name)}.pdf` });
        res.end(shared.bytes);
        return;
      }
      const link = `/${shared.token}/${encodeURIComponent(shared.name)}.pdf`;
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(`<!doctype html><html lang="ar" dir="rtl"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${shared.name.replace(/[<>&]/g, '')}</title><body style="font-family:system-ui;background:#16112b;color:#fff;text-align:center;padding:40px 20px"><h2>BAM Board</h2><p>${shared.name.replace(/[<>&]/g, '')}</p><a href="${link}" style="display:inline-block;margin-top:20px;padding:14px 26px;border-radius:14px;background:#b59cff;color:#16112b;font-weight:700;text-decoration:none">تحميل الشرح PDF</a></body></html>`);
    });
    await new Promise((r) => shareSrv.listen(0, '0.0.0.0', r));
  }
  const port = shareSrv.address().port;
  return { ok: true, urls: lanAddresses().map((a) => `http://${a.address}:${port}/${shared.token}`) };
});
ipcMain.handle('share-stop', () => {
  shared.bytes = null; shared.token = '';
  if (shareSrv) { shareSrv.close(); shareSrv = null; }
  return true;
});

ipcMain.on('set-title', (_e, title) => { if (win) win.setTitle(title); });

/* ---------- التحديث التلقائي (من GitHub Releases) ---------- */
let updater = null;
function setupUpdater() {
  // النسخة المحمولة ما بتتحدّثش لوحدها
  if (!app.isPackaged || process.env.PORTABLE_EXECUTABLE_DIR) return;
  try {
    ({ autoUpdater: updater } = require('electron-updater'));
  } catch { return; }
  updater.autoDownload = true;
  updater.autoInstallOnAppQuit = true;
  updater.on('update-downloaded', (info) => { if (win) win.webContents.send('update-ready', { version: info.version }); });
  updater.on('error', (err) => console.error('update', err && err.message));
  const check = () => updater.checkForUpdates().catch(() => {});
  setTimeout(check, 8000);
  setInterval(check, 4 * 60 * 60 * 1000);
}
ipcMain.on('update-install', () => {
  if (!updater) return;
  quitting = true;
  updater.quitAndInstall(true, true);
});
ipcMain.handle('app-version', () => app.getVersion());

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
  app.whenReady().then(() => {
    // نسمح بالمايك للتسجيل
    const { session } = require('electron');
    session.defaultSession.setPermissionRequestHandler((_wc, perm, cb) => cb(['media', 'microphone', 'audioCapture', 'fullscreen', 'clipboard-read', 'clipboard-sanitized-write'].includes(perm)));
    createWindow();
    setupUpdater();
  });
  app.on('window-all-closed', () => app.quit());
}
