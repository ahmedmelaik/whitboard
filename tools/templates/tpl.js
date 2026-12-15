const fs = require('fs');
const OUT = 'tools/templates/';
const F = 'font-family="Segoe UI, Ubuntu, Noto Kufi Arabic, Arial"';
// ---------- الجدول الدوري ----------
{
  const sym = 'H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr Rb Sr Y Zr Nb Mo Tc Ru Rh Pd Ag Cd In Sn Sb Te I Xe Cs Ba La Ce Pr Nd Pm Sm Eu Gd Tb Dy Ho Er Tm Yb Lu Hf Ta W Re Os Ir Pt Au Hg Tl Pb Bi Po At Rn Fr Ra Ac Th Pa U Np Pu Am Cm Bk Cf Es Fm Md No Lr Rf Db Sg Bh Hs Mt Ds Rg Cn Nh Fl Mc Lv Ts Og'.split(' ');
  const pos = (z) => {
    if (z === 1) return [1, 1]; if (z === 2) return [18, 1];
    if (z <= 4) return [z - 2, 2]; if (z <= 10) return [z + 8, 2];
    if (z <= 12) return [z - 10, 3]; if (z <= 18) return [z, 3];
    if (z <= 36) return [z - 18, 4]; if (z <= 54) return [z - 36, 5];
    if (z <= 56) return [z - 54, 6]; if (z <= 71) return [z - 57 + 3, 9.3]; if (z <= 86) return [z - 72 + 4, 6];
    if (z <= 88) return [z - 86, 7]; if (z <= 103) return [z - 89 + 3, 10.3]; return [z - 104 + 4, 7];
  };
  const cat = (z) => {
    const alk = [3, 11, 19, 37, 55, 87], ae = [4, 12, 20, 38, 56, 88], hal = [9, 17, 35, 53, 85, 117], nob = [2, 10, 18, 36, 54, 86, 118];
    const nonm = [1, 6, 7, 8, 15, 16, 34], met = [5, 14, 32, 33, 51, 52];
    if (alk.includes(z)) return '#fecaca'; if (ae.includes(z)) return '#fed7aa'; if (hal.includes(z)) return '#bbf7d0';
    if (nob.includes(z)) return '#c7d2fe'; if (nonm.includes(z)) return '#d9f99d'; if (met.includes(z)) return '#a5f3fc';
    if ((z >= 57 && z <= 71)) return '#fbcfe8'; if (z >= 89 && z <= 103) return '#f5d0fe';
    if ([13, 31, 49, 50, 81, 82, 83, 84, 113, 114, 115, 116].includes(z)) return '#e5e7eb';
    return '#fef08a';
  };
  const C = 60, W = 18 * C + 40, H = 11.5 * C + 40;
  let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="#fff"/>`;
  sym.forEach((e, i) => {
    const z = i + 1, [g, p] = pos(z), x = 20 + (g - 1) * C, y = 20 + (p - 1) * C;
    s += `<rect x="${x + 1}" y="${y + 1}" width="${C - 2}" height="${C - 2}" rx="4" fill="${cat(z)}" stroke="#475569" stroke-width="0.8"/>`;
    s += `<text x="${x + 5}" y="${y + 14}" ${F} font-size="11" fill="#334155">${z}</text>`;
    s += `<text x="${x + C / 2}" y="${y + 41}" ${F} font-size="22" font-weight="700" fill="#0f172a" text-anchor="middle">${e}</text>`;
  });
  s += `<text x="${20 + 1 * C}" y="${20 + 8.3 * C + 36}" ${F} font-size="15" fill="#64748b" text-anchor="middle">لانثانيدات</text>`;
  s += `<text x="${20 + 1 * C}" y="${20 + 9.3 * C + 36}" ${F} font-size="15" fill="#64748b" text-anchor="middle">أكتينيدات</text>`;
  s += `<text x="${20 + 9.5 * C}" y="${20 + 0.62 * C}" ${F} font-size="30" font-weight="700" fill="#4c1d95" text-anchor="middle">الجدول الدوري للعناصر</text>`;
  s += '</svg>';
  fs.writeFileSync(OUT + 'periodic.svg', s);
}
// ---------- دايرة الوحدة ----------
{
  const W = 900, cx = 450, cy = 450, R = 330;
  let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${W}" width="${W}" height="${W}"><rect width="${W}" height="${W}" fill="#fff"/>`;
  s += `<line x1="40" y1="${cy}" x2="${W - 40}" y2="${cy}" stroke="#334155" stroke-width="2"/><line x1="${cx}" y1="${W - 40}" x2="${cx}" y2="40" stroke="#334155" stroke-width="2"/>`;
  s += `<circle cx="${cx}" cy="${cy}" r="${R}" fill="none" stroke="#7c3aed" stroke-width="3"/>`;
  const frac = { 0: ['0', '0°'], 30: ['π/6', '30°'], 45: ['π/4', '45°'], 60: ['π/3', '60°'], 90: ['π/2', '90°'] };
  const vals = { 0: '1', 30: '√3/2', 45: '√2/2', 60: '1/2', 90: '0' };
  const name = (d) => { const m = { 0: '0', 30: 'π/6', 45: 'π/4', 60: 'π/3', 90: 'π/2', 120: '2π/3', 135: '3π/4', 150: '5π/6', 180: 'π', 210: '7π/6', 225: '5π/4', 240: '4π/3', 270: '3π/2', 300: '5π/3', 315: '7π/4', 330: '11π/6' }; return m[d]; };
  const cs = (d) => { const r = ((d % 360) + 360) % 360; const q = r % 90; const base = [0, 30, 45, 60].includes(q) ? q : 0; return r; };
  const trig = (d) => {
    const t = d * Math.PI / 180, c = Math.cos(t), sn = Math.sin(t);
    const f = (v) => { const a = Math.abs(v); const s2 = v < -1e-9 ? '-' : ''; if (a < 1e-9) return '0'; if (Math.abs(a - 1) < 1e-9) return s2 + '1'; if (Math.abs(a - 0.5) < 1e-9) return s2 + '1/2'; if (Math.abs(a - Math.SQRT1_2) < 1e-9) return s2 + '√2/2'; return s2 + '√3/2'; };
    return `(${f(c)}, ${f(sn)})`;
  };
  for (const d of [0, 30, 45, 60, 90, 120, 135, 150, 180, 210, 225, 240, 270, 300, 315, 330]) {
    const t = d * Math.PI / 180, x = cx + R * Math.cos(t), y = cy - R * Math.sin(t);
    s += `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="#cbd5e1" stroke-width="1"/>`;
    s += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="6" fill="#7c3aed"/>`;
    const lx = cx + (R + 52) * Math.cos(t), ly = cy - (R + 52) * Math.sin(t);
    s += `<text x="${lx.toFixed(1)}" y="${(ly - 4).toFixed(1)}" ${F} font-size="16" fill="#0f172a" text-anchor="middle" direction="ltr">${trig(d)}</text>`;
    const ix = cx + (R - 42) * Math.cos(t), iy = cy - (R - 42) * Math.sin(t);
    s += `<text x="${ix.toFixed(1)}" y="${(iy + 5).toFixed(1)}" ${F} font-size="14" fill="#6d28d9" text-anchor="middle" direction="ltr">${d}° · ${name(d)}</text>`;
  }
  s += '</svg>';
  fs.writeFileSync(OUT + 'unitcircle.svg', s);
}
// ---------- النوتة ----------
{
  const W = 1400, H = 1000;
  let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="#fff"/>`;
  for (let k = 0; k < 6; k++) {
    const y0 = 90 + k * 150;
    for (let i = 0; i < 5; i++) s += `<line x1="40" y1="${y0 + i * 16}" x2="${W - 40}" y2="${y0 + i * 16}" stroke="#1f2937" stroke-width="1.6"/>`;
    s += `<line x1="40" y1="${y0}" x2="40" y2="${y0 + 64}" stroke="#1f2937" stroke-width="2"/><line x1="${W - 40}" y1="${y0}" x2="${W - 40}" y2="${y0 + 64}" stroke="#1f2937" stroke-width="3"/>`;
    // مفتاح صول مرسوم (من غير خطوط خاصة)
    const cx = 80, by = y0 + 48; // خط صول
    s += `<path transform="translate(${cx - 22},${y0 - 22}) scale(0.62)" d="M44 175c-12 0-22-8-22-20 0-9 7-16 15-16 7 0 13 5 13 12s-5 11-11 11c3 6 9 8 15 8 16 0 25-14 22-33L65 40C61 14 66-3 81 1c13 4 12 32-16 57-22 20-46 41-46 72 0 25 20 43 46 43 25 0 41-16 41-37 0-19-14-34-33-34-18 0-31 13-31 29 0 13 9 22 20 22" fill="none" stroke="#111827" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round"/>`;
  }
  s += '</svg>';
  fs.writeFileSync(OUT + 'music.svg', s);
}
// ---------- الخلية ----------
{
  const W = 1100, H = 760;
  let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="#fff"/>`;
  s += `<ellipse cx="520" cy="380" rx="380" ry="290" fill="#fef9c3" stroke="#a16207" stroke-width="10"/>`;
  s += `<ellipse cx="520" cy="380" rx="368" ry="278" fill="none" stroke="#facc15" stroke-width="3"/>`;
  s += `<circle cx="540" cy="370" r="105" fill="#ddd6fe" stroke="#6d28d9" stroke-width="6"/><circle cx="560" cy="355" r="35" fill="#7c3aed"/>`;
  const mito = (x, y, a) => `<g transform="translate(${x},${y}) rotate(${a})"><ellipse rx="58" ry="26" fill="#fdba74" stroke="#c2410c" stroke-width="4"/><path d="M-44 0q8-18 16 0t16 0 16 0 16 0 16 0" fill="none" stroke="#c2410c" stroke-width="3"/></g>`;
  s += mito(310, 250, -20) + mito(760, 520, 15) + mito(330, 520, 25);
  s += `<path d="M700 220q30-20 60 0t60 0M690 250q35-22 70 0t70 0M700 280q30-20 60 0t60 0" fill="none" stroke="#0891b2" stroke-width="6" stroke-linecap="round"/>`;
  for (const [x, y] of [[420, 180], [650, 600], [250, 400], [800, 380], [460, 600], [700, 150]]) s += `<circle cx="${x}" cy="${y}" r="9" fill="#16a34a"/>`;
  s += `<circle cx="300" cy="380" r="30" fill="#bae6fd" stroke="#0369a1" stroke-width="3"/>`;
  const L = (x1, y1, x2, y2, t) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#334155" stroke-width="2"/><circle cx="${x1}" cy="${y1}" r="4" fill="#334155"/><text x="${x2 + (x2 > 550 ? 10 : -10)}" y="${y2 + 7}" ${F} font-size="24" fill="#0f172a" text-anchor="${x2 > 550 ? 'start' : 'end'}">${t}</text>`;
  s += L(560, 355, 980, 330, 'النوية');
  s += L(620, 430, 980, 440, 'النواة');
  s += L(890, 470, 990, 560, 'الغشاء البلازمي');
  s += L(760, 520, 960, 680, 'الميتوكوندريا');
  s += L(780, 250, 960, 140, 'جهاز جولجي');
  s += L(420, 180, 300, 60, 'الريبوسومات');
  s += L(300, 380, 110, 300, 'فجوة');
  s += L(430, 470, 110, 560, 'السيتوبلازم');
  s += `<text x="${W / 2}" y="${H - 18}" ${F} font-size="28" font-weight="700" fill="#4c1d95" text-anchor="middle">الخلية الحيوانية</text>`;
  s += '</svg>';
  fs.writeFileSync(OUT + 'cell.svg', s);
}
console.log('ok');
