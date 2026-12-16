// يضع الأيقونة وبيانات البرنامج داخل BAM Board.exe بدون الحاجة إلى wine
// (بيشتغل على لينكس وويندوز، لأن signAndEditExecutable مقفول عشان البناء ما يحتاجش أدوات توقيع)
const path = require('path');
const fs = require('fs');

exports.default = async function afterPack(context) {
  if (context.electronPlatformName !== 'win32') return;
  const ResEdit = await import('resedit');
  const PELibrary = await import('pe-library');
  const exe = path.join(context.appOutDir, `${context.packager.appInfo.productFilename}.exe`);
  const data = fs.readFileSync(exe);
  const pe = PELibrary.NtExecutable.from(data, { ignoreCert: true });
  const res = PELibrary.NtExecutableResource.from(pe);
  const iconFile = ResEdit.Data.IconFile.from(fs.readFileSync(path.join(__dirname, 'icon.ico')));
  const groups = ResEdit.Resource.IconGroupEntry.fromEntries(res.entries);
  const groupId = groups.length ? groups[0].id : 1;
  const lang = groups.length ? groups[0].lang : 1033;
  ResEdit.Resource.IconGroupEntry.replaceIconsForResource(
    res.entries, groupId, lang, iconFile.icons.map((i) => i.data));
  const version = context.packager.appInfo.version;
  const vis = ResEdit.Resource.VersionInfo.fromEntries(res.entries);
  for (const vi of vis) {
    const [a, b, c] = version.split('.').map(Number);
    vi.setFileVersion(a, b, c, 0, 1033);
    vi.setProductVersion(a, b, c, 0, 1033);
    vi.setStringValues({ lang: 1033, codepage: 1200 }, {
      FileDescription: 'BAM Board',
      ProductName: 'BAM Board',
      CompanyName: 'BAM Board',
      LegalCopyright: `© ${new Date().getFullYear()} BAM Board`,
      InternalName: 'BAM Board',
      OriginalFilename: 'BAM Board.exe',
    });
    vi.outputToResourceEntries(res.entries);
  }
  res.outputResource(pe);
  fs.writeFileSync(exe, Buffer.from(pe.generate()));
  console.log('  • afterPack: icon + version info written to', path.basename(exe));
};
