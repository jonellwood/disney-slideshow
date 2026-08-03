/**
 * Disney Trip Slideshow — app.js
 *
 * Photo storage: Cloudinary (shared across all devices / visitors)
 * No backend required — uses unsigned upload presets + tag-based listing.
 *
 * Cloudinary setup required (one-time):
 *  1. Create unsigned upload preset  (Settings → Upload → Add upload preset)
 *  2. Enable resource listing         (Settings → Security → uncheck "Resource list")
 */

'use strict';

// ─────────────────────────────────────────────────────────
// Config  (stored in localStorage)
// ─────────────────────────────────────────────────────────

const CONFIG_KEY = 'disney_cloudinary_config';

function loadConfig() {
    try {
        return JSON.parse(localStorage.getItem(CONFIG_KEY)) || null;
    } catch (_) {
        return null;
    }
}

function saveConfig(cfg) {
    localStorage.setItem(CONFIG_KEY, JSON.stringify(cfg));
}

function cloudUrl(cloudName, publicId, transforms = 'q_auto,f_auto') {
    return `https://res.cloudinary.com/${cloudName}/image/upload/${transforms}/${publicId}`;
}

function thumbUrl(cloudName, publicId) {
    return cloudUrl(cloudName, publicId, 'w_200,h_200,c_fill,q_auto,f_auto');
}

// ─────────────────────────────────────────────────────────
// Toast
// ─────────────────────────────────────────────────────────

const toastEl    = document.getElementById('toast');
let   toastTimer = null;

function showToast(msg, duration = 3500) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), duration);
}

// ─────────────────────────────────────────────────────────
// Config screen
// ─────────────────────────────────────────────────────────

const configScreen      = document.getElementById('config-screen');
const uploadScreen      = document.getElementById('upload-screen');
const slideshowScreen   = document.getElementById('slideshow-screen');
const configForm        = document.getElementById('config-form');
const inpCloudName      = document.getElementById('inp-cloud-name');
const inpUploadPreset   = document.getElementById('inp-upload-preset');
const inpTag            = document.getElementById('inp-tag');
const configError       = document.getElementById('config-error');
const btnSettings       = document.getElementById('btn-settings');
const albumSubtitle     = document.getElementById('album-subtitle');

function showConfigError(msg) {
    configError.textContent = msg;
    configError.classList.remove('hidden');
}

function hideConfigError() {
    configError.classList.add('hidden');
}

function openConfigScreen() {
    const cfg = loadConfig();
    if (cfg) {
        inpCloudName.value    = cfg.cloudName    || '';
        inpUploadPreset.value = cfg.uploadPreset || '';
        inpTag.value          = cfg.albumTag !== 'disney-trip' ? cfg.albumTag : '';
    }
    configScreen.classList.add('active');
    uploadScreen.classList.remove('active');
}

function openUploadScreen(cfg) {
    configScreen.classList.remove('active');
    uploadScreen.classList.add('active');
    albumSubtitle.textContent = `Album: ${cfg.albumTag}  ·  ☁ ${cfg.cloudName}`;
}

configForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    hideConfigError();

    const cloudName    = inpCloudName.value.trim();
    const uploadPreset = inpUploadPreset.value.trim();
    const albumTag     = inpTag.value.trim() || 'disney-trip';

    if (!cloudName)    { showConfigError('Cloud Name is required.'); return; }
    if (!uploadPreset) { showConfigError('Upload Preset is required.'); return; }

    const cfg = { cloudName, uploadPreset, albumTag };
    saveConfig(cfg);
    openUploadScreen(cfg);
    await refreshLibrary();
});

btnSettings.addEventListener('click', openConfigScreen);

// ─────────────────────────────────────────────────────────
// Cloudinary API
// ─────────────────────────────────────────────────────────

async function uploadToCloudinary(file, cfg) {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('upload_preset', cfg.uploadPreset);
    formData.append('tags', cfg.albumTag);
    formData.append('context', `filename=${encodeURIComponent(file.name)}`);

    const res = await fetch(
        `https://api.cloudinary.com/v1_1/${encodeURIComponent(cfg.cloudName)}/image/upload`,
        { method: 'POST', body: formData }
    );

    if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error?.message || `HTTP ${res.status}`);
    }
    return res.json();
}

async function fetchLibraryFromCloudinary(cfg) {
    const url = `https://res.cloudinary.com/${encodeURIComponent(cfg.cloudName)}/image/list/${encodeURIComponent(cfg.albumTag)}.json`;
    const res = await fetch(url);

    if (res.status === 401 || res.status === 403) {
        throw new Error(
            'Resource list is restricted. In Cloudinary go to Settings → Security → ' +
            'Restricted media types and uncheck "Resource list", then save.'
        );
    }
    if (!res.ok) {
        throw new Error(`Could not load library (HTTP ${res.status}).`);
    }

    const data = await res.json();
    const resources = data.resources || [];

    // Sort oldest-first so slideshow plays in upload order
    resources.sort((a, b) => (a.version || 0) - (b.version || 0));

    return resources.map((r) => ({
        id:       r.public_id,
        name:     r.context?.custom?.filename || r.public_id.split('/').pop(),
        url:      cloudUrl(cfg.cloudName, r.public_id),
        thumbUrl: thumbUrl(cfg.cloudName, r.public_id),
    }));
}

// ─────────────────────────────────────────────────────────
// Upload / Library screen
// ─────────────────────────────────────────────────────────

const dropZone         = document.getElementById('drop-zone');
const fileInput        = document.getElementById('file-input');
const addProgress      = document.getElementById('add-progress');
const addProgressFill  = document.getElementById('add-progress-fill');
const addProgressLabel = document.getElementById('add-progress-label');
const librarySummary   = document.getElementById('library-summary');
const photoCountLabel  = document.getElementById('photo-count-label');
const thumbStrip       = document.getElementById('thumb-strip');
const btnReload        = document.getElementById('btn-reload');
const btnStart         = document.getElementById('btn-start');

let allPhotos = [];

async function refreshLibrary() {
    const cfg = loadConfig();
    if (!cfg) return;

    photoCountLabel.textContent = 'Loading album…';
    librarySummary.classList.remove('hidden');
    btnStart.disabled = true;

    try {
        allPhotos = await fetchLibraryFromCloudinary(cfg);
    } catch (err) {
        console.error('Library load error:', err);
        showToast(`⚠️ ${err.message}`, 7000);
        librarySummary.classList.add('hidden');
        return;
    }

    const count = allPhotos.length;
    if (count === 0) {
        librarySummary.classList.add('hidden');
    } else {
        librarySummary.classList.remove('hidden');
        photoCountLabel.textContent = `${count} photo${count !== 1 ? 's' : ''} in album`;
        renderThumbs();
        btnStart.disabled = false;
    }
}

function renderThumbs() {
    thumbStrip.innerHTML = '';
    allPhotos.forEach((photo, idx) => {
        const item = document.createElement('div');
        item.className = 'thumb-item';
        item.title     = photo.name;

        const img   = document.createElement('img');
        img.src     = photo.thumbUrl;
        img.alt     = photo.name;
        img.loading = 'lazy';

        item.appendChild(img);

        // Click thumbnail → jump to that slide
        item.addEventListener('click', () => openSlideshow(idx));

        thumbStrip.appendChild(item);
    });
}

// Upload files to Cloudinary with concurrency limit
async function handleFiles(files) {
    const cfg = loadConfig();
    if (!cfg) { showToast('Please configure Cloudinary first.'); openConfigScreen(); return; }

    const imageFiles = [...files].filter(f => f.type.startsWith('image/'));
    if (imageFiles.length === 0) {
        showToast('No image files found — please select JPG, PNG, GIF, or WebP files.');
        return;
    }

    addProgress.classList.remove('hidden');
    addProgressFill.style.width  = '0%';
    addProgressLabel.textContent = `Uploading 0 / ${imageFiles.length}…`;

    const total       = imageFiles.length;
    let   done        = 0;
    let   failed      = 0;
    const CONCURRENCY = 3;

    // Process in chunks of CONCURRENCY
    for (let i = 0; i < imageFiles.length; i += CONCURRENCY) {
        const chunk = imageFiles.slice(i, i + CONCURRENCY);
        await Promise.all(chunk.map(async (file) => {
            try {
                await uploadToCloudinary(file, cfg);
            } catch (err) {
                console.error(`Failed to upload ${file.name}:`, err);
                failed++;
            }
            done++;
            const pct = Math.round((done / total) * 100);
            addProgressFill.style.width  = `${pct}%`;
            addProgressLabel.textContent = `Uploading ${done} / ${total}…`;
        }));
    }

    setTimeout(() => addProgress.classList.add('hidden'), 600);

    if (failed === 0) {
        showToast(`✨ ${imageFiles.length} photo${imageFiles.length !== 1 ? 's' : ''} uploaded!`);
    } else {
        showToast(`⚠️ ${done - failed} uploaded, ${failed} failed. Check console for details.`);
    }

    // Reload library from Cloudinary to show newly uploaded photos
    await refreshLibrary();
}

// Drop zone events
dropZone.addEventListener('click', () => fileInput.click());
dropZone.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') fileInput.click(); });
fileInput.addEventListener('change', () => { handleFiles(fileInput.files); fileInput.value = ''; });

dropZone.addEventListener('dragover',  (e) => { e.preventDefault(); dropZone.classList.add('drag-over'); });
dropZone.addEventListener('dragleave', ()  => dropZone.classList.remove('drag-over'));
dropZone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropZone.classList.remove('drag-over');
    handleFiles(e.dataTransfer.files);
});

btnReload.addEventListener('click', async () => {
    btnReload.disabled = true;
    await refreshLibrary();
    btnReload.disabled = false;
    showToast('Album refreshed');
});

btnStart.addEventListener('click', () => openSlideshow(0));

// ─────────────────────────────────────────────────────────
// Slideshow
// ─────────────────────────────────────────────────────────

const ssCounter        = document.getElementById('ss-counter');
const ssSpinner        = document.getElementById('ss-spinner');
const ssProgressFill   = document.getElementById('ss-progress-fill');
const btnBack          = document.getElementById('btn-back');
const btnFullscreen    = document.getElementById('btn-fullscreen');
const btnPrev          = document.getElementById('btn-prev');
const btnNext          = document.getElementById('btn-next');
const btnPlay          = document.getElementById('btn-play');
const speedSelect      = document.getElementById('speed-select');
const transitionSelect = document.getElementById('transition-select');

let currentIndex  = 0;
let isPlaying     = true;
let autoTimer     = null;
let controlsTimer = null;
let animating     = false;
let preloadCache  = {};

function openSlideshow(startIndex = 0) {
    currentIndex = startIndex;
    isPlaying    = true;
    btnPlay.textContent = '⏸';
    uploadScreen.classList.remove('active');
    slideshowScreen.classList.add('active');
    displayInitial(currentIndex);
    scheduleAuto();
    showControls();
}

function closeSlideshow() {
    stopAuto();
    uploadScreen.classList.add('active');
    slideshowScreen.classList.remove('active');
    // Clear stage to avoid stale images
    const stage = document.getElementById('ss-stage');
    stage.querySelectorAll('img.ss-img').forEach(el => el.remove());
    const blank = document.createElement('img');
    blank.id        = 'ss-img';
    blank.className = 'ss-img';
    blank.alt       = 'Slideshow photo';
    stage.prepend(blank);
}

function displayInitial(index) {
    const photo = allPhotos[index];
    if (!photo) return;
    const stage = document.getElementById('ss-stage');
    stage.querySelectorAll('img.ss-img').forEach(el => el.remove());
    const img       = document.createElement('img');
    img.id          = 'ss-img';
    img.className   = 'ss-img';
    img.alt         = photo.name;
    img.src         = photo.url;
    stage.prepend(img);
    ssCounter.textContent = `${index + 1} / ${allPhotos.length}`;
    preloadAdjacent(index);
}

function transitionTo(newIndex) {
    if (!allPhotos.length) return;
    if (animating) return;
    animating = true;

    const effect     = transitionSelect.value;
    const DURATION   = 650;
    const stage      = document.getElementById('ss-stage');
    const currentImg = document.getElementById('ss-img');
    const photo      = allPhotos[newIndex];

    ssCounter.textContent = `${newIndex + 1} / ${allPhotos.length}`;

    const newImg     = document.createElement('img');
    newImg.alt       = photo.name;
    newImg.className = `ss-img anim-enter-${effect}`;
    newImg.id        = 'ss-img-next';
    stage.appendChild(newImg);

    ssSpinner.classList.remove('hidden');
    newImg.onload = () => ssSpinner.classList.add('hidden');
    newImg.src    = photo.url;

    if (currentImg) currentImg.classList.add(`anim-leave-${effect}`);

    requestAnimationFrame(() => requestAnimationFrame(() => {
        newImg.classList.remove(`anim-enter-${effect}`);
        newImg.classList.add(`anim-active-${effect}`);
    }));

    setTimeout(() => {
        if (currentImg) currentImg.remove();
        newImg.id        = 'ss-img';
        newImg.className = 'ss-img';
        currentIndex     = newIndex;
        animating        = false;
        ssSpinner.classList.add('hidden');
        preloadAdjacent(newIndex);
    }, DURATION);
}

function preloadAdjacent(index) {
    [-1, 1, 2].forEach((offset) => {
        const i = index + offset;
        if (i < 0 || i >= allPhotos.length) return;
        const p = allPhotos[i];
        if (preloadCache[p.id]) return;
        const img = new Image();
        img.src = p.url;
        preloadCache[p.id] = img;
    });
}

function goNext() {
    const next = (currentIndex + 1) % allPhotos.length;
    transitionTo(next);
    if (isPlaying) scheduleAuto();
}

function goPrev() {
    const prev = (currentIndex - 1 + allPhotos.length) % allPhotos.length;
    transitionTo(prev);
    if (isPlaying) scheduleAuto();
}

function scheduleAuto() {
    stopAuto();
    if (!isPlaying) return;
    const interval = parseInt(speedSelect.value, 10);

    ssProgressFill.style.transition = 'none';
    ssProgressFill.style.width      = '0%';
    requestAnimationFrame(() => requestAnimationFrame(() => {
        ssProgressFill.style.transition = `width ${interval}ms linear`;
        ssProgressFill.style.width      = '100%';
    }));

    autoTimer = setTimeout(() => { goNext(); }, interval);
}

function stopAuto() {
    clearTimeout(autoTimer);
    ssProgressFill.style.transition = 'none';
    ssProgressFill.style.width      = '0%';
}

function togglePlay() {
    isPlaying = !isPlaying;
    btnPlay.textContent = isPlaying ? '⏸' : '▶';
    if (isPlaying) { scheduleAuto(); } else { stopAuto(); }
}

function showControls() {
    slideshowScreen.classList.add('controls-visible');
    clearTimeout(controlsTimer);
    controlsTimer = setTimeout(() => slideshowScreen.classList.remove('controls-visible'), 3000);
}

// ── Button wiring ────────────────────────────────────────

btnBack.addEventListener('click', closeSlideshow);
btnPrev.addEventListener('click', () => { goPrev(); showControls(); });
btnNext.addEventListener('click', () => { goNext(); showControls(); });
btnPlay.addEventListener('click', () => { togglePlay(); showControls(); });
speedSelect.addEventListener('change', () => { if (isPlaying) scheduleAuto(); });

btnFullscreen.addEventListener('click', () => {
    if (!document.fullscreenElement) {
        slideshowScreen.requestFullscreen().catch(() => showToast('Fullscreen not available'));
    } else {
        document.exitFullscreen();
    }
});
document.addEventListener('fullscreenchange', () => {
    btnFullscreen.textContent = document.fullscreenElement ? '✕' : '⛶';
});

document.addEventListener('keydown', (e) => {
    if (!slideshowScreen.classList.contains('active')) return;
    showControls();
    switch (e.key) {
        case 'ArrowRight':
        case 'ArrowDown':
            goNext(); break;
        case 'ArrowLeft':
        case 'ArrowUp':
            goPrev(); break;
        case ' ':
            e.preventDefault();
            togglePlay(); break;
        case 'Escape':
            if (!document.fullscreenElement) closeSlideshow(); break;
        case 'f':
        case 'F':
            btnFullscreen.click(); break;
    }
});

let touchStartX = 0;
slideshowScreen.addEventListener('touchstart', (e) => { touchStartX = e.touches[0].clientX; }, { passive: true });
slideshowScreen.addEventListener('touchend', (e) => {
    const dx = e.changedTouches[0].clientX - touchStartX;
    if (Math.abs(dx) > 50) {
        if (dx < 0) goNext(); else goPrev();
        showControls();
    }
}, { passive: true });

slideshowScreen.addEventListener('mousemove', showControls);
slideshowScreen.addEventListener('click', (e) => {
    if (e.target.closest('button') || e.target.closest('select')) return;
    if (e.target.classList.contains('ss-img') || e.target.id === 'ss-stage') {
        togglePlay();
    }
    showControls();
});

// ─────────────────────────────────────────────────────────
// Init
// ─────────────────────────────────────────────────────────

(async function init() {
    const cfg = loadConfig();
    if (!cfg) {
        // First visit — show config screen
        configScreen.classList.add('active');
    } else {
        openUploadScreen(cfg);
        await refreshLibrary();
    }
})();
