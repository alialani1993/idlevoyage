// Copies the web game into game/, swapping the online fonts for the bundled ones.
const fs = require('fs'), path = require('path'), up = path.join(__dirname, '..'), out = path.join(__dirname, 'game');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out);
fs.cpSync(path.join(up, 'assets'), path.join(out, 'assets'), { recursive: true });
fs.cpSync(path.join(__dirname, 'fonts'), path.join(out, 'fonts'), { recursive: true });
fs.copyFileSync(path.join(__dirname, 'desktop.css'), path.join(out, 'desktop.css'));
const html = fs.readFileSync(path.join(up, 'index.html'), 'utf8');
const next = html.replace(/<link rel="stylesheet" href="https:\/\/fonts\.googleapis[^>]*>/, '<link rel="stylesheet" href="desktop.css">');
if (next === html) throw new Error('Could not find the font link in index.html');
fs.writeFileSync(path.join(out, 'index.html'), next);
console.log('Game copied to desktop/game');
