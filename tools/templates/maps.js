const fs = require('fs');
function decode(topo) {
  const { scale, translate } = topo.transform;
  const arcs = topo.arcs.map((a) => { let x = 0, y = 0; return a.map(([dx, dy]) => { x += dx; y += dy; return [x * scale[0] + translate[0], y * scale[1] + translate[1]]; }); });
  const arc = (i) => (i >= 0 ? arcs[i] : arcs[~i].slice().reverse());
  const ring = (r) => r.flatMap((i, k) => (k ? arc(i).slice(1) : arc(i)));
  return topo.objects.countries.geometries.map((g) => {
    const polys = g.type === 'Polygon' ? [g.arcs] : g.type === 'MultiPolygon' ? g.arcs : [];
    return { id: g.id, name: g.properties && g.properties.name, polys: polys.map((p) => p.map(ring)) };
  });
}
const fmt = (v) => Math.round(v * 10) / 10;
function pathOf(c, P) {
  return c.polys.map((p) => p.map((r) => 'M' + r.map(([lo, la]) => P(lo, la).map(fmt).join(',')).join('L') + 'Z').join('')).join('');
}
// World (equirectangular)
{
  const cs = decode(JSON.parse(fs.readFileSync('/tmp/maps/package/countries-110m.json')));
  const W = 1600, H = 800;
  const P = (lo, la) => [(lo + 180) / 360 * W, (90 - la) / 180 * H];
  let svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H - 120}" width="${W}" height="${H - 120}"><g transform="translate(0,-20)">`;
  svg += `<rect x="0" y="20" width="${W}" height="${H - 120}" fill="#eaf4fb"/>`;
  for (const c of cs) if (c.name !== 'Antarctica') svg += `<path d="${pathOf(c, P)}" fill="${c.name === 'Egypt' ? '#c4b5fd' : '#ffffff'}" stroke="#64748b" stroke-width="0.7" stroke-linejoin="round"/>`;
  const lab = [['آسيا', 95, 50], ['أفريقيا', 18, 5], ['أوروبا', 15, 54], ['أمريكا الشمالية', -102, 45], ['أمريكا الجنوبية', -60, -15], ['أستراليا', 134, -25], ['المحيط الأطلسي', -38, 25], ['المحيط الهادي', -150, 5], ['المحيط الهندي', 78, -20]];
  for (const [t, lo, la] of lab) { const [x, y] = P(lo, la); svg += `<text x="${fmt(x)}" y="${fmt(y)}" font-family="Segoe UI, Noto Kufi Arabic, Arial" font-size="${t.startsWith('المحيط') ? 20 : 26}" font-weight="700" fill="${t.startsWith('المحيط') ? '#3b82f6' : '#334155'}" text-anchor="middle" opacity="0.85">${t}</text>`; }
  svg += '</g></svg>';
  fs.writeFileSync('tools/templates/world.svg', svg);
  console.log('world', svg.length);
}
// Egypt region
{
  const cs = decode(JSON.parse(fs.readFileSync('/tmp/maps/package/countries-50m.json')));
  const lo0 = 23.5, lo1 = 37.5, la0 = 21, la1 = 32.6;
  const k = Math.cos(27 * Math.PI / 180);
  const W = 1200, H = Math.round(W * (la1 - la0) / ((lo1 - lo0) * k));
  const P = (lo, la) => [(lo - lo0) / (lo1 - lo0) * W, (la1 - la) / (la1 - la0) * H];
  let svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><defs><clipPath id="c"><rect width="${W}" height="${H}"/></clipPath></defs><rect width="${W}" height="${H}" fill="#dbeafe"/><g clip-path="url(#c)">`;
  for (const c of cs) {
    const near = c.polys.some((p) => p[0].some(([lo, la]) => lo > lo0 - 8 && lo < lo1 + 8 && la > la0 - 8 && la < la1 + 8));
    if (!near) continue;
    svg += `<path d="${pathOf(c, P)}" fill="${c.name === 'Egypt' ? '#fef3c7' : '#f1f5f9'}" stroke="${c.name === 'Egypt' ? '#92400e' : '#94a3b8'}" stroke-width="${c.name === 'Egypt' ? 2.5 : 1}" stroke-linejoin="round"/>`;
  }
  svg += '</g>';
  const T = (t, lo, la, size, color, w = 700) => { const [x, y] = P(lo, la); return `<text x="${fmt(x)}" y="${fmt(y)}" font-family="Segoe UI, Noto Kufi Arabic, Arial" font-size="${size}" font-weight="${w}" fill="${color}" text-anchor="middle">${t}</text>`; };
  svg += T('مصر', 29, 26.5, 64, '#92400e');
  svg += T('البحر المتوسط', 29.5, 32.1, 30, '#1d4ed8');
  svg += T('البحر الأحمر', 36.2, 23.8, 26, '#1d4ed8');
  svg += T('ليبيا', 24.6, 28, 26, '#64748b', 400);
  svg += T('السودان', 31, 21.4, 26, '#64748b', 400);
  svg += T('السعودية', 37.1, 27.3, 24, '#64748b', 400);
  svg += T('سيناء', 33.8, 29.6, 22, '#92400e', 400);
  // نهر النيل (تقريبي)
  const nile = [[31.25, 30.1], [31.1, 29.07], [30.75, 28.1], [31.18, 27.18], [31.7, 26.55], [32.72, 26.16], [32.64, 25.69], [32.55, 25.29], [32.87, 24.98], [32.95, 24.47], [32.9, 24.09], [32.6, 23.2], [31.6, 22.2]];
  svg += `<path d="M${nile.map(([lo, la]) => P(lo, la).map(fmt).join(',')).join('L')}" fill="none" stroke="#2563eb" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`;
  svg += `<path d="M${[[31.2, 30.1], [30.4, 31.4]].map(([lo, la]) => P(lo, la).map(fmt).join(',')).join('L')}M${[[31.2, 30.1], [31.8, 31.5]].map(([lo, la]) => P(lo, la).map(fmt).join(',')).join('L')}" fill="none" stroke="#2563eb" stroke-width="3" stroke-linecap="round"/>`;
  svg += T('نهر النيل', 30.2, 28.6, 20, '#1d4ed8', 400);
  const cities = [['القاهرة', 31.24, 30.04], ['الإسكندرية', 29.92, 31.2], ['أسوان', 32.9, 24.09], ['الأقصر', 32.64, 25.69]];
  for (const [n, lo, la] of cities) { const [x, y] = P(lo, la); svg += `<circle cx="${fmt(x)}" cy="${fmt(y)}" r="6" fill="#dc2626"/>`; svg += `<text x="${fmt(x - 10)}" y="${fmt(y + 6)}" font-family="Segoe UI, Noto Kufi Arabic, Arial" font-size="20" fill="#111827" text-anchor="end">${n}</text>`; }
  svg += '</svg>';
  fs.writeFileSync('tools/templates/egypt.svg', svg);
  console.log('egypt', svg.length, W, H);
}
