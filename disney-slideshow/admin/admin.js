'use strict';

const cfg = window.APP_CONFIG || {};
const ADMIN_PIN_HASH = 'd8c6231cce1f32a3ab503c76e74f1c5273131fefe9b2062ce5f77363b98e62a2';
const pinGate = document.getElementById('pin-gate');
const pinForm = document.getElementById('pin-form');
const pinInput = document.getElementById('pin-input');
const pinError = document.getElementById('pin-error');
const btnUnlock = document.getElementById('btn-unlock');
const adminContent = document.getElementById('admin-content');
const dropZone = document.getElementById('drop-zone');
const fileInput = document.getElementById('file-input');
const addProgress = document.getElementById('add-progress');
const addProgressFill = document.getElementById('add-progress-fill');
const addProgressLabel = document.getElementById('add-progress-label');
const photoCountLabel = document.getElementById('photo-count-label');
const thumbStrip = document.getElementById('thumb-strip');
const btnReload = document.getElementById('btn-reload');
const configWarning = document.getElementById('config-warning');
const toastEl = document.getElementById('toast');
let toastTimer;

async function hashPin(pin) {
    const bytes = new TextEncoder().encode(pin);
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('');
}

function unlockAdmin() {
    sessionStorage.setItem('disney_admin_unlocked', 'true');
    pinGate.classList.add('hidden');
    adminContent.classList.remove('hidden');
    if (!isConfigured()) {
        configWarning.textContent = 'Missing Cloudinary settings. Add CLOUDINARY_CLOUD_NAME, CLOUDINARY_UPLOAD_PRESET, and CLOUDINARY_ALBUM_TAG to your .env file or Netlify environment variables, then rebuild.';
        configWarning.classList.remove('hidden'); dropZone.classList.add('disabled'); photoCountLabel.textContent = 'Album not configured';
    } else { refreshLibrary(); }
}

pinForm.addEventListener('submit', async event => {
    event.preventDefault();
    pinError.classList.add('hidden'); btnUnlock.disabled = true;
    const matches = await hashPin(pinInput.value) === ADMIN_PIN_HASH;
    if (matches) unlockAdmin();
    else { pinError.classList.remove('hidden'); pinInput.value = ''; pinInput.focus(); }
    btnUnlock.disabled = false;
});

function isConfigured() { return Boolean(cfg.cloudName && cfg.uploadPreset && cfg.albumTag); }
function cloudUrl(publicId, transforms = 'q_auto,f_auto') { return `https://res.cloudinary.com/${encodeURIComponent(cfg.cloudName)}/image/upload/${transforms}/${publicId}`; }
function showToast(message, duration = 3500) { toastEl.textContent = message; toastEl.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => toastEl.classList.remove('show'), duration); }

async function fetchPhotos() {
    const response = await fetch(`https://res.cloudinary.com/${encodeURIComponent(cfg.cloudName)}/image/list/${encodeURIComponent(cfg.albumTag)}.json`, { cache: 'no-store' });
    if (response.status === 401 || response.status === 403) throw new Error('Cloudinary resource lists are restricted. Enable Resource list in Cloudinary security settings.');
    if (!response.ok) throw new Error(`Could not load the album (HTTP ${response.status}).`);
    const data = await response.json();
    return (data.resources || []).sort((a, b) => (a.version || 0) - (b.version || 0));
}

async function uploadPhoto(file) {
    const form = new FormData();
    form.append('file', file); form.append('upload_preset', cfg.uploadPreset);
    form.append('tags', cfg.albumTag); form.append('context', `filename=${encodeURIComponent(file.name)}`);
    const response = await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(cfg.cloudName)}/image/upload`, { method: 'POST', body: form });
    if (!response.ok) { const body = await response.json().catch(() => ({})); throw new Error(body.error?.message || `HTTP ${response.status}`); }
}

async function refreshLibrary() {
    if (!isConfigured()) return;
    photoCountLabel.textContent = 'Loading album…'; btnReload.disabled = true;
    try {
        const photos = await fetchPhotos();
        photoCountLabel.textContent = `${photos.length} photo${photos.length === 1 ? '' : 's'} in album`;
        thumbStrip.replaceChildren(...photos.map(photo => {
            const item = document.createElement('div'); item.className = 'thumb-item';
            const img = document.createElement('img');
            img.src = cloudUrl(photo.public_id, 'w_200,h_200,c_fill,q_auto,f_auto');
            img.alt = photo.context?.custom?.filename || 'Album photo'; img.loading = 'lazy'; item.appendChild(img); return item;
        }));
    } catch (error) { console.error(error); photoCountLabel.textContent = 'Album unavailable'; showToast(`⚠️ ${error.message}`, 7000); }
    finally { btnReload.disabled = false; }
}

async function handleFiles(files) {
    if (!isConfigured()) return showToast('Cloudinary environment variables are missing.');
    const images = [...files].filter(file => file.type.startsWith('image/'));
    if (!images.length) return showToast('Please choose image files.');
    addProgress.classList.remove('hidden'); addProgressFill.style.width = '0%';
    let done = 0; let failed = 0;
    for (let i = 0; i < images.length; i += 3) {
        await Promise.all(images.slice(i, i + 3).map(async file => {
            try { await uploadPhoto(file); } catch (error) { console.error(`Upload failed for ${file.name}:`, error); failed += 1; }
            done += 1; addProgressFill.style.width = `${Math.round(done / images.length * 100)}%`; addProgressLabel.textContent = `Uploading ${done} / ${images.length}…`;
        }));
    }
    setTimeout(() => addProgress.classList.add('hidden'), 600);
    showToast(failed ? `⚠️ ${done - failed} uploaded, ${failed} failed.` : `✨ ${done} photo${done === 1 ? '' : 's'} uploaded!`);
    await refreshLibrary();
}

dropZone.addEventListener('click', () => fileInput.click());
dropZone.addEventListener('keydown', event => { if (event.key === 'Enter' || event.key === ' ') fileInput.click(); });
fileInput.addEventListener('change', () => { handleFiles(fileInput.files); fileInput.value = ''; });
dropZone.addEventListener('dragover', event => { event.preventDefault(); dropZone.classList.add('drag-over'); });
dropZone.addEventListener('dragleave', () => dropZone.classList.remove('drag-over'));
dropZone.addEventListener('drop', event => { event.preventDefault(); dropZone.classList.remove('drag-over'); handleFiles(event.dataTransfer.files); });
btnReload.addEventListener('click', refreshLibrary);

if (sessionStorage.getItem('disney_admin_unlocked') === 'true') unlockAdmin();
