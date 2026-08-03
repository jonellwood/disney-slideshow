'use strict';

const cfg = window.APP_CONFIG || {};
const loadingScreen = document.getElementById('loading-screen');
const slideshowScreen = document.getElementById('slideshow-screen');
const statusMessage = document.getElementById('status-message');
const btnRetry = document.getElementById('btn-retry');
const ssCounter = document.getElementById('ss-counter');
const ssSpinner = document.getElementById('ss-spinner');
const ssProgressFill = document.getElementById('ss-progress-fill');
const btnFullscreen = document.getElementById('btn-fullscreen');
const btnPrev = document.getElementById('btn-prev');
const btnNext = document.getElementById('btn-next');
const btnPlay = document.getElementById('btn-play');
const speedSelect = document.getElementById('speed-select');
const transitionSelect = document.getElementById('transition-select');
const toastEl = document.getElementById('toast');
const endDialog = document.getElementById('end-dialog');
const btnReplay = document.getElementById('btn-replay');

let photos = [];
let currentIndex = 0;
let isPlaying = true;
let autoTimer;
let controlsTimer;
let toastTimer;
let animating = false;
let pausedByVisibility = false;
const preloadCache = {};

function cloudUrl(publicId, transforms = 'q_auto,f_auto') {
    return `https://res.cloudinary.com/${encodeURIComponent(cfg.cloudName)}/image/upload/${transforms}/${publicId}`;
}

async function fetchPhotos() {
    const url = `https://res.cloudinary.com/${encodeURIComponent(cfg.cloudName)}/image/list/${encodeURIComponent(cfg.albumTag)}.json`;
    const response = await fetch(url, { cache: 'no-store' });
    if (!response.ok) throw new Error(`Could not load the album (HTTP ${response.status}).`);
    const data = await response.json();
    return (data.resources || [])
        .sort((a, b) => (a.version || 0) - (b.version || 0))
        .map(resource => ({ id: resource.public_id, name: resource.context?.custom?.filename || 'Disney trip photo', url: cloudUrl(resource.public_id) }));
}

function showToast(message) {
    toastEl.textContent = message;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 3500);
}

function showError(message) {
    loadingScreen.classList.add('active');
    slideshowScreen.classList.remove('active');
    statusMessage.textContent = message;
    btnRetry.classList.remove('hidden');
}

function displayInitial(index) {
    const photo = photos[index];
    if (!photo) return;
    const stage = document.getElementById('ss-stage');
    stage.replaceChildren();
    const img = document.createElement('img');
    img.id = 'ss-img'; img.className = 'ss-img'; img.alt = photo.name; img.src = photo.url;
    stage.appendChild(img);
    ssCounter.textContent = `${index + 1} / ${photos.length}`;
    updateNavigation();
    preloadAdjacent(index);
}

function transitionTo(newIndex) {
    if (!photos.length || animating) return;
    animating = true;
    const effect = transitionSelect.value;
    const stage = document.getElementById('ss-stage');
    const currentImg = document.getElementById('ss-img');
    const newImg = document.createElement('img');
    newImg.alt = photos[newIndex].name;
    newImg.className = `ss-img anim-enter-${effect}`;
    newImg.id = 'ss-img-next';
    ssCounter.textContent = `${newIndex + 1} / ${photos.length}`;
    stage.appendChild(newImg);
    ssSpinner.classList.remove('hidden');
    newImg.onload = () => ssSpinner.classList.add('hidden');
    newImg.src = photos[newIndex].url;
    if (currentImg) currentImg.classList.add(`anim-leave-${effect}`);
    requestAnimationFrame(() => requestAnimationFrame(() => {
        newImg.classList.remove(`anim-enter-${effect}`);
        newImg.classList.add(`anim-active-${effect}`);
    }));
    setTimeout(() => {
        currentImg?.remove();
        newImg.id = 'ss-img'; newImg.className = 'ss-img'; currentIndex = newIndex;
        animating = false; ssSpinner.classList.add('hidden'); updateNavigation(); preloadAdjacent(newIndex);
    }, 650);
}

function preloadAdjacent(index) {
    [-1, 1, 2].forEach(offset => {
        const photo = photos[index + offset];
        if (!photo || preloadCache[photo.id]) return;
        const img = new Image(); img.src = photo.url; preloadCache[photo.id] = img;
    });
}

function stopAuto() {
    clearTimeout(autoTimer);
    ssProgressFill.style.transition = 'none'; ssProgressFill.style.width = '0%';
}

function scheduleAuto() {
    stopAuto();
    if (!isPlaying || photos.length < 2 || document.hidden) return;
    const interval = Number(speedSelect.value);
    if (interval === 0) return;
    requestAnimationFrame(() => requestAnimationFrame(() => {
        ssProgressFill.style.transition = `width ${interval}ms linear`;
        ssProgressFill.style.width = '100%';
    }));
    autoTimer = setTimeout(goNext, interval);
}

function updateNavigation() { btnPrev.disabled = currentIndex === 0; }
function showEnd() { isPlaying = false; btnPlay.textContent = '▶'; stopAuto(); endDialog.classList.remove('hidden'); btnReplay.focus(); }
function goNext() {
    if (animating) return;
    if (currentIndex >= photos.length - 1) return showEnd();
    transitionTo(currentIndex + 1);
    if (isPlaying) scheduleAuto();
}
function goPrev() {
    if (animating || currentIndex === 0) return;
    endDialog.classList.add('hidden');
    transitionTo(currentIndex - 1);
    if (isPlaying) scheduleAuto();
}
function togglePlay() {
    if (Number(speedSelect.value) === 0) return;
    isPlaying = !isPlaying; btnPlay.textContent = isPlaying ? '⏸' : '▶';
    isPlaying ? scheduleAuto() : stopAuto();
}
function applySpeed() {
    const manual = Number(speedSelect.value) === 0;
    btnPlay.disabled = manual;
    btnPlay.title = manual ? 'Choose a timed speed to enable autoplay' : '';
    if (manual) { isPlaying = false; btnPlay.textContent = '▶'; stopAuto(); }
    else { isPlaying = true; btnPlay.textContent = '⏸'; scheduleAuto(); }
}
function showControls() { slideshowScreen.classList.add('controls-visible'); clearTimeout(controlsTimer); controlsTimer = setTimeout(() => slideshowScreen.classList.remove('controls-visible'), 3000); }

async function init() {
    btnRetry.classList.add('hidden');
    statusMessage.textContent = 'Loading magical memories…';
    if (!cfg.cloudName || !cfg.albumTag) return showError('The slideshow has not been configured yet.');
    try { photos = await fetchPhotos(); } catch (error) { console.error(error); return showError('We could not load the photos. Please try again.'); }
    if (!photos.length) return showError('No photos have been added yet. Check back soon!');
    loadingScreen.classList.remove('active'); slideshowScreen.classList.add('active');
    displayInitial(0); scheduleAuto(); showControls();
}

btnRetry.addEventListener('click', init);
btnPrev.addEventListener('click', () => { goPrev(); showControls(); });
btnNext.addEventListener('click', () => { goNext(); showControls(); });
btnPlay.addEventListener('click', () => { togglePlay(); showControls(); });
speedSelect.addEventListener('change', applySpeed);
btnReplay.addEventListener('click', () => {
    endDialog.classList.add('hidden'); currentIndex = 0; displayInitial(0);
    isPlaying = Number(speedSelect.value) !== 0; btnPlay.textContent = isPlaying ? '⏸' : '▶';
    if (isPlaying) scheduleAuto();
});
btnFullscreen.addEventListener('click', async () => {
    try { document.fullscreenElement ? await document.exitFullscreen() : await slideshowScreen.requestFullscreen(); }
    catch (_) { showToast('Fullscreen is not available'); }
});
document.addEventListener('fullscreenchange', () => { btnFullscreen.textContent = document.fullscreenElement ? '✕' : '⛶'; });
document.addEventListener('visibilitychange', () => {
    if (document.hidden && isPlaying) {
        pausedByVisibility = true; isPlaying = false; btnPlay.textContent = '▶'; stopAuto();
    } else if (!document.hidden && pausedByVisibility) {
        pausedByVisibility = false;
        showToast('Playback paused while you were away. Press play to continue.');
    }
});
document.addEventListener('keydown', event => {
    if (!slideshowScreen.classList.contains('active')) return;
    showControls();
    if (['ArrowRight', 'ArrowDown'].includes(event.key)) goNext();
    if (['ArrowLeft', 'ArrowUp'].includes(event.key)) goPrev();
    if (event.key === ' ') { event.preventDefault(); togglePlay(); }
    if (event.key.toLowerCase() === 'f') btnFullscreen.click();
});
let touchStartX = 0;
slideshowScreen.addEventListener('touchstart', event => { touchStartX = event.touches[0].clientX; }, { passive: true });
slideshowScreen.addEventListener('touchend', event => { const dx = event.changedTouches[0].clientX - touchStartX; if (Math.abs(dx) > 50) dx < 0 ? goNext() : goPrev(); showControls(); }, { passive: true });
slideshowScreen.addEventListener('mousemove', showControls);
slideshowScreen.addEventListener('click', event => { if (!event.target.closest('button, select')) { togglePlay(); showControls(); } });
init();
