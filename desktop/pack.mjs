// Builds the desktop app for this computer's system into dist/, as one file to share. Mac builds need a Mac.
import { packager } from '@electron/packager';
import { execFileSync as run } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const here = import.meta.dirname, dist = path.join(here, 'dist'), sys = process.argv[2] || process.platform;
run(process.execPath, [path.join(here, 'sync.js')], { stdio: 'inherit' });
fs.rmSync(dist, { recursive: true, force: true });
const { version } = JSON.parse(fs.readFileSync(path.join(here, 'package.json')));
const [out] = await packager({
  dir: here, out: dist, name: 'Idle Voyage', executableName: sys === 'linux' ? 'idle-voyage-app' : undefined,
  platform: sys, arch: sys === 'darwin' ? 'universal' : 'x64', asar: true, prune: false, overwrite: true,
  ignore: [/^\/(dist|node_modules|fonts|sync\.js|test\.js|test-update|pack\.mjs|linux\.sh|desktop\.css|icon\.ic|package-lock)/],
  icon: path.join(here, 'icon'), appVersion: version, appBundleId: 'com.alialani.idlevoyage', appCategoryType: 'public.app-category.games',
  appCopyright: 'Ali Al-Ani', win32metadata: { CompanyName: 'Ali Al-Ani', FileDescription: 'Idle Voyage', ProductName: 'Idle Voyage' }
});

if (sys === 'darwin') {
  const app = path.join(out, 'Idle Voyage.app');
  // no developer certificate, but Apple chips refuse to run code without at least a local signature
  run('codesign', ['--force', '--deep', '--sign', '-', app], { stdio: 'inherit' });
  run('codesign', ['--verify', '--deep', '--strict', app], { stdio: 'inherit' });
  run('ditto', ['-c', '-k', '--keepParent', app, path.join(dist, 'Idle-Voyage-Mac.zip')]);
} else {
  const folder = path.join(dist, 'Idle Voyage'), keep = 'en-US.pak', drag = 'Drag the wooden rim to move the ship around your desktop.\nThe button at the top left of the stats box shrinks the game to just the wheel. The gear at the top right has size and other settings.\nIn the mini version, point at the glass for the full view and settings buttons.\nCtrl+Alt+P hides or shows the ship. She keeps sailing while hidden.\n';
  fs.renameSync(out, folder); fs.chmodSync(folder, 0o755);
  for (const f of fs.readdirSync(path.join(folder, 'locales'))) if (f !== keep) fs.rmSync(path.join(folder, 'locales', f));
  if (sys === 'linux') {
    fs.copyFileSync(path.join(here, 'linux.sh'), path.join(folder, 'idle-voyage')); fs.chmodSync(path.join(folder, 'idle-voyage'), 0o755);
    fs.writeFileSync(path.join(folder, 'READ ME.txt'), `Idle Voyage, desktop test build\n\nOpen "idle-voyage" in this folder, or run ./idle-voyage in a terminal.\n\n${drag}If your desktop has no icon area, open the game again to bring back a hidden ship.\n`);
    run('tar', ['-czf', path.join(dist, 'Idle-Voyage-Linux.tar.gz'), '-C', dist, 'Idle Voyage']);
  } else {
    fs.writeFileSync(path.join(folder, 'READ ME.txt'), `Idle Voyage, desktop test build\n\n1. Unzip the whole folder somewhere, such as your Desktop.\n2. Double-click "Idle Voyage.exe".\n3. If Windows shows a blue "Windows protected your PC" box, choose More info, then Run anyway.\n   It appears because this test build isn't signed.\n\n${drag}`.replace(/\n/g, '\r\n'));
    const zip = path.join(dist, 'Idle-Voyage-Windows.zip');
    if (process.platform === 'win32') run(path.join(process.env.SystemRoot, 'System32', 'tar.exe'), ['-a', '-cf', zip, '-C', dist, 'Idle Voyage']); else run('zip', ['-qr9', zip, 'Idle Voyage'], { cwd: dist });
  }
}
// what running copies fetch to update themselves. It is the same on every system, so the Linux build makes it
if (sys === 'linux') {
  const asar = path.join(dist, 'Idle Voyage', 'resources', 'app.asar'), all = fs.readFileSync(asar);
  fs.copyFileSync(asar, path.join(dist, 'Idle-Voyage-Update.asar'));
  fs.writeFileSync(path.join(dist, 'Idle-Voyage-Update.json'), JSON.stringify({ version, electron: JSON.parse(fs.readFileSync(path.join(here, 'node_modules/electron/package.json'))).version, size: all.length, sha256: createHash('sha256').update(all).digest('hex') }) + '\n');
}
console.log(fs.readdirSync(dist));
