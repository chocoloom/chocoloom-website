const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const APP_DIR = path.resolve(__dirname, '..');
const WWW_DIR = path.join(APP_DIR, 'www');
const R2_UPLOAD_URL = 'https://chocoloom-images-upload.chocoloom.workers.dev/upload';
const R2_UPLOAD_KEY = 'chl_r2_9f4c2a8e1d7b6035a9c4e2f8b1d0736a';

function makeVersion() {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
}

async function uploadToR2(fileName, contentType, bodyBuffer) {
    const res = await fetch(R2_UPLOAD_URL, {
        method: 'POST',
        headers: {
            'Content-Type': contentType,
            'X-Upload-Key': R2_UPLOAD_KEY,
            'X-File-Name': fileName
        },
        body: bodyBuffer
    });
    const text = await res.text();
    if (!res.ok) {
        throw new Error(`R2 upload failed (${res.status}) for ${fileName}: ${text}`);
    }
    const json = JSON.parse(text);
    if (!json.success || !json.url) {
        throw new Error(`Invalid R2 response for ${fileName}: ${text}`);
    }
    return json.url;
}

async function main() {
    const version = process.argv[2] || makeVersion();
    const zipName = `chocoloom-ota-${version}.zip`;
    const zipPath = path.join(APP_DIR, zipName);

    console.log(`[OTA] Staging www/ for version ${version}...`);
    execSync('npm run prepare:www', { cwd: APP_DIR, stdio: 'inherit' });

    if (fs.existsSync(zipPath)) fs.unlinkSync(zipPath);
    console.log(`[OTA] Packaging ${zipName}...`);
    const excludes = [
        'workshop/*',
        'admin/*',
        'admin.html',
        'screenshot.png',
        'assets/login-hero.mp4',
        'Anniversary Cakes/*',
        'Bachelor Cakes/*',
        'Half Birthday Cakes/*',
        'Wedding Cakes/*',
        'chocoloom desert/*',
        'desserts/*'
    ].map((p) => `-x "${p}"`).join(' ');
    execSync(`zip -r -q "${zipPath}" . ${excludes}`, { cwd: WWW_DIR, stdio: 'inherit' });

    const zipBuffer = fs.readFileSync(zipPath);
    console.log(`[OTA] Uploading ${zipName} (${(zipBuffer.length / (1024 * 1024)).toFixed(2)} MB) to Cloudflare R2...`);
    const bundleUrl = await uploadToR2(zipName, 'application/zip', zipBuffer);

    const manifest = {
        version,
        url: bundleUrl,
        publishedAt: new Date().toISOString()
    };
    console.log('[OTA] Updating ota-version.json on Cloudflare R2...');
    const manifestUrl = await uploadToR2('ota-version.json', 'application/json', Buffer.from(JSON.stringify(manifest, null, 2)));

    fs.unlinkSync(zipPath);
    console.log(`[OTA] Published! Version ${version}`);
    console.log(`[OTA] Manifest: ${manifestUrl}`);
    console.log(`[OTA] Bundle:   ${bundleUrl}`);
}

main().catch((err) => {
    console.error('[OTA] Publish failed:', err);
    process.exit(1);
});

