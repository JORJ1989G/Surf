const fileInput = document.querySelector('#fileInput');
const addButton = document.querySelector('#addButton');
const chooseButton = document.querySelector('#chooseButton');
const grid = document.querySelector('#videoGrid');
const emptyState = document.querySelector('#emptyState');
const dock = document.querySelector('#dock');
const countLabel = document.querySelector('#count');
const playButton = document.querySelector('#playButton');
const playLabel = document.querySelector('#playLabel');
const playIcon = document.querySelector('#playIcon');
const pipButton = document.querySelector('#pipButton');
const speedButton = document.querySelector('#speedButton');
const carouselButton = document.querySelector('#carouselButton');
const carouselTools = document.querySelector('#carouselTools');
const previousButton = document.querySelector('#previousButton');
const nextButton = document.querySelector('#nextButton');
const durationInput = document.querySelector('#durationInput');
const twoUpButton = document.querySelector('#twoUpButton');
const skipButton = document.querySelector('#skipButton');
const skipAmount = document.querySelector('#skipAmount');
const dockLabel = document.querySelector('#dockLabel');
const canvas = document.querySelector('#composite');
const ctx = canvas.getContext('2d');
const toast = document.querySelector('#toast');
const items = [];
let audioContext;
let audioDestination;
let pipVideo;
let animationFrame;
let toastTimer;
let carouselMode = false;
let carouselIndex = 0;
let carouselTimer = null;
let carouselPinned = false;
let carouselTwoUp = false;
const speeds = [0.5, 0.75, 1, 1.25, 1.5, 2];
let speedIndex = 2;

function notify(message) {
  toast.textContent = message;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 3200);
}
function carouselDuration() {
  const seconds = Number.parseInt(durationInput.value, 10);
  return Math.min(60, Math.max(1, Number.isFinite(seconds) ? seconds : 4));
}
function syncCarouselTimer(reset = false) {
  if (reset && carouselTimer) { clearInterval(carouselTimer); carouselTimer = null; }
  if (carouselMode && !carouselPinned && items.length > 1 && !carouselTimer) {
    carouselTimer = setInterval(() => {
      carouselIndex = (carouselIndex + (carouselTwoUp && items.length > 1 ? 2 : 1)) % items.length;
      refreshCarouselView();
      drawComposite();
    }, carouselDuration() * 1000);
  } else if ((!carouselMode || carouselPinned || items.length < 2) && carouselTimer) {
    clearInterval(carouselTimer);
    carouselTimer = null;
  }
}
function toggleCarouselHold() {
  carouselPinned = !carouselPinned;
  refreshCarouselView();
  syncCarouselTimer();
  drawComposite();
}
function stepCarousel(direction) {
  if (!items.length) return;
  carouselIndex = (carouselIndex + direction + items.length) % items.length;
  refreshCarouselView();
  drawComposite();
  syncCarouselTimer(true);
}
function refreshCarouselView() {
  grid.classList.toggle('carousel-mode', carouselMode);
  grid.classList.toggle('two-up-mode', carouselMode && carouselTwoUp);
  carouselTools.hidden = !carouselMode;
  twoUpButton.classList.toggle('active', carouselMode && carouselTwoUp);
  twoUpButton.textContent = carouselMode && carouselTwoUp ? '2-up on' : '2-up';
  twoUpButton.setAttribute('aria-pressed', String(carouselMode && carouselTwoUp));
  previousButton.disabled = items.length < 2;
  nextButton.disabled = items.length < 2;
  items.forEach(item => item.card.classList.remove('featured', 'featured-two', 'held'));
  if (carouselMode && items.length) {
    carouselIndex = ((carouselIndex % items.length) + items.length) % items.length;
    const visibleCount = carouselTwoUp && items.length > 1 ? 2 : 1;
    const featuredItems = Array.from({ length: visibleCount }, (_, offset) => items[(carouselIndex + offset) % items.length]);
    featuredItems.forEach((featured, offset) => {
      featured.card.classList.add('featured');
      if (offset === 1) featured.card.classList.add('featured-two');
      if (carouselPinned) featured.card.classList.add('held');
      featured.video.title = carouselPinned ? 'Held — click to resume carousel' : 'Click to hold this video';
    });
    grid.prepend(...featuredItems.map(featured => featured.card));
    carouselButton.classList.add('active');
    carouselButton.textContent = 'Carousel on';
    carouselButton.setAttribute('aria-pressed', 'true');
  } else {
    items.forEach(item => grid.append(item.card));
    carouselButton.classList.remove('active');
    carouselButton.textContent = 'Carousel';
    carouselButton.setAttribute('aria-pressed', 'false');
  }
  updateAudioFocus();
}
function skipAll() {
  const seconds = Number(skipAmount.value) || 30;
  let skipped = 0;
  items.forEach(item => {
    const video = item.video;
    try {
      let target = video.currentTime + seconds;
      if (Number.isFinite(video.duration) && video.duration > 0) {
        target = video.loop ? target % video.duration : Math.min(target, Math.max(0, video.duration - 0.05));
      }
      video.currentTime = target;
      skipped++;
    } catch (error) { /* Some formats are not seekable until playback metadata is ready. */ }
  });
  if (skipped < items.length) notify('Skipped ' + skipped + ' of ' + items.length + ' videos; some are not seekable yet.');
}
function changeSpeed() {
  speedIndex = (speedIndex + 1) % speeds.length;
  const speed = speeds[speedIndex];
  items.forEach(item => { item.video.playbackRate = speed; });
  speedButton.textContent = speed + '×';
  speedButton.setAttribute('aria-label', 'Playback speed ' + speed + ' times; click to change');
  speedButton.title = 'Playback speed: ' + speed + '×';
}
function updateUI() {
  const n = items.length;
  emptyState.hidden = n > 0;
  grid.hidden = n === 0;
  dock.hidden = n === 0;
  countLabel.textContent = n + (n === 1 ? ' video' : ' videos');
  playButton.disabled = n === 0;
  pipButton.disabled = n === 0;
  speedButton.disabled = n === 0;
  carouselButton.disabled = n === 0;
  twoUpButton.disabled = n === 0;
  skipButton.disabled = n === 0;
  skipAmount.disabled = n === 0;
  if (!n) { carouselMode = false; carouselPinned = false; }
  syncCarouselTimer();
  refreshCarouselView();
  drawComposite();
}
function isPlaying() { return items.some(item => !item.video.paused && !item.video.ended); }
function updatePlaybackUI() {
  const playing = isPlaying();
  playLabel.textContent = playing ? 'Pause all' : 'Play all';
  playIcon.textContent = playing ? 'Ⅱ' : '▶';
  playButton.setAttribute('aria-label', playing ? 'Pause all videos' : 'Play all videos');
  document.querySelector('.live-dot').classList.toggle('playing', playing);
  dockLabel.textContent = playing ? 'Playing ' + items.length + (items.length === 1 ? ' video' : ' videos') : 'Ready to play';
}
function makeAudioRoute(video) {
  if (!audioContext || video._audioNode) return;
  try {
    video._audioNode = audioContext.createMediaElementSource(video);
  } catch (e) { console.warn('Audio routing unavailable:', e); }
}
function routeAudioSources() {
  if (!audioContext) return;
  items.forEach(item => {
    makeAudioRoute(item.video);
    const source = item.video._audioNode;
    if (!source) return;
    try {
      source.disconnect();
      if (audioDestination) source.connect(audioDestination);
      if (!document.pictureInPictureElement) source.connect(audioContext.destination);
    } catch (error) { console.warn('Audio route update unavailable:', error); }
  });
}
function updateAudioFocus() {
  const audible = carouselMode && !carouselTwoUp && items.length ? items[carouselIndex] : null;
  items.forEach(item => { item.video.muted = item !== audible; });
  routeAudioSources();
}
async function playAll() {
  if (audioContext?.state === 'suspended') await audioContext.resume();
  updateAudioFocus();
  const results = await Promise.allSettled(items.map(async item => {
    if (item.error) return;
    makeAudioRoute(item.video);
    await item.video.play();
    item.state.textContent = 'Playing';
  }));
  const failures = results.filter(result => result.status === 'rejected').length;
  updatePlaybackUI();
  if (failures) notify('Some videos could not play. Check the file format or browser support.');
}
function pauseAll() {
  items.forEach(item => { item.video.pause(); if (!item.error) item.state.textContent = 'Paused'; });
  updatePlaybackUI();
}
function extensionOf(name) { return name.split('.').pop().toLowerCase(); }
function addFile(file) {
  const ext = extensionOf(file.name);
  if (!['mp4', 'flv'].includes(ext)) { notify('Choose an MP4 or FLV video.'); return; }
  const url = URL.createObjectURL(file);
  const card = document.createElement('article');
  card.className = 'video-card';
  const video = document.createElement('video');
  video.playsInline = true;
  video.preload = 'auto';
  video.loop = true;
  video.autoplay = true;
  video.muted = true;
  video.playbackRate = speeds[speedIndex];
  video.controls = false;
  const header = document.createElement('div');
  header.className = 'card-top';
  const title = document.createElement('span');
  title.className = 'file-name';
  title.textContent = file.name;
  const remove = document.createElement('button');
  remove.className = 'remove-button';
  remove.type = 'button';
  remove.textContent = '×';
  remove.setAttribute('aria-label', 'Remove ' + file.name);
  header.append(title, remove);
  const state = document.createElement('span');
  state.className = 'card-state';
  state.textContent = 'Loading';
  card.append(video, header, state);
  grid.append(card);
  const item = { file, url, video, card, state, flv: null, error: false };
  items.push(item);
  remove.addEventListener('click', () => removeItem(item));
  video.addEventListener('loadeddata', () => {
    if (!item.error) {
      state.textContent = video.paused ? 'Ready' : 'Playing';
      if (video.paused) video.play().catch(() => { state.textContent = 'Tap Play to start'; });
    }
    drawComposite();
  });
  video.addEventListener('play', updatePlaybackUI);
  video.addEventListener('pause', updatePlaybackUI);
  video.addEventListener('click', () => {
    const distance = (items.indexOf(item) - carouselIndex + items.length) % items.length;
    if (carouselMode && distance < (carouselTwoUp && items.length > 1 ? 2 : 1)) toggleCarouselHold();
  });
  video.addEventListener('error', () => {
    item.error = true;
    state.textContent = 'Could not load';
    notify(file.name + ' could not be played in this browser.');
  });
  if (ext === 'flv') {
    if (!window.flvjs || !window.flvjs.isSupported()) {
      item.error = true;
      state.textContent = 'FLV unsupported';
      notify('FLV playback needs browser Media Source support.');
    } else {
      try {
        item.flv = window.flvjs.createPlayer({ type: 'flv', url, isLive: false });
        item.flv.attachMediaElement(video);
        item.flv.load();
      } catch (error) {
        item.error = true;
        state.textContent = 'Could not load';
        console.error(error);
      }
    }
  } else {
    video.src = url;
    video.load();
  }
  // Start muted so browser autoplay policies allow videos to begin as soon as they are ready.
  video.play().catch(() => {});
  updateUI();
}
function removeItem(item) {
  const wasPlaying = !item.video.paused;
  item.video.pause();
  item.flv?.destroy();
  item.video.removeAttribute('src');
  item.video.load();
  URL.revokeObjectURL(item.url);
  item.card.remove();
  const index = items.indexOf(item);
  if (index >= 0) items.splice(index, 1);
  if (index >= 0 && index < carouselIndex) carouselIndex--;
  updateUI();
  updatePlaybackUI();
  if (wasPlaying && items.length) playAll();
}
function layoutFor(count) {
  let cols = Math.ceil(Math.sqrt(count * 16 / 9));
  cols = Math.max(1, cols);
  const rows = Math.ceil(count / cols);
  return { cols, rows };
}
function drawVideoTile(item, x, y, width, height, label = true) {
  ctx.fillStyle = '#202325';
  ctx.fillRect(x, y, width, height);
  const video = item.video;
  if (video.readyState >= 2 && video.videoWidth > 0) {
    const scale = Math.min(width / video.videoWidth, height / video.videoHeight);
    const w = video.videoWidth * scale, h = video.videoHeight * scale;
    ctx.drawImage(video, x + (width - w) / 2, y + (height - h) / 2, w, h);
  } else {
    ctx.fillStyle = '#c9f36b';
    ctx.font = '600 26px sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(item.error ? 'Video unavailable' : 'Loading video…', x + width / 2, y + height / 2);
  }
  if (label) {
    const gradient = ctx.createLinearGradient(0, y, 0, y + Math.min(90, height));
    gradient.addColorStop(0, 'rgba(0,0,0,.65)'); gradient.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gradient; ctx.fillRect(x, y, width, Math.min(90, height));
    ctx.fillStyle = '#fff'; ctx.font = '600 20px sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    const text = item.file.name.length > 48 ? item.file.name.slice(0, 45) + '…' : item.file.name;
    ctx.fillText(text, x + 18, y + 17, width - 36);
  }
}
function drawComposite() {
  if (!ctx) return;
  const count = items.length;
  if (!count) {
    if (canvas.width !== 1280 || canvas.height !== 720) { canvas.width = 1280; canvas.height = 720; }
    ctx.fillStyle = '#111'; ctx.fillRect(0, 0, canvas.width, canvas.height); return;
  }
  if (carouselMode) {
    const width = 1280, height = 720;
    if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
    if (carouselTwoUp && count > 1) {
      drawVideoTile(items[carouselIndex % count], 0, 0, width, height / 2);
      drawVideoTile(items[(carouselIndex + 1) % count], 0, height / 2, width, height / 2);
    } else {
      drawVideoTile(items[carouselIndex % count], 0, 0, width, height);
    }
    ctx.fillStyle = 'rgba(10,12,12,.82)';
    ctx.beginPath(); ctx.roundRect(24, height - 62, 340, 38, 9); ctx.fill();
    ctx.fillStyle = '#c9f36b'; ctx.font = '600 16px sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    const range = carouselTwoUp && count > 1 ? (carouselIndex + 1) + '–' + (((carouselIndex + 1) % count) + 1) : String(carouselIndex + 1);
    ctx.fillText(carouselPinned ? '●  HELD · CLICK TO RESUME' : '▶  ' + range + ' / ' + count, 40, height - 43);
    return;
  }
  const { cols, rows } = layoutFor(count);
  const tileW = 640, tileH = 360, gap = 8;
  const width = cols * tileW + (cols + 1) * gap;
  const height = rows * tileH + (rows + 1) * gap;
  if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
  ctx.fillStyle = '#101112'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  items.forEach((item, index) => {
    const x = gap + (index % cols) * (tileW + gap);
    const y = gap + Math.floor(index / cols) * (tileH + gap);
    drawVideoTile(item, x, y, tileW, tileH);
  });
}
function startCanvasLoop() {
  if (animationFrame) return;
  const tick = () => {
    drawComposite();
    animationFrame = requestAnimationFrame(tick);
  };
  tick();
}
async function enterPiP() {
  if (document.pictureInPictureElement) { await document.exitPictureInPicture(); return; }
  if (!items.length) return;
  if (!('pictureInPictureEnabled' in document) || !document.pictureInPictureEnabled) {
    notify('Picture-in-picture is not supported in this browser.'); return;
  }
  if (!audioContext) {
    try {
      audioContext = new (window.AudioContext || window.webkitAudioContext)();
      audioDestination = audioContext.createMediaStreamDestination();
    } catch (error) { console.warn('Audio capture unavailable:', error); }
  }
  await playAll();
  if (audioContext) items.forEach(item => makeAudioRoute(item.video));
  drawComposite();
  startCanvasLoop();
  if (!pipVideo) {
    pipVideo = document.createElement('video');
    pipVideo.muted = false;
    pipVideo.playsInline = true;
    pipVideo.autoplay = true;
    const stream = canvas.captureStream(30);
    if (audioDestination?.stream.getAudioTracks().length) {
      audioDestination.stream.getAudioTracks().forEach(track => stream.addTrack(track));
    }
    pipVideo.srcObject = stream;
    pipVideo.addEventListener('leavepictureinpicture', () => {
      pipButton.classList.remove('in-pip');
      routeAudioSources();
    });
  }
  try {
    await pipVideo.play();
    await pipVideo.requestPictureInPicture();
    pipButton.classList.add('in-pip');
    routeAudioSources();
  } catch (error) {
    console.error(error);
    notify('Could not open PiP. Try again after starting playback.');
  }
}
addButton.addEventListener('click', () => fileInput.click());
chooseButton.addEventListener('click', () => fileInput.click());
fileInput.addEventListener('change', event => {
  Array.from(event.target.files || []).forEach(addFile);
  fileInput.value = '';
});
playButton.addEventListener('click', () => isPlaying() ? pauseAll() : playAll());
pipButton.addEventListener('click', enterPiP);
speedButton.addEventListener('click', changeSpeed);
carouselButton.addEventListener('click', () => {
  if (carouselMode && !carouselTwoUp) carouselMode = false;
  else { carouselMode = true; carouselTwoUp = false; }
  carouselPinned = false;
  carouselIndex = 0;
  syncCarouselTimer(true);
  refreshCarouselView();
  drawComposite();
});
twoUpButton.addEventListener('click', () => {
  if (carouselMode && carouselTwoUp) { carouselMode = false; carouselTwoUp = false; }
  else { carouselMode = true; carouselTwoUp = true; }
  carouselPinned = false;
  carouselIndex = 0;
  syncCarouselTimer(true);
  refreshCarouselView();
  drawComposite();
});
skipButton.addEventListener('click', skipAll);
previousButton.addEventListener('click', () => stepCarousel(-1));
nextButton.addEventListener('click', () => stepCarousel(1));
durationInput.addEventListener('change', () => {
  durationInput.value = String(carouselDuration());
  syncCarouselTimer(true);
});
const workspace = document.querySelector('#workspace');
workspace.addEventListener('dragover', event => { event.preventDefault(); workspace.classList.add('dragging'); });
workspace.addEventListener('dragleave', event => { if (!workspace.contains(event.relatedTarget)) workspace.classList.remove('dragging'); });
workspace.addEventListener('drop', event => {
  event.preventDefault(); workspace.classList.remove('dragging');
  Array.from(event.dataTransfer.files || []).forEach(addFile);
});
window.addEventListener('beforeunload', () => {
  if (carouselTimer) clearInterval(carouselTimer);
  items.forEach(item => { item.flv?.destroy(); URL.revokeObjectURL(item.url); });
});
updateUI();
