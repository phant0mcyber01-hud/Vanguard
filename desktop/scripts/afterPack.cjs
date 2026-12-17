const fs = require('fs');
const path = require('path');
const ResEdit = require('resedit');

function patchWindowsExecutableIcon(exePath, icoPath) {
  if (!fs.existsSync(exePath)) {
    throw new Error(`Executable not found: ${exePath}`);
  }
  if (!fs.existsSync(icoPath)) {
    throw new Error(`Icon file not found: ${icoPath}`);
  }

  const exeBuffer = fs.readFileSync(exePath);
  const exe = ResEdit.NtExecutable.from(exeBuffer, { ignoreCert: true });
  const res = ResEdit.NtExecutableResource.from(exe);
  const iconFile = ResEdit.Data.IconFile.from(fs.readFileSync(icoPath));

  const existingGroups = ResEdit.Resource.IconGroupEntry.fromEntries(res.entries);
  const targetIconId = existingGroups.length > 0 ? existingGroups[0].id : 1;
  const targetLang = existingGroups.length > 0 ? existingGroups[0].lang : 1033;

  ResEdit.Resource.IconGroupEntry.replaceIconsForResource(
    res.entries,
    targetIconId,
    targetLang,
    iconFile.icons.map((item) => item.data),
  );

  const pkg = JSON.parse(fs.readFileSync(path.resolve(__dirname, '..', 'package.json'), 'utf8'));
  const verParts = String(pkg.version || '2.1.0')
    .split('.')
    .map((n) => parseInt(n, 10) || 0);

  const viList = ResEdit.Resource.VersionInfo.fromEntries(res.entries);
  if (viList.length > 0) {
    const vi = viList[0];
    vi.setFileVersion(verParts[0] || 2, verParts[1] || 0, verParts[2] || 0, 0, targetLang);
    vi.setProductVersion(verParts[0] || 2, verParts[1] || 0, verParts[2] || 0, 0, targetLang);
    vi.setStringValues(
      { lang: targetLang, codepage: 1200 },
      {
        CompanyName: 'Vanguard Security',
        FileDescription: 'Vanguard Studio',
        ProductName: 'Vanguard Studio',
        InternalName: 'VanguardStudio',
        OriginalFilename: 'Vanguard Studio.exe',
        LegalCopyright: 'Copyright (c) 2026 Vanguard Security',
      },
    );
    vi.outputToResourceEntries(res.entries);
  }

  res.outputResource(exe);
  const newBinary = Buffer.from(exe.generate());
  fs.writeFileSync(exePath, newBinary);
}

exports.default = async function afterPack(context) {
  if (context.electronPlatformName !== 'win32') return;
  const exeName = `${context.packager.appInfo.productFilename}.exe`;
  const exePath = path.join(context.appOutDir, exeName);
  const icoPath = path.resolve(__dirname, '..', 'assets', 'icon.ico');
  console.log(`  • [vanguard] Embedding custom PE icon & VersionInfo into ${exePath}`);
  patchWindowsExecutableIcon(exePath, icoPath);
};

exports.patchWindowsExecutableIcon = patchWindowsExecutableIcon;
