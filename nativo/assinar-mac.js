// Assinatura ad-hoc do app do Mac (sem conta Apple). Sem isso o macOS diz que o app "está danificado".
const { execSync } = require('child_process');
const path = require('path');
exports.default = async ctx => {
  if (ctx.electronPlatformName !== 'darwin') return;
  const app = path.join(ctx.appOutDir, `${ctx.packager.appInfo.productFilename}.app`);
  console.log('Assinando ad-hoc:', app);
  execSync(`codesign --force --deep --sign - "${app}"`, { stdio: 'inherit' });
  execSync(`codesign --verify --deep --verbose=2 "${app}"`, { stdio: 'inherit' });
};
