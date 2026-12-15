'use strict';
/* =========================================================
   السبورة البيضاء — منطق التطبيق
   كل الرسومات محفوظة كأشكال (vector) فتُعاد رسمها بأي دقة
   ========================================================= */

const $ = (s) => document.querySelector(s);
const $$ = (s) => Array.from(document.querySelectorAll(s));

const PAGE_SIZES = { portrait: [1000, 1414], landscape: [1414, 1000] }; // نسبة A4
const UNITS_PER_CM = 1000 / 21; // عرض A4 = 21 سم
const COLORS = ['#1a1a1a', '#ffffff', '#6b7280', '#dc2626', '#ea580c',
  '#f59e0b', '#facc15', '#16a34a', '#0d9488', '#0ea5e9',
  '#2563eb', '#7c3aed', '#db2777', '#92400e', '#065f46'];
const DARK_PAPERS = ['green', 'black'];
const AUTOSAVE_KEY = 'wb-autosave-v1';

const S = {
  tool: 'pen', shape: 'line', color: '#1a1a1a', size: 4, fill: false, dash: false,
  mode: 'continuous', zoom: 1, pages: [], cur: 0, name: 'سبورة جديدة',
  undo: [], redo: [],
};
let uid = 1;
const dom = new Map(); // page.id -> عناصر الصفحة

const host = $('#pagesHost');
const viewport = $('#viewport');

/* ---------------- أدوات مساعدة ---------------- */
const r1 = (v) => Math.round(v * 10) / 10;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dims = (p) => PAGE_SIZES[p.orient] || PAGE_SIZES.portrait;
const pageIndex = (p) => S.pages.indexOf(p);
const curPage = () => S.pages[S.cur];
const isRTL = (s) => /[֐-ࣿיִ-ﻼ]/.test(s);
const sanitize = (s) => (s || '').replace(/[\\/:*?"<>|]+/g, '-').trim();

function toast(msg, ms = 2200) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.remove('hidden');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.add('hidden'), ms);
}

function confirmDialog(text, yesLabel = 'نعم') {
  return new Promise((resolve) => {
    $('#confirmText').textContent = text;
    $('#confirmYes').textContent = yesLabel;
    $('#confirmModal').classList.remove('hidden');
    const done = (v) => {
      $('#confirmModal').classList.add('hidden');
      $('#confirmYes').onclick = $('#confirmNo').onclick = null;
      resolve(v);
    };
    $('#confirmYes').onclick = () => done(true);
    $('#confirmNo').onclick = () => done(false);
  });
}

function newPage(o = {}) {
  const ref = curPage();
  return {
    id: uid++,
    name: o.name || '',
    paper: o.paper || (ref ? ref.paper : 'plain'),
    orient: o.orient || (ref ? ref.orient : 'portrait'),
    objects: o.objects || [],
  };
}

/* =========================================================
   الرسم على الـ canvas
   ========================================================= */

function drawPaper(ctx, paper, w, h) {
  const bgColor = paper === 'green' ? '#1f4a37' : paper === 'black' ? '#1c1f24' : '#ffffff';
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, w, h);
  ctx.save();
  if (paper === 'lined') {
    ctx.strokeStyle = '#b9d0ee';
    ctx.lineWidth = 1.3;
    for (let y = 120; y < h - 30; y += 40) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }
    ctx.strokeStyle = '#f2a3a3'; // هامش أحمر على اليمين (كراسة عربي)
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(w - 80, 0); ctx.lineTo(w - 80, h); ctx.stroke();
  } else if (paper === 'grid') {
    ctx.strokeStyle = '#d5dde9';
    ctx.lineWidth = 1;
    gridLines(ctx, w, h, 32);
  } else if (paper === 'graph') {
    ctx.strokeStyle = '#e6ecf4';
    ctx.lineWidth = 0.8;
    gridLines(ctx, w, h, 10);
    ctx.strokeStyle = '#b8c8dc';
    ctx.lineWidth = 1.2;
    gridLines(ctx, w, h, 50);
  } else if (paper === 'dots') {
    ctx.fillStyle = '#aab6c6';
    for (let y = 28; y < h; y += 28)
      for (let x = 28; x < w; x += 28) {
        ctx.beginPath(); ctx.arc(x, y, 1.7, 0, Math.PI * 2); ctx.fill();
      }
  } else if (paper === 'green' || paper === 'black') {
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 14;
    ctx.strokeRect(7, 7, w - 14, h - 14);
  }
  ctx.restore();
}

function gridLines(ctx, w, h, step) {
  ctx.beginPath();
  for (let x = step; x < w; x += step) { ctx.moveTo(x, 0); ctx.lineTo(x, h); }
  for (let y = step; y < h; y += step) { ctx.moveTo(0, y); ctx.lineTo(w, y); }
  ctx.stroke();
}

function strokeWidth(o) {
  switch (o.tool) {
    case 'highlighter': return o.size * 2.5 + 10;
    case 'eraser': return o.size * 2.5 + 12;
    case 'brush': return o.size * 2 + 4;
    default: return o.size;
  }
}

function drawObj(ctx, o) {
  if (o.type === 'stroke') drawStroke(ctx, o);
  else if (o.type === 'shape') drawShape(ctx, o);
  else if (o.type === 'text') drawText(ctx, o);
}

function drawStroke(ctx, o) {
  const pts = o.pts;
  if (!pts || !pts.length) return;
  const w = strokeWidth(o);
  ctx.save();
  if (o.tool === 'eraser') {
    ctx.globalCompositeOperation = 'destination-out';
    ctx.strokeStyle = ctx.fillStyle = '#000';
  } else {
    ctx.strokeStyle = ctx.fillStyle = o.color;
  }
  if (o.tool === 'highlighter') ctx.globalAlpha = 0.35;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const tiny = pts.every((p) => Math.abs(p[0] - pts[0][0]) < 0.5 && Math.abs(p[1] - pts[0][1]) < 0.5);
  if (tiny) {
    ctx.beginPath();
    ctx.arc(pts[0][0], pts[0][1], w / 2, 0, Math.PI * 2);
    ctx.fill();
  } else if (o.tool === 'brush') {
    drawNib(ctx, pts, w, o.pr);
  } else if (o.pr && o.tool === 'pen') {
    drawPressure(ctx, pts, w);
  } else {
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length - 1; i++) {
      const mx = (pts[i][0] + pts[i + 1][0]) / 2, my = (pts[i][1] + pts[i + 1][1]) / 2;
      ctx.quadraticCurveTo(pts[i][0], pts[i][1], mx, my);
    }
    const l = pts[pts.length - 1];
    ctx.lineTo(l[0], l[1]);
    ctx.stroke();
  }
  ctx.restore();
}

// قلم بضغط (لأقلام التابلت): كل جزء بسُمك مختلف
function drawPressure(ctx, pts, w) {
  const width = (p) => w * (0.25 + 1.5 * p);
  let px = pts[0][0], py = pts[0][1];
  for (let i = 1; i < pts.length; i++) {
    const nx = i < pts.length - 1 ? (pts[i][0] + pts[i + 1][0]) / 2 : pts[i][0];
    const ny = i < pts.length - 1 ? (pts[i][1] + pts[i + 1][1]) / 2 : pts[i][1];
    ctx.lineWidth = width(pts[i][2]);
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.quadraticCurveTo(pts[i][0], pts[i][1], nx, ny);
    ctx.stroke();
    px = nx; py = ny;
  }
}

// تنعيم النقاط (منحنيات تربيعية) وأخذ عينات كثيفة منها
function smoothSample(pts) {
  if (pts.length < 3) return pts;
  const out = [pts[0]];
  let px = pts[0][0], py = pts[0][1], pp = pts[0][2];
  for (let i = 1; i < pts.length; i++) {
    const last = i === pts.length - 1;
    const nx = last ? pts[i][0] : (pts[i][0] + pts[i + 1][0]) / 2;
    const ny = last ? pts[i][1] : (pts[i][1] + pts[i + 1][1]) / 2;
    const np = pts[i][2];
    const cx = pts[i][0], cy = pts[i][1];
    const len = Math.hypot(cx - px, cy - py) + Math.hypot(nx - cx, ny - cy);
    const steps = Math.max(1, Math.ceil(len / 2));
    for (let s = 1; s <= steps; s++) {
      const t = s / steps, u = 1 - t;
      out.push([u * u * px + 2 * u * t * cx + t * t * nx, u * u * py + 2 * u * t * cy + t * t * ny, pp + (np - pp) * t]);
    }
    px = nx; py = ny; pp = np;
  }
  return out;
}

// ريشة خط (سن مائل 45 درجة) — سُمك يتغير حسب اتجاه الحركة
function drawNib(ctx, raw, w, pressure) {
  const pts = smoothSample(raw);
  const ang = -Math.PI / 4;
  const ux = Math.cos(ang) / 2, uy = Math.sin(ang) / 2;
  // نجمع كل الأجزاء في مسار واحد بنفس اتجاه الدوران حتى لا تظهر فواصل بينها
  ctx.beginPath();
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    const wa = pressure ? w * (0.3 + 1.4 * a[2]) : w;
    const wb = pressure ? w * (0.3 + 1.4 * b[2]) : w;
    let q = [
      [a[0] + ux * wa, a[1] + uy * wa], [b[0] + ux * wb, b[1] + uy * wb],
      [b[0] - ux * wb, b[1] - uy * wb], [a[0] - ux * wa, a[1] - uy * wa],
    ];
    let area = 0;
    for (let k = 0; k < 4; k++) { const m = q[k], n = q[(k + 1) % 4]; area += m[0] * n[1] - n[0] * m[1]; }
    if (area < 0) q = q.reverse();
    ctx.moveTo(q[0][0], q[0][1]);
    for (let k = 1; k < 4; k++) ctx.lineTo(q[k][0], q[k][1]);
    ctx.closePath();
  }
  ctx.fill('nonzero');
  // خط رفيع في المنتصف حتى لا يختفي الخط في اتجاه السن
  ctx.lineWidth = Math.max(1, w * 0.14);
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (const p of pts) ctx.lineTo(p[0], p[1]);
  ctx.stroke();
}

function arrowHead(ctx, x1, y1, x2, y2, size) {
  const len = Math.max(12, size * 4);
  const a = Math.atan2(y2 - y1, x2 - x1);
  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - len * Math.cos(a - 0.45), y2 - len * Math.sin(a - 0.45));
  ctx.lineTo(x2 - len * Math.cos(a + 0.45), y2 - len * Math.sin(a + 0.45));
  ctx.closePath();
  ctx.save();
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;
  ctx.fill();
  ctx.restore();
}

function regularPoly(cx, cy, rx, ry, n, rot) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const t = rot + (i * 2 * Math.PI) / n;
    pts.push([cx + rx * Math.cos(t), cy + ry * Math.sin(t)]);
  }
  return pts;
}

function shapePoints(o) {
  const { x1, y1, x2, y2 } = o;
  const l = Math.min(x1, x2), r = Math.max(x1, x2), t = Math.min(y1, y2), b = Math.max(y1, y2);
  const w = r - l, h = b - t, cx = (l + r) / 2, cy = (t + b) / 2;
  switch (o.shape) {
    case 'rect': case 'square': return [[l, t], [r, t], [r, b], [l, b]];
    case 'triangle': return [[cx, t], [r, b], [l, b]];
    case 'rtriangle': return [[x1, y1], [x1, y2], [x2, y2]];
    case 'diamond': return [[cx, t], [r, cy], [cx, b], [l, cy]];
    case 'pentagon': return regularPoly(cx, cy, w / 2, h / 2, 5, -Math.PI / 2);
    case 'hexagon': return regularPoly(cx, cy, w / 2, h / 2, 6, 0);
    case 'parallelogram': return [[l + w * 0.25, t], [r, t], [r - w * 0.25, b], [l, b]];
    case 'trapezoid': return [[l + w * 0.2, t], [r - w * 0.2, t], [r, b], [l, b]];
    case 'star': {
      const pts = [];
      for (let i = 0; i < 10; i++) {
        const k = i % 2 ? 0.4 : 1;
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        pts.push([cx + (w / 2) * k * Math.cos(a), cy + (h / 2) * k * Math.sin(a)]);
      }
      return pts;
    }
  }
  return null;
}

function drawShape(ctx, o) {
  const { x1, y1, x2, y2 } = o;
  ctx.save();
  ctx.strokeStyle = ctx.fillStyle = o.color;
  ctx.lineWidth = o.size;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if (o.dash) ctx.setLineDash([o.size * 3 + 6, o.size * 2 + 6]);

  const fillAndStroke = () => {
    if (o.fill) {
      ctx.save(); ctx.globalAlpha = 0.28; ctx.fill(); ctx.restore();
    }
    ctx.stroke();
  };

  if (o.shape === 'line' || o.shape === 'arrow' || o.shape === 'darrow') {
    const head = Math.max(12, o.size * 4) * 0.7;
    const a = Math.atan2(y2 - y1, x2 - x1);
    let sx = x1, sy = y1, ex = x2, ey = y2;
    if (o.shape !== 'line') { ex -= head * Math.cos(a); ey -= head * Math.sin(a); }
    if (o.shape === 'darrow') { sx += head * Math.cos(a); sy += head * Math.sin(a); }
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); ctx.stroke();
    if (o.shape !== 'line') arrowHead(ctx, x1, y1, x2, y2, o.size);
    if (o.shape === 'darrow') arrowHead(ctx, x2, y2, x1, y1, o.size);
  } else if (o.shape === 'ellipse') {
    ctx.beginPath();
    ctx.ellipse((x1 + x2) / 2, (y1 + y2) / 2, Math.abs(x2 - x1) / 2, Math.abs(y2 - y1) / 2, 0, 0, Math.PI * 2);
    fillAndStroke();
  } else if (o.shape === 'circle') {
    const rad = Math.hypot(x2 - x1, y2 - y1);
    ctx.beginPath(); ctx.arc(x1, y1, rad, 0, Math.PI * 2);
    fillAndStroke();
    ctx.beginPath(); ctx.arc(x1, y1, Math.max(1.5, o.size * 0.6), 0, Math.PI * 2); ctx.fill(); // مركز الدائرة
  } else if (o.shape === 'axes') {
    const l = Math.min(x1, x2), r = Math.max(x1, x2), t = Math.min(y1, y2), b = Math.max(y1, y2);
    const cx = (l + r) / 2, cy = (t + b) / 2;
    ctx.beginPath(); ctx.moveTo(l, cy); ctx.lineTo(r, cy); ctx.moveTo(cx, b); ctx.lineTo(cx, t); ctx.stroke();
    arrowHead(ctx, l, cy, r, cy, o.size);
    arrowHead(ctx, cx, b, cx, t, o.size);
    ctx.setLineDash([]);
    ctx.lineWidth = Math.max(1, o.size * 0.6);
    const step = 25, tk = 5 + o.size;
    ctx.beginPath();
    for (let x = cx + step; x < r - step * 0.8; x += step) { ctx.moveTo(x, cy - tk); ctx.lineTo(x, cy + tk); }
    for (let x = cx - step; x > l + step * 0.3; x -= step) { ctx.moveTo(x, cy - tk); ctx.lineTo(x, cy + tk); }
    for (let y = cy - step; y > t + step * 0.8; y -= step) { ctx.moveTo(cx - tk, y); ctx.lineTo(cx + tk, y); }
    for (let y = cy + step; y < b - step * 0.3; y += step) { ctx.moveTo(cx - tk, y); ctx.lineTo(cx + tk, y); }
    ctx.stroke();
  } else {
    const pts = shapePoints(o);
    if (pts) {
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.closePath();
      fillAndStroke();
    }
  }
  ctx.restore();
}

const FONT = '"Segoe UI", Tahoma, Arial, sans-serif';
function drawText(ctx, o) {
  ctx.save();
  ctx.font = `${o.fs}px ${FONT}`;
  ctx.fillStyle = o.color;
  ctx.textBaseline = 'top';
  const lines = o.text.split('\n');
  const rtl = isRTL(o.text);
  const maxW = Math.max(...lines.map((l) => ctx.measureText(l).width));
  ctx.direction = rtl ? 'rtl' : 'ltr';
  ctx.textAlign = rtl ? 'right' : 'left';
  const x = rtl ? o.x : o.x - maxW;
  lines.forEach((line, i) => ctx.fillText(line, x, o.y + o.fs * 0.125 + i * o.fs * 1.25));
  ctx.restore();
}

/* =========================================================
   الصفحات في الواجهة
   ========================================================= */

function resFactor() {
  return Math.min(S.zoom * (window.devicePixelRatio || 1), 2.5);
}

function createPageDom(p) {
  const wrap = document.createElement('div');
  wrap.className = 'page';
  const bg = document.createElement('canvas');
  const ink = document.createElement('canvas');
  const live = document.createElement('canvas');
  live.className = 'live';
  const label = document.createElement('div');
  label.className = 'page-label';
  wrap.append(bg, ink, live, label);
  live.addEventListener('pointerdown', (e) => onDown(e, p));
  live.addEventListener('pointermove', (e) => onMove(e, p));
  live.addEventListener('pointerup', (e) => onUp(e, p));
  live.addEventListener('pointercancel', (e) => onUp(e, p));
  live.addEventListener('pointerleave', () => { if (!drawing) clearLive(p); });
  live.addEventListener('contextmenu', (e) => e.preventDefault());
  const d = { wrap, bg, ink, live, label, active: false, res: 0 };
  dom.set(p.id, d);
  return d;
}

// يبني ترتيب الصفحات في الواجهة ويحدّث أحجامها
function layout(animate) {
  const ids = new Set(S.pages.map((p) => p.id));
  for (const [id, d] of dom) if (!ids.has(id)) { d.wrap.remove(); dom.delete(id); }
  S.pages.forEach((p, i) => {
    const d = dom.get(p.id) || createPageDom(p);
    if (host.children[i] !== d.wrap) host.insertBefore(d.wrap, host.children[i] || null);
    const [w, h] = dims(p);
    d.wrap.style.width = w * S.zoom + 'px';
    d.wrap.style.height = h * S.zoom + 'px';
    d.wrap.style.display = S.mode === 'flip' && i !== S.cur ? 'none' : '';
    d.label.textContent = `صفحة ${i + 1}` + (p.name ? ` — ${p.name}` : '');
    if (d.res && d.res !== resFactor()) d.active = false;
  });
  host.classList.toggle('flip', S.mode === 'flip');
  if (animate && S.mode === 'flip') {
    const d = dom.get(curPage().id);
    d.wrap.classList.remove('flip-anim');
    void d.wrap.offsetWidth;
    d.wrap.classList.add('flip-anim');
  }
  refreshVisibility();
  updatePageUI();
  updateCursor();
}

// نجهّز الـ canvas للصفحات القريبة من الشاشة فقط (لتوفير الذاكرة)
function refreshVisibility() {
  const vr = host.getBoundingClientRect();
  S.pages.forEach((p, i) => {
    const d = dom.get(p.id);
    if (!d) return;
    let near = false;
    if (!(S.mode === 'flip' && i !== S.cur)) {
      const r = d.wrap.getBoundingClientRect();
      near = r.bottom > vr.top - vr.height && r.top < vr.bottom + vr.height;
    }
    if (near && !d.active) activate(p, d);
    else if (!near && d.active) deactivate(d);
  });
}

function activate(p, d) {
  const res = resFactor();
  const [w, h] = dims(p);
  for (const c of [d.bg, d.ink, d.live]) {
    c.width = Math.round(w * res);
    c.height = Math.round(h * res);
  }
  d.res = res;
  d.active = true;
  renderBg(p);
  renderInk(p);
}

function deactivate(d) {
  for (const c of [d.bg, d.ink, d.live]) { c.width = 1; c.height = 1; }
  d.active = false;
  d.res = 0;
}

function ctxFor(canvas, d) {
  const ctx = canvas.getContext('2d');
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(d.res, 0, 0, d.res, 0, 0);
  return ctx;
}

function renderBg(p) {
  const d = dom.get(p.id);
  if (!d || !d.active) return;
  const [w, h] = dims(p);
  drawPaper(ctxFor(d.bg, d), p.paper, w, h);
}

function renderInk(p, extra) {
  const d = dom.get(p.id);
  if (!d || !d.active) return;
  const ctx = ctxFor(d.ink, d);
  for (const o of p.objects) drawObj(ctx, o);
  if (extra) drawObj(ctx, extra);
}

function clearLive(p) {
  const d = dom.get(p.id);
  if (d && d.active) ctxFor(d.live, d);
}

function updatePageUI() {
  const p = curPage();
  $('#pageInfo').textContent = `${S.cur + 1} / ${S.pages.length}`;
  if (document.activeElement !== $('#pageName')) $('#pageName').value = p.name;
  $('#paperSel').value = p.paper;
  $('#sizeSel').value = p.orient;
  $('#prevBtn').disabled = S.cur === 0;
  $('#nextBtn').disabled = S.cur === S.pages.length - 1;
  S.pages.forEach((pg, i) => {
    const d = dom.get(pg.id);
    if (d) d.wrap.classList.toggle('current', i === S.cur && S.pages.length > 1 && S.mode === 'continuous');
  });
}

function goToPage(i, smooth = true) {
  i = clamp(i, 0, S.pages.length - 1);
  const changed = i !== S.cur;
  S.cur = i;
  if (S.mode === 'flip') {
    layout(changed);
    host.scrollTop = 0;
  } else {
    const d = dom.get(curPage().id);
    scrollLockUntil = performance.now() + (smooth ? 700 : 100);
    host.scrollTo({ top: d.wrap.offsetTop - 34, behavior: smooth ? 'smooth' : 'auto' });
    updatePageUI();
  }
}

let scrollLockUntil = 0;
function syncCurrentFromScroll() {
  if (S.mode !== 'continuous' || drawing || performance.now() < scrollLockUntil) return;
  const vr = host.getBoundingClientRect();
  const mid = vr.top + vr.height / 2;
  let best = S.cur, bestDist = Infinity;
  S.pages.forEach((p, i) => {
    const r = dom.get(p.id).wrap.getBoundingClientRect();
    const dist = mid < r.top ? r.top - mid : mid > r.bottom ? mid - r.bottom : 0;
    if (dist < bestDist) { bestDist = dist; best = i; }
  });
  if (best !== S.cur) { S.cur = best; updatePageUI(); }
}

let scrollRaf = 0;
host.addEventListener('scroll', () => {
  if (scrollRaf) return;
  scrollRaf = requestAnimationFrame(() => {
    scrollRaf = 0;
    refreshVisibility();
    syncCurrentFromScroll();
    if (textEdit) commitText();
  });
});
window.addEventListener('resize', () => refreshVisibility());

/* =========================================================
   التكبير
   ========================================================= */

function setZoom(z, keepCenter = true) {
  z = clamp(Math.round(z * 100) / 100, 0.25, 4);
  const ratioY = host.scrollHeight ? (host.scrollTop + host.clientHeight / 2) / host.scrollHeight : 0;
  S.zoom = z;
  layout();
  if (keepCenter) host.scrollTop = ratioY * host.scrollHeight - host.clientHeight / 2;
  $('#zoomLabel').textContent = Math.round(z * 100) + '%';
  drawRuler();
  refreshVisibility();
}

function fitZoom() {
  const maxW = Math.max(...S.pages.map((p) => dims(p)[0]));
  let z = (host.clientWidth - 70) / maxW;
  if (S.mode === 'flip') z = Math.min(z, (host.clientHeight - 80) / dims(curPage())[1]);
  setZoom(Math.min(z, 2), false);
  if (S.mode === 'continuous') goToPage(S.cur, false);
}

host.addEventListener('wheel', (e) => {
  if (e.ctrlKey) {
    e.preventDefault();
    setZoom(S.zoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1));
  } else if (S.mode === 'flip' && host.scrollHeight <= host.clientHeight + 2) {
    // في وضع التقليب: عجلة الماوس تقلب الصفحات
    if (wheelLock) return;
    wheelLock = true;
    setTimeout(() => (wheelLock = false), 350);
    goToPage(S.cur + (e.deltaY > 0 ? 1 : -1));
  }
}, { passive: false });
let wheelLock = false;

/* =========================================================
   الرسم بالماوس / القلم / اللمس
   ========================================================= */

let drawing = null; // { p, obj, snap }
let liveRaf = 0;

function clientToPage(cx, cy, p) {
  const d = dom.get(p.id);
  const r = d.live.getBoundingClientRect();
  const [w, h] = dims(p);
  return [(cx - r.left) / r.width * w, (cy - r.top) / r.height * h];
}

function pageScale(p) {
  const d = dom.get(p.id);
  return d.live.getBoundingClientRect().width / dims(p)[0];
}

function onDown(e, p) {
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  if (textEdit) { commitText(); return; }
  e.preventDefault();
  const i = pageIndex(p);
  if (i !== S.cur) { S.cur = i; updatePageUI(); }

  // زر الممحاة في أقلام التابلت
  const tool = (e.buttons & 32) ? 'eraser' : S.tool;

  if (tool === 'text') { openText(e, p); return; }

  e.target.setPointerCapture(e.pointerId);
  const [x, y] = clientToPage(e.clientX, e.clientY, p);

  if (tool === 'shape') {
    drawing = { p, obj: { type: 'shape', shape: S.shape, color: S.color, size: S.size, fill: S.fill, dash: S.dash, x1: r1(x), y1: r1(y), x2: r1(x), y2: r1(y) } };
  } else {
    const obj = { type: 'stroke', tool, color: S.color, size: S.size, pr: e.pointerType === 'pen', pts: [] };
    drawing = { p, obj, snap: rulerSnapStart(e.clientX, e.clientY) };
    addPoint(e, p);
  }
  scheduleLive();
}

function addPoint(ev, p) {
  const o = drawing.obj;
  let cx = ev.clientX, cy = ev.clientY;
  if (drawing.snap) [cx, cy] = rulerSnap(cx, cy, drawing.snap, strokeWidth(o) / 2 * pageScale(p));
  const [x, y] = clientToPage(cx, cy, p);
  const last = o.pts[o.pts.length - 1];
  if (last && Math.abs(last[0] - x) < 0.6 && Math.abs(last[1] - y) < 0.6) return;
  const pr = ev.pointerType === 'pen' ? Math.round((ev.pressure || 0.5) * 100) / 100 : 0.5;
  o.pts.push([r1(x), r1(y), pr]);
}

function onMove(e, p) {
  if (!drawing) {
    if (S.tool === 'eraser' || (e.buttons & 32)) showEraserCursor(e, p);
    return;
  }
  if (drawing.p !== p) return;
  const o = drawing.obj;
  if (o.type === 'stroke') {
    const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
    for (const ev of (evs.length ? evs : [e])) addPoint(ev, p);
  } else {
    const [x, y] = clientToPage(e.clientX, e.clientY, p);
    constrainShape(o, x, y, e.shiftKey);
  }
  drawing.hover = e;
  scheduleLive();
}

function constrainShape(o, x, y, shift) {
  let dx = x - o.x1, dy = y - o.y1;
  if (['line', 'arrow', 'darrow'].includes(o.shape)) {
    if (shift) {
      const a = Math.round(Math.atan2(dy, dx) / (Math.PI / 12)) * (Math.PI / 12);
      const len = Math.hypot(dx, dy);
      dx = len * Math.cos(a); dy = len * Math.sin(a);
    }
  } else if (o.shape !== 'circle' && (shift || o.shape === 'square')) {
    const m = Math.max(Math.abs(dx), Math.abs(dy));
    dx = Math.sign(dx || 1) * m; dy = Math.sign(dy || 1) * m;
  }
  o.x2 = r1(o.x1 + dx); o.y2 = r1(o.y1 + dy);
}

function onUp(e, p) {
  if (!drawing || drawing.p !== p) return;
  const o = drawing.obj;
  drawing = null;
  let keep = true;
  if (o.type === 'shape') keep = Math.hypot(o.x2 - o.x1, o.y2 - o.y1) > 2;
  if (keep) {
    p.objects.push(o);
    pushUndo({ t: 'add', pid: p.id, obj: o });
  }
  renderInk(p);
  clearLive(p);
  if (S.tool === 'eraser') showEraserCursor(e, p);
}

function scheduleLive() {
  if (liveRaf) return;
  liveRaf = requestAnimationFrame(() => {
    liveRaf = 0;
    if (!drawing) return;
    const { p, obj } = drawing;
    const d = dom.get(p.id);
    if (!d.active) return;
    const ctx = ctxFor(d.live, d);
    if (obj.tool === 'eraser') {
      renderInk(p, obj);
      if (drawing.hover) drawEraserRing(ctx, drawing.hover, p);
    } else {
      drawObj(ctx, obj);
    }
  });
}

function showEraserCursor(e, p) {
  const d = dom.get(p.id);
  if (!d.active) return;
  const ctx = ctxFor(d.live, d);
  drawEraserRing(ctx, e, p);
}

function drawEraserRing(ctx, e, p) {
  const [x, y] = clientToPage(e.clientX, e.clientY, p);
  const rad = strokeWidth({ tool: 'eraser', size: S.size }) / 2;
  ctx.save();
  ctx.lineWidth = 1.2 / S.zoom;
  ctx.strokeStyle = '#64748b';
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.restore();
}

/* ---------------- النص ---------------- */
let textEdit = null;
const ta = $('#textEditor');
const measureCtx = document.createElement('canvas').getContext('2d');

function openText(e, p) {
  const scale = pageScale(p);
  const fs = 14 + S.size * 3;
  const [x, y] = clientToPage(e.clientX, e.clientY, p);
  textEdit = { p, x: r1(x), y: r1(y), fs, color: S.color, anchorX: e.clientX, fsPx: fs * scale };
  ta.value = '';
  ta.style.fontSize = textEdit.fsPx + 'px';
  ta.style.color = S.color;
  ta.style.top = e.clientY + 'px';
  ta.classList.remove('hidden');
  sizeTextEditor();
  ta.focus();
  setTimeout(() => ta.focus(), 0);
}

function sizeTextEditor() {
  if (!textEdit) return;
  measureCtx.font = `${textEdit.fsPx}px ${FONT}`;
  const lines = ta.value.split('\n');
  const w = Math.max(80, ...lines.map((l) => measureCtx.measureText(l).width)) + textEdit.fsPx * 0.6;
  ta.style.width = w + 'px';
  ta.style.left = (textEdit.anchorX - w) + 'px';
  ta.style.height = lines.length * textEdit.fsPx * 1.25 + 6 + 'px';
}

function commitText() {
  if (!textEdit) return;
  const t = textEdit;
  textEdit = null;
  const text = ta.value.replace(/\s+$/, '');
  ta.classList.add('hidden');
  if (!text) return;
  const o = { type: 'text', x: t.x, y: t.y, text, color: t.color, fs: t.fs };
  t.p.objects.push(o);
  pushUndo({ t: 'add', pid: t.p.id, obj: o });
  renderInk(t.p);
}

ta.addEventListener('input', sizeTextEditor);
ta.addEventListener('blur', commitText);
ta.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' || (e.key === 'Enter' && e.ctrlKey)) { e.preventDefault(); ta.blur(); }
});

/* =========================================================
   التراجع والإعادة + الحفظ التلقائي
   ========================================================= */

function findPage(id) { return S.pages.find((p) => p.id === id); }

function pushUndo(a) {
  S.undo.push(a);
  if (S.undo.length > 500) S.undo.shift();
  S.redo = [];
  changed();
}

function applyAction(a, reverse) {
  const p = findPage(a.pid);
  if (!p) return;
  if (a.t === 'add') {
    if (reverse) { const k = p.objects.lastIndexOf(a.obj); if (k >= 0) p.objects.splice(k, 1); }
    else p.objects.push(a.obj);
  } else if (a.t === 'clear') {
    p.objects = reverse ? a.objs.slice() : [];
  }
  renderInk(p);
  const i = pageIndex(p);
  if (i !== S.cur) goToPage(i);
}

function undo() {
  const a = S.undo.pop();
  if (!a) return;
  applyAction(a, true);
  S.redo.push(a);
  changed();
}

function redo() {
  const a = S.redo.pop();
  if (!a) return;
  applyAction(a, false);
  S.undo.push(a);
  changed();
}

let saveTimer = 0;
function changed() {
  $('[data-action=undo]').disabled = !S.undo.length;
  $('[data-action=redo]').disabled = !S.redo.length;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(autosave, 700);
}

function serialize() {
  return {
    app: 'whiteboard', v: 1, name: S.name, mode: S.mode,
    pages: S.pages.map((p) => ({ name: p.name, paper: p.paper, orient: p.orient, objects: p.objects })),
  };
}

let autosaveWarned = false;
function autosave() {
  try {
    localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(serialize()));
  } catch (err) {
    if (!autosaveWarned) { autosaveWarned = true; toast('السبورة كبيرة على الحفظ التلقائي — احفظها بزر "حفظ"', 4000); }
  }
}

function loadData(data) {
  if (!data || !Array.isArray(data.pages) || !data.pages.length) throw new Error('bad file');
  for (const [, d] of dom) d.wrap.remove();
  dom.clear();
  S.pages = data.pages.map((p) => ({
    id: uid++, name: p.name || '', paper: p.paper || 'plain',
    orient: p.orient === 'landscape' ? 'landscape' : 'portrait',
    objects: Array.isArray(p.objects) ? p.objects : [],
  }));
  S.name = data.name || 'سبورة';
  S.mode = data.mode === 'flip' ? 'flip' : 'continuous';
  S.cur = 0;
  S.undo = []; S.redo = [];
  $('#docName').value = S.name;
  $$('#modeSeg button').forEach((b) => b.classList.toggle('active', b.dataset.mode === S.mode));
  updateTitle();
  layout();
  fitZoom();
  changed();
}

function updateTitle() {
  document.title = `${S.name} — السبورة البيضاء`;
  if (window.native) window.native.setTitle(document.title);
}

/* =========================================================
   الحفظ والتصدير
   ========================================================= */

async function saveOne(fileName, filters, bytes, mime) {
  if (window.native) {
    const res = await window.native.saveFile(fileName, filters, bytes);
    return res.ok ? res.path : null;
  }
  downloadBlob(new Blob([bytes], { type: mime }), fileName);
  return fileName;
}

async function saveMany(files, mime) {
  if (window.native) {
    const res = await window.native.saveFiles(files);
    return res.ok ? res.path : null;
  }
  for (const f of files) downloadBlob(new Blob([f.data], { type: mime }), f.name);
  return 'التنزيلات';
}

function downloadBlob(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

function renderExport(p, scale, withBg) {
  const [w, h] = dims(p);
  const bg = document.createElement('canvas');
  bg.width = Math.round(w * scale); bg.height = Math.round(h * scale);
  const bctx = bg.getContext('2d');
  bctx.setTransform(scale, 0, 0, scale, 0, 0);
  drawPaper(bctx, withBg || DARK_PAPERS.includes(p.paper) ? p.paper : 'plain', w, h);
  const ink = document.createElement('canvas');
  ink.width = bg.width; ink.height = bg.height;
  const ictx = ink.getContext('2d');
  ictx.setTransform(scale, 0, 0, scale, 0, 0);
  for (const o of p.objects) drawObj(ictx, o);
  bctx.setTransform(1, 0, 0, 1, 0, 0);
  bctx.drawImage(ink, 0, 0);
  return bg;
}

const canvasBytes = (cv, type, q) => new Promise((res) =>
  cv.toBlob(async (b) => res(new Uint8Array(await b.arrayBuffer())), type, q));

let exportFmt = 'pdf', exportRange = 'all';

function openExport() {
  $('#exportName').value = S.name;
  $('#exportModal').classList.remove('hidden');
  updateExportNote();
  setTimeout(() => { $('#exportName').focus(); $('#exportName').select(); }, 30);
}

function parseRange(str) {
  const out = new Set();
  for (const part of str.split(/[,،]/)) {
    const m = part.trim().match(/^(\d+)\s*(?:-\s*(\d+))?$/);
    if (!m) continue;
    const a = +m[1], b = m[2] ? +m[2] : a;
    for (let i = Math.min(a, b); i <= Math.max(a, b); i++)
      if (i >= 1 && i <= S.pages.length) out.add(i - 1);
  }
  return [...out].sort((x, y) => x - y);
}

function exportIndices() {
  if (exportRange === 'current') return [S.cur];
  if (exportRange === 'custom') return parseRange($('#customRange').value);
  return S.pages.map((_, i) => i);
}

function updateExportNote() {
  const n = exportIndices().length;
  $('#customRange').classList.toggle('hidden', exportRange !== 'custom');
  let t;
  if (!n) t = 'اكتب أرقام الصفحات، مثال: 1-3, 5';
  else if (exportFmt === 'pdf') t = `سيتم حفظ ملف PDF واحد فيه ${n === 1 ? 'صفحة واحدة' : n + ' صفحات'}.`;
  else if (n === 1) t = 'سيتم حفظ صورة واحدة بالاسم الذي كتبته.';
  else t = `سيتم حفظ ${n} صور داخل مجلد تختاره، كل صورة باسم الملف + اسم أو رقم الصفحة.`;
  $('#exportNote').textContent = t;
}

async function doExport() {
  const idx = exportIndices();
  if (!idx.length) { toast('اختر صفحة واحدة على الأقل'); return; }
  const name = sanitize($('#exportName').value) || 'سبورة';
  const withBg = $('#exportBg').checked;
  $('#exportModal').classList.add('hidden');
  toast('جاري التجهيز...', 10000);
  await new Promise((r) => setTimeout(r, 30));
  try {
    let saved;
    if (exportFmt === 'pdf') {
      const { jsPDF } = window.jspdf;
      let doc = null;
      for (const i of idx) {
        const p = S.pages[i];
        const cv = renderExport(p, 2, withBg);
        if (!doc) doc = new jsPDF({ orientation: p.orient, unit: 'pt', format: 'a4', compress: true });
        else doc.addPage('a4', p.orient);
        const pw = doc.internal.pageSize.getWidth(), ph = doc.internal.pageSize.getHeight();
        doc.addImage(cv.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, pw, ph, undefined, 'FAST');
      }
      doc.setProperties({ title: name });
      const bytes = new Uint8Array(doc.output('arraybuffer'));
      saved = await saveOne(name + '.pdf', [{ name: 'PDF', extensions: ['pdf'] }], bytes, 'application/pdf');
    } else {
      const ext = exportFmt === 'png' ? 'png' : 'jpg';
      const mime = exportFmt === 'png' ? 'image/png' : 'image/jpeg';
      const files = [];
      const used = new Set();
      for (const i of idx) {
        const p = S.pages[i];
        const cv = renderExport(p, 2, withBg);
        let fname = idx.length === 1 ? name : `${name} - ${sanitize(p.name) || 'صفحة ' + (i + 1)}`;
        while (used.has(fname)) fname += ` (${i + 1})`;
        used.add(fname);
        files.push({ name: `${fname}.${ext}`, data: await canvasBytes(cv, mime, 0.93) });
      }
      const filters = [{ name: ext.toUpperCase(), extensions: [ext] }];
      saved = files.length === 1
        ? await saveOne(files[0].name, filters, files[0].data, mime)
        : await saveMany(files, mime);
    }
    toast(saved ? 'تم الحفظ ✓' : 'تم الإلغاء');
  } catch (err) {
    console.error(err);
    toast('حدث خطأ أثناء الحفظ: ' + err.message, 5000);
  }
}

async function saveProject() {
  const bytes = new TextEncoder().encode(JSON.stringify(serialize()));
  const name = sanitize(S.name) || 'سبورة';
  const saved = await saveOne(name + '.board', [{ name: 'ملف سبورة', extensions: ['board'] }], bytes, 'application/json');
  if (saved) toast('تم حفظ السبورة ✓');
}

async function openProject() {
  try {
    if (window.native) {
      const res = await window.native.openFile();
      if (!res.ok) return;
      const data = JSON.parse(res.text);
      if (!data.name) data.name = res.name;
      loadData(data);
    } else {
      const inp = document.createElement('input');
      inp.type = 'file';
      inp.accept = '.board,.json';
      inp.onchange = async () => {
        const f = inp.files[0];
        if (!f) return;
        try { loadData(JSON.parse(await f.text())); } catch { toast('الملف غير صالح'); }
      };
      inp.click();
      return;
    }
    toast('تم فتح السبورة');
  } catch (err) {
    toast('الملف غير صالح');
  }
}

async function newBoard() {
  const hasContent = S.pages.some((p) => p.objects.length);
  if (hasContent && !(await confirmDialog('بدء سبورة جديدة؟ سيتم مسح السبورة الحالية (احفظها أولاً إذا أردت الاحتفاظ بها).', 'سبورة جديدة'))) return;
  const paper = curPage() ? curPage().paper : 'plain';
  loadData({ name: 'سبورة جديدة', mode: S.mode, pages: [{ paper, orient: 'portrait', objects: [] }] });
}

/* =========================================================
   أدوات القياس: المسطرة والمنقلة
   ========================================================= */

const RULER_L = 760, RULER_H = 84;
const PROT_R = 170;
const PROT_W = PROT_R * 2 + 24, PROT_H = PROT_R + 34;

function makeInstrument(el, st, pivot, onAngle) {
  const toVp = (lx, ly) => {
    const a = st.a * Math.PI / 180;
    return [st.x + lx * Math.cos(a) - ly * Math.sin(a), st.y + lx * Math.sin(a) + ly * Math.cos(a)];
  };
  const toLocal = (vx, vy) => {
    const a = st.a * Math.PI / 180, dx = vx - st.x, dy = vy - st.y;
    return [dx * Math.cos(a) + dy * Math.sin(a), -dx * Math.sin(a) + dy * Math.cos(a)];
  };
  const apply = () => {
    el.style.transform = `translate(${st.x}px, ${st.y}px) rotate(${st.a}deg)`;
    if (onAngle) onAngle(st.a);
  };
  const rotateTo = (a) => {
    const [px, py] = toVp(...pivot);
    st.a = a;
    const [nx, ny] = toVp(...pivot);
    st.x += px - nx; st.y += py - ny;
    apply();
  };
  const vpXY = (e) => {
    const r = viewport.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };

  el.addEventListener('pointerdown', (e) => {
    if (e.target.closest('.ruler-close')) return;
    e.preventDefault();
    el.setPointerCapture(e.pointerId);
    const [sx, sy] = vpXY(e);
    if (e.target.closest('.ruler-rotate')) {
      const [cx, cy] = toVp(...pivot);
      const start = Math.atan2(sy - cy, sx - cx), a0 = st.a;
      el._drag = (ev) => {
        const [x, y] = vpXY(ev);
        let a = a0 + (Math.atan2(y - cy, x - cx) - start) * 180 / Math.PI;
        a = Math.round(a);
        const m = Math.round(a / 15) * 15;
        if (Math.abs(a - m) <= 2) a = m;
        rotateTo(a);
      };
    } else {
      const x0 = st.x, y0 = st.y;
      el._drag = (ev) => {
        const [x, y] = vpXY(ev);
        st.x = x0 + x - sx; st.y = y0 + y - sy;
        apply();
      };
    }
  });
  el.addEventListener('pointermove', (e) => el._drag && el._drag(e));
  const end = () => (el._drag = null);
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
  el.addEventListener('wheel', (e) => {
    e.preventDefault();
    const step = e.shiftKey ? 15 : 1;
    rotateTo(Math.round(st.a / step) * step + (e.deltaY > 0 ? step : -step));
  }, { passive: false });

  return { st, apply, toVp, toLocal, rotateTo };
}

const rulerSt = { x: 0, y: 0, a: 0, on: false };
const protSt = { x: 0, y: 0, a: 0, on: false };
const ruler = makeInstrument($('#ruler'), rulerSt, [RULER_L / 2, RULER_H / 2], (a) => {
  const n = ((a % 180) + 180) % 180;
  $('#rulerAngle').textContent = `${n}°`;
});
const prot = makeInstrument($('#protractor'), protSt, [PROT_R + 12, PROT_R + 14]);

function drawRuler() {
  const cv = $('#rulerCanvas');
  const dpr = window.devicePixelRatio || 1;
  cv.width = RULER_L * dpr; cv.height = RULER_H * dpr;
  cv.style.width = RULER_L + 'px'; cv.style.height = RULER_H + 'px';
  const ctx = cv.getContext('2d');
  ctx.scale(dpr, dpr);
  ctx.fillStyle = 'rgba(248,250,252,0.88)';
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(0.5, 0.5, RULER_L - 1, RULER_H - 1, 6);
  ctx.fill(); ctx.stroke();
  const cm = UNITS_PER_CM * S.zoom;
  const mm = cm / 10;
  const start = 14;
  ctx.strokeStyle = '#334155';
  ctx.fillStyle = '#334155';
  ctx.font = '11px Segoe UI, Arial';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  for (let i = 0; start + i * mm <= RULER_L - 6; i++) {
    const x = Math.round(start + i * mm) + 0.5;
    const len = i % 10 === 0 ? 16 : i % 5 === 0 ? 11 : 6;
    if (mm < 3 && i % 5 && i % 10) continue; // في التصغير الكبير نخفي المليمترات
    ctx.beginPath();
    ctx.moveTo(x, 0); ctx.lineTo(x, len);
    ctx.moveTo(x, RULER_H); ctx.lineTo(x, RULER_H - len);
    ctx.stroke();
    if (i % 10 === 0) ctx.fillText(String(i / 10), x, 18);
  }
  ctx.fillStyle = '#94a3b8';
  ctx.font = '10px Segoe UI, Arial';
  ctx.fillText('cm', RULER_L - 18, RULER_H - 30);
}

function drawProtractor() {
  const cv = $('#protractorCanvas');
  const dpr = window.devicePixelRatio || 1;
  cv.width = PROT_W * dpr; cv.height = PROT_H * dpr;
  cv.style.width = PROT_W + 'px'; cv.style.height = PROT_H + 'px';
  const ctx = cv.getContext('2d');
  ctx.scale(dpr, dpr);
  const cx = PROT_R + 12, cy = PROT_R + 14, R = PROT_R;
  ctx.fillStyle = 'rgba(248,250,252,0.85)';
  ctx.strokeStyle = '#94a3b8';
  ctx.beginPath();
  ctx.moveTo(cx - R, cy + 18);
  ctx.lineTo(cx - R, cy);
  ctx.arc(cx, cy, R, Math.PI, 0);
  ctx.lineTo(cx + R, cy + 18);
  ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.strokeStyle = '#334155';
  ctx.fillStyle = '#334155';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let d = 0; d <= 180; d++) {
    const t = d * Math.PI / 180;
    const len = d % 10 === 0 ? 14 : d % 5 === 0 ? 9 : 5;
    const c = Math.cos(t), s = Math.sin(t);
    ctx.lineWidth = d % 10 === 0 ? 1.2 : 0.8;
    ctx.beginPath();
    ctx.moveTo(cx + R * c, cy - R * s);
    ctx.lineTo(cx + (R - len) * c, cy - (R - len) * s);
    ctx.stroke();
    if (d % 10 === 0) {
      ctx.font = '10px Segoe UI, Arial';
      ctx.fillText(String(d), cx + (R - 24) * c, cy - (R - 24) * s);
      ctx.font = '9px Segoe UI, Arial';
      ctx.fillStyle = '#64748b';
      ctx.fillText(String(180 - d), cx + (R - 40) * c, cy - (R - 40) * s);
      ctx.fillStyle = '#334155';
    }
  }
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(cx - R, cy); ctx.lineTo(cx + R, cy); ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, R - 52, Math.PI, 0); ctx.strokeStyle = '#cbd5e1'; ctx.stroke();
  ctx.strokeStyle = '#dc2626';
  ctx.beginPath(); ctx.moveTo(cx - 8, cy); ctx.lineTo(cx + 8, cy); ctx.moveTo(cx, cy - 8); ctx.lineTo(cx, cy + 8); ctx.stroke();
}

function toggleRuler(on = !rulerSt.on) {
  rulerSt.on = on;
  $('#ruler').classList.toggle('hidden', !on);
  $('#rulerBtn').classList.toggle('active', on);
  if (on && !rulerSt.placed) {
    rulerSt.placed = true;
    rulerSt.x = viewport.clientWidth / 2 - RULER_L / 2;
    rulerSt.y = viewport.clientHeight / 2 - RULER_H / 2;
  }
  ruler.apply();
}

function toggleProtractor(on = !protSt.on) {
  protSt.on = on;
  $('#protractor').classList.toggle('hidden', !on);
  $('#protractorBtn').classList.toggle('active', on);
  if (on && !protSt.placed) {
    protSt.placed = true;
    protSt.x = viewport.clientWidth / 2 - PROT_W / 2;
    protSt.y = viewport.clientHeight / 3 - PROT_H / 2;
  }
  prot.apply();
}

// لو بدأ الرسم بجانب حافة المسطرة، الخط يلتصق بالحافة ويصبح مستقيماً
function rulerSnapStart(cx, cy) {
  if (!rulerSt.on) return null;
  const r = viewport.getBoundingClientRect();
  const [lx, ly] = ruler.toLocal(cx - r.left, cy - r.top);
  if (lx < -30 || lx > RULER_L + 30) return null;
  if (ly >= -40 && ly <= 4) return { edge: 0 };
  if (ly >= RULER_H - 4 && ly <= RULER_H + 40) return { edge: RULER_H };
  return null;
}

function rulerSnap(cx, cy, snap, off) {
  const r = viewport.getBoundingClientRect();
  const [lx] = ruler.toLocal(cx - r.left, cy - r.top);
  const ly = snap.edge === 0 ? -off : RULER_H + off;
  const [vx, vy] = ruler.toVp(lx, ly);
  return [vx + r.left, vy + r.top];
}

/* =========================================================
   ربط الواجهة
   ========================================================= */

function setTool(t) {
  if (textEdit) commitText();
  S.tool = t;
  $$('.tool[data-tool]').forEach((b) => b.classList.toggle('active', b.dataset.tool === t));
  $('#shapePanel').classList.toggle('hidden', t !== 'shape');
  S.pages.forEach(clearLive);
  updateCursor();
}

function updateCursor() {
  for (const [, d] of dom) {
    d.live.classList.toggle('cursor-text', S.tool === 'text');
    d.live.classList.toggle('cursor-pen', S.tool !== 'text' && S.tool !== 'eraser');
    d.live.style.cursor = S.tool === 'eraser' ? 'none' : '';
  }
}

function setColor(c) {
  S.color = c;
  $$('.swatch').forEach((s) => s.classList.toggle('active', s.dataset.color === c));
  $('#customColor').value = c;
  updateSizePreview();
}

function setSize(v) {
  S.size = clamp(+v, 1, 60);
  $('#sizeRange').value = S.size;
  $('#sizeVal').textContent = S.size;
  updateSizePreview();
}

function updateSizePreview() {
  const dot = $('#sizeDot');
  const px = Math.min(36, Math.max(2, S.size));
  dot.style.width = dot.style.height = px + 'px';
  dot.style.background = S.color;
  dot.style.boxShadow = S.color.toLowerCase() === '#ffffff' ? '0 0 0 1px #cbd5e1' : '';
}

// الألوان
const colorsEl = $('#colors');
for (const c of COLORS) {
  const b = document.createElement('button');
  b.className = 'swatch';
  b.dataset.color = c;
  b.style.background = c;
  b.title = c;
  b.onclick = () => setColor(c);
  colorsEl.appendChild(b);
}
$('#customColor').addEventListener('input', (e) => setColor(e.target.value));

$$('.tool[data-tool]').forEach((b) => (b.onclick = () => setTool(b.dataset.tool)));
$$('.shape').forEach((b) => (b.onclick = () => {
  S.shape = b.dataset.shape;
  $$('.shape').forEach((x) => x.classList.toggle('active', x === b));
}));
$('#fillChk').onchange = (e) => (S.fill = e.target.checked);
$('#dashChk').onchange = (e) => (S.dash = e.target.checked);
$('#sizeRange').oninput = (e) => setSize(e.target.value);
$$('.quick-sizes button').forEach((b) => (b.onclick = () => setSize(b.dataset.size)));
$('#rulerBtn').onclick = () => toggleRuler();
$('#protractorBtn').onclick = () => toggleProtractor();
$$('.ruler-close').forEach((b) => (b.onclick = () =>
  b.dataset.close === 'ruler' ? toggleRuler(false) : toggleProtractor(false)));

$('#paperSel').onchange = (e) => {
  const v = e.target.value;
  const targets = $('#paperAllChk').checked ? S.pages : [curPage()];
  for (const p of targets) { p.paper = v; renderBg(p); }
  // على السبورة الداكنة نختار الطباشير الأبيض تلقائياً والعكس
  const dark = DARK_PAPERS.includes(v);
  if (dark && S.color === '#1a1a1a') setColor('#ffffff');
  if (!dark && S.color === '#ffffff') setColor('#1a1a1a');
  changed();
};
$('#sizeSel').onchange = (e) => {
  const v = e.target.value;
  const targets = $('#paperAllChk').checked ? S.pages : [curPage()];
  for (const p of targets) { p.orient = v; const d = dom.get(p.id); if (d) d.active = false; }
  layout();
  changed();
};

$('#pageName').addEventListener('input', (e) => {
  curPage().name = e.target.value;
  const d = dom.get(curPage().id);
  d.label.textContent = `صفحة ${S.cur + 1}` + (curPage().name ? ` — ${curPage().name}` : '');
  changed();
});
$('#docName').addEventListener('input', (e) => {
  S.name = e.target.value.trim() || 'سبورة';
  updateTitle();
  changed();
});

$$('#modeSeg button').forEach((b) => (b.onclick = () => {
  S.mode = b.dataset.mode;
  $$('#modeSeg button').forEach((x) => x.classList.toggle('active', x === b));
  layout();
  if (S.mode === 'flip') fitZoom();
  else goToPage(S.cur, false);
  changed();
}));

$$('#formatSeg button').forEach((b) => (b.onclick = () => {
  exportFmt = b.dataset.fmt;
  $$('#formatSeg button').forEach((x) => x.classList.toggle('active', x === b));
  updateExportNote();
}));
$$('#rangeSeg button').forEach((b) => (b.onclick = () => {
  exportRange = b.dataset.range;
  $$('#rangeSeg button').forEach((x) => x.classList.toggle('active', x === b));
  updateExportNote();
  if (exportRange === 'custom') $('#customRange').focus();
}));
$('#customRange').addEventListener('input', updateExportNote);
$('#exportName').addEventListener('keydown', (e) => { if (e.key === 'Enter') doExport(); });

const actions = {
  'new': newBoard,
  'open': openProject,
  'save-project': saveProject,
  'export': openExport,
  'close-export': () => $('#exportModal').classList.add('hidden'),
  'do-export': doExport,
  'undo': undo,
  'redo': redo,
  'zoom-in': () => setZoom(S.zoom * 1.15),
  'zoom-out': () => setZoom(S.zoom / 1.15),
  'zoom-fit': fitZoom,
  'next-page': () => goToPage(S.cur + 1),
  'prev-page': () => goToPage(S.cur - 1),
  'add-page': () => {
    const p = newPage();
    S.pages.splice(S.cur + 1, 0, p);
    layout();
    goToPage(S.cur + 1);
    changed();
  },
  'dup-page': () => {
    const src = curPage();
    const p = newPage({ name: src.name ? src.name + ' (نسخة)' : '', paper: src.paper, orient: src.orient, objects: JSON.parse(JSON.stringify(src.objects)) });
    S.pages.splice(S.cur + 1, 0, p);
    layout();
    goToPage(S.cur + 1);
    changed();
    toast('تم تكرار الصفحة');
  },
  'clear-page': () => {
    const p = curPage();
    if (!p.objects.length) return;
    pushUndo({ t: 'clear', pid: p.id, objs: p.objects.slice() });
    p.objects = [];
    renderInk(p);
    toast('تم مسح الصفحة — يمكنك التراجع بـ Ctrl+Z', 2500);
  },
  'del-page': async () => {
    if (S.pages.length === 1) { actions['clear-page'](); return; }
    const p = curPage();
    if (p.objects.length && !(await confirmDialog(`حذف الصفحة ${S.cur + 1} نهائياً؟`, 'حذف'))) return;
    S.pages.splice(S.cur, 1);
    S.undo = S.undo.filter((a) => a.pid !== p.id);
    S.redo = S.redo.filter((a) => a.pid !== p.id);
    S.cur = Math.min(S.cur, S.pages.length - 1);
    layout(true);
    changed();
  },
};
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-action]');
  if (b && actions[b.dataset.action]) actions[b.dataset.action]();
});
$('#exportModal').addEventListener('pointerdown', (e) => {
  if (e.target.id === 'exportModal') $('#exportModal').classList.add('hidden');
});

// اختصارات لوحة المفاتيح
document.addEventListener('keydown', (e) => {
  const typing = ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName);
  const k = e.key.toLowerCase();
  if (e.ctrlKey || e.metaKey) {
    const map = { z: e.shiftKey ? redo : undo, y: redo, s: saveProject, o: openProject, e: openExport, n: newBoard };
    // الأزرار بالعربي على نفس المفاتيح
    const code = { KeyZ: 'z', KeyY: 'y', KeyS: 's', KeyO: 'o', KeyE: 'e', KeyN: 'n', Equal: '+', Minus: '-', Digit0: '0' }[e.code];
    const key = code || k;
    if (typing && (key === 'z' || key === 'y')) return;
    if (map[key]) { e.preventDefault(); map[key](); }
    else if (key === '+' || key === '=') { e.preventDefault(); setZoom(S.zoom * 1.15); }
    else if (key === '-') { e.preventDefault(); setZoom(S.zoom / 1.15); }
    else if (key === '0') { e.preventDefault(); fitZoom(); }
    return;
  }
  if (typing) return;
  if (!$('#exportModal').classList.contains('hidden')) {
    if (e.key === 'Escape') $('#exportModal').classList.add('hidden');
    return;
  }
  const tools = { KeyP: 'pen', KeyB: 'brush', KeyH: 'highlighter', KeyE: 'eraser', KeyS: 'shape', KeyT: 'text' };
  if (tools[e.code]) { setTool(tools[e.code]); return; }
  if (e.code === 'KeyR') { toggleRuler(); return; }
  if (e.key === 'PageDown' || (S.mode === 'flip' && e.key === 'ArrowLeft')) { e.preventDefault(); goToPage(S.cur + 1); }
  if (e.key === 'PageUp' || (S.mode === 'flip' && e.key === 'ArrowRight')) { e.preventDefault(); goToPage(S.cur - 1); }
  if (e.key === 'Delete') actions['clear-page']();
});

/* =========================================================
   البداية
   ========================================================= */

function init() {
  drawRuler();
  drawProtractor();
  setColor(S.color);
  setSize(S.size);
  let data = null;
  try { data = JSON.parse(localStorage.getItem(AUTOSAVE_KEY)); } catch { data = null; }
  try {
    loadData(data && data.pages && data.pages.length ? data : { name: 'سبورة جديدة', pages: [{ paper: 'plain', orient: 'portrait', objects: [] }] });
  } catch {
    loadData({ name: 'سبورة جديدة', pages: [{ paper: 'plain', orient: 'portrait', objects: [] }] });
  }
  setTool('pen');
}

window.addEventListener('load', init);
// للاختبار
window.__wb = { S, loadData, renderExport, serialize };
