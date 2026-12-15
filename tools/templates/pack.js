const fs = require('fs');
const dir = 'tools/templates/';
const items = [['world', 'خريطة العالم'], ['egypt', 'خريطة مصر'], ['periodic', 'الجدول الدوري'], ['cell', 'الخلية'], ['unitcircle', 'دايرة الوحدة'], ['music', 'نوتة موسيقى']];
const out = items.map(([k, n]) => {
  const svg = fs.readFileSync(dir + k + '.svg', 'utf8');
  const m = /viewBox="0 0 (\d+) (\d+)"/.exec(svg);
  return { key: k, name: n, w: +m[1], h: +m[2], src: 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64') };
});
fs.writeFileSync('src/templates.js', '// قوالب جاهزة للمواد (اتولّدت من src/templates/*.svg)\nwindow.BAM_TEMPLATES = ' + JSON.stringify(out) + ';\n');
console.log(fs.statSync('src/templates.js').size);
