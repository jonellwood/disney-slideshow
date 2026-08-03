const fs = require('node:fs');
const path = require('node:path');

const envPath = path.join(__dirname, '.env');
if (fs.existsSync(envPath)) {
    for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
        const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
        if (!match || process.env[match[1]]) continue;
        process.env[match[1]] = match[2].replace(/^(['"])(.*)\1$/, '$2');
    }
}

const config = {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME || '',
    uploadPreset: process.env.CLOUDINARY_UPLOAD_PRESET || '',
    albumTag: process.env.CLOUDINARY_ALBUM_TAG || 'disney-trip',
};

fs.writeFileSync(path.join(__dirname, 'config.js'), `window.APP_CONFIG = ${JSON.stringify(config)};\n`);
console.log('Generated config.js for Cloudinary cloud:', config.cloudName || '(not configured)');
