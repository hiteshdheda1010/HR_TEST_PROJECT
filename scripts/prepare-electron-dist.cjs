const fs = require('fs');
const path = require('path');

const distDir = path.join(__dirname, '..', 'dist-electron');

function renameIfExists(from, to) {
  const fromPath = path.join(distDir, from);
  const toPath = path.join(distDir, to);
  if (fs.existsSync(fromPath)) {
    try {
      fs.renameSync(fromPath, toPath);
      console.log(`Renamed ${from} -> ${to}`);
    } catch (err) {
      console.error(`Failed to rename ${from}:`, err);
      process.exitCode = 1;
    }
  }
}

// Rename main and preload to .cjs so Node treats them as CommonJS even if package.json has "type": "module".
renameIfExists('main.js', 'main.cjs');
renameIfExists('preload.js', 'preload.cjs');

// Update references inside main.cjs (preload path)
const mainCjs = path.join(distDir, 'main.cjs');
if (fs.existsSync(mainCjs)) {
  let content = fs.readFileSync(mainCjs, 'utf8');
  const updated = content.replace(/preload\.js/g, 'preload.cjs');
  if (updated !== content) {
    fs.writeFileSync(mainCjs, updated, 'utf8');
    console.log('Updated preload path inside main.cjs');
  }
}

console.log('Electron dist preparation complete.');
