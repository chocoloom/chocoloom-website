const fs = require('fs');
const path = require('path');

const ROOT_DIR = path.resolve(__dirname, '..');
const WWW_DIR = path.resolve(ROOT_DIR, 'www');

console.log('[prepare-www] Staging Admin Panel assets for Android APK into:', WWW_DIR);

if (fs.existsSync(WWW_DIR)) {
    fs.rmSync(WWW_DIR, { recursive: true, force: true });
}
fs.mkdirSync(WWW_DIR, { recursive: true });

function copyFile(srcRelative, destRelative = null) {
    const src = path.join(ROOT_DIR, srcRelative);
    const dest = path.join(WWW_DIR, destRelative || srcRelative);
    if (fs.existsSync(src)) {
        const destDir = path.dirname(dest);
        if (!fs.existsSync(destDir)) fs.mkdirSync(destDir, { recursive: true });
        fs.copyFileSync(src, dest);
    } else {
        console.warn(`[prepare-www] Warning: Missing file ${srcRelative}`);
    }
}

function copyDir(srcRelative, destRelative = null) {
    const src = path.join(ROOT_DIR, srcRelative);
    const dest = path.join(WWW_DIR, destRelative || srcRelative);
    if (fs.existsSync(src)) {
        fs.cpSync(src, dest, { recursive: true, dereference: true });
        console.log(`[prepare-www] Copied directory: ${srcRelative}`);
    } else {
        console.warn(`[prepare-www] Warning: Missing directory ${srcRelative}`);
    }
}

const adminFiles = [
    'index.html',
    'admin.html',
    'admin.js',
    'admin_styles.css',
    'data.js',
    'pwa.js',
    'sw.js',
    'manifest.json',
    'catalog_overrides.json'
];

for (const file of adminFiles) {
    copyFile(file);
}

copyDir('assets');

console.log('[prepare-www] Admin Panel staging complete.');

