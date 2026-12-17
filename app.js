'use strict';

const $ = (sel) => document.querySelector(sel);

const video = $('#video');
const placeholder = $('#placeholder');
const liveBadge = $('#liveBadge');
const startBtn = $('#startBtn');
const stopBtn = $('#stopBtn');
const snapBtn = $('#snapBtn');
const mirrorBox = $('#mirror');
const audioBox = $('#useAudio');
const cameraSelect = $('#cameraSelect');
const deviceHint = $('#deviceHint');
const presetSelect = $('#resolutionPreset');
const widthInput = $('#width');
const heightInput = $('#height');
const fpsInput = $('#fps');
const applyResBtn = $('#applyResBtn');
const bestBtn = $('#bestBtn');
const advancedBox = $('#advanced');
const advHint = $('#advHint');
const settingsList = $('#settingsList');
const capsBox = $('#caps');
const errorBox = $('#error');
const canvas = $('#canvas');

let stream = null;
let track = null;
let starting = false;

const LABELS = {
  zoom: 'Zoom',
  brightness: 'Brightness',
  contrast: 'Contrast',
  saturation: 'Saturation',
  sharpness: 'Sharpness',
  colorTemperature: 'Color temperature (K)',
  whiteBalanceMode: 'White balance mode',
  exposureMode: 'Exposure mode',
  exposureCompensation: 'Exposure compensation',
  exposureTime: 'Exposure time',
  focusMode: 'Focus mode',
  focusDistance: 'Focus distance',
  torch: 'Torch (light)',
  pan: 'Pan',
  tilt: 'Tilt',
  iso: 'ISO sensitivity',
};

const MODE_KEYS = new Set(['focusMode', 'exposureMode', 'whiteBalanceMode', 'resizeMode', 'fillLightMode']);
const SKIP_KEYS = new Set(['deviceId', 'groupId']);

function showError(msg) {
  errorBox.textContent = msg;
  errorBox.hidden = false;
}
function clearError() {
  errorBox.hidden = true;
  errorBox.textContent = '';
}

function prettyValue(v) {
  if (typeof v === 'number') {
    return Number.isInteger(v) ? String(v) : String(Math.round(v * 1000) / 1000);
  }
  if (typeof v === 'boolean') return v ? 'on' : 'off';
  return String(v);
}

/* ---------- stream control ---------- */

async function startCamera() {
  if (starting) return;
  starting = true;
  clearError();
  startBtn.disabled = true;
  try {
    stopStream();

    const deviceId = cameraSelect.value;
    const videoConstraints = {};
    if (deviceId) videoConstraints.deviceId = { exact: deviceId };

    const w = Number(widthInput.value);
    const h = Number(heightInput.value);
    const f = Number(fpsInput.value);
    if (w > 0) videoConstraints.width = { ideal: w };
    if (h > 0) videoConstraints.height = { ideal: h };
    if (f > 0) videoConstraints.frameRate = { ideal: f };

    stream = await navigator.mediaDevices.getUserMedia({
      audio: audioBox.checked,
      video: Object.keys(videoConstraints).length ? videoConstraints : true,
    });

    track = stream.getVideoTracks()[0];
    video.srcObject = stream;
    await video.play().catch(() => {});

    placeholder.hidden = true;
    liveBadge.hidden = false;
    snapBtn.disabled = false;
    stopBtn.disabled = false;
    applyResBtn.disabled = false;
    bestBtn.disabled = false;

    await refreshDevices();
    buildAdvancedControls();
    renderSettings();

    track.addEventListener('ended', () => {
      stopStream();
    });
  } catch (err) {
    stopStream();
    showError(describeError(err));
  } finally {
    starting = false;
    startBtn.disabled = !!stream;
    startBtn.textContent = stream ? 'Restart camera' : 'Start camera';
  }
}

function stopStream() {
  if (stream) {
    stream.getTracks().forEach((t) => t.stop());
  }
  stream = null;
  track = null;
  video.srcObject = null;
  placeholder.hidden = false;
  liveBadge.hidden = true;
  snapBtn.disabled = true;
  stopBtn.disabled = true;
  applyResBtn.disabled = true;
  bestBtn.disabled = true;
  startBtn.disabled = false;
  startBtn.textContent = 'Start camera';
  settingsList.innerHTML = '';
  capsBox.textContent = '—';
  advancedBox.innerHTML = '';
  advHint.hidden = false;
  advHint.textContent = 'Start the camera to read its capabilities.';
}

function describeError(err) {
  const name = err && err.name ? err.name : 'Error';
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    return 'Camera access was blocked. Allow camera access for this page and try again.';
  }
  if (name === 'NotFoundError' || name === 'OverconstrainedError') {
    return 'No camera matches these settings. Choose another device or a lower resolution.';
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return 'The camera is used by another app. Close that app and try again.';
  }
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    return 'This browser does not support camera access, or the page is not on https or localhost.';
  }
  return 'Camera error: ' + (err && err.message ? err.message : name);
}

/* ---------- devices ---------- */

async function refreshDevices() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) return;
  let devices = [];
  try {
    devices = await navigator.mediaDevices.enumerateDevices();
  } catch (e) {
    return;
  }
  const cams = devices.filter((d) => d.kind === 'videoinput');
  const current = cameraSelect.value;
  cameraSelect.innerHTML = '<option value="">Default camera</option>';
  cams.forEach((cam, i) => {
    const opt = document.createElement('option');
    opt.value = cam.deviceId;
    opt.textContent = cam.label || `Camera ${i + 1}`;
    cameraSelect.appendChild(opt);
  });

  const activeId = track && track.getSettings ? track.getSettings().deviceId : '';
  const wanted = current || activeId;
  if (wanted && cams.some((c) => c.deviceId === wanted)) {
    cameraSelect.value = wanted;
  }
  deviceHint.textContent = cams.length
    ? `${cams.length} camera(s) found.`
    : 'No camera found.';
}

if (navigator.mediaDevices && navigator.mediaDevices.addEventListener) {
  navigator.mediaDevices.addEventListener('devicechange', refreshDevices);
}

/* ---------- applying constraints ---------- */

async function applyConstraint(key, value) {
  if (!track) return;
  clearError();
  try {
    await track.applyConstraints({ [key]: value });
  } catch (e1) {
    try {
      await track.applyConstraints({ advanced: [{ [key]: value }] });
    } catch (e2) {
      showError(`The camera did not accept ${LABELS[key] || key} = ${prettyValue(value)}. ${e2.message || ''}`);
    }
  }
  renderSettings();
}

async function applyResolution() {
  if (!track) return;
  clearError();
  const w = Math.max(1, Math.floor(Number(widthInput.value) || 0));
  const h = Math.max(1, Math.floor(Number(heightInput.value) || 0));
  const f = Math.max(1, Math.floor(Number(fpsInput.value) || 0));
  try {
    await track.applyConstraints({
      width: { ideal: w },
      height: { ideal: h },
      frameRate: { ideal: f },
    });
    const s = track.getSettings();
    if (s.width !== w || s.height !== h) {
      showError(`The camera accepted ${s.width} × ${s.height}, not ${w} × ${h}. It has a fixed set of modes.`);
    }
    if (s.frameRate && Math.abs(s.frameRate - f) > 0.6) {
      showError(`The camera runs at ${prettyValue(s.frameRate)} fps, not ${f} fps.`);
    }
  } catch (e) {
    showError('Could not apply the resolution. ' + e.message);
  }
  renderSettings();
}

async function requestBest() {
  if (!track || !track.getCapabilities) return;
  const caps = track.getCapabilities();
  const c = { width: { ideal: 1280 }, height: { ideal: 720 } };
  if (caps.width && caps.width.max) c.width = { ideal: caps.width.max };
  if (caps.height && caps.height.max) c.height = { ideal: caps.height.max };
  if (caps.frameRate && caps.frameRate.max) c.frameRate = { ideal: caps.frameRate.max };
  try {
    await track.applyConstraints(c);
    const s = track.getSettings();
    widthInput.value = s.width || widthInput.value;
    heightInput.value = s.height || heightInput.value;
    if (s.frameRate) fpsInput.value = Math.round(s.frameRate);
    presetSelect.value = '';
  } catch (e) {
    showError('Could not request the best quality. ' + e.message);
  }
  renderSettings();
}

/* ---------- advanced controls ---------- */

function capLabel(key, fallback) {
  if (LABELS[key]) return LABELS[key];
  return key.charAt(0).toUpperCase() + key.slice(1).replace(/([A-Z])/g, ' $1').toLowerCase();
}

function buildAdvancedControls() {
  advancedBox.innerHTML = '';
  readers.length = 0;
  advHint.hidden = true;

  if (!track || !track.getCapabilities) {
    advancedBox.innerHTML = '<p class="hint">This browser does not report camera capabilities.</p>';
    return;
  }

  const caps = track.getCapabilities();
  const settings = track.getSettings ? track.getSettings() : {};
  const order = Object.keys(LABELS).filter((k) => k in caps);
  const rest = Object.keys(caps)
    .filter((k) => !(k in LABELS) && !SKIP_KEYS.has(k) && k !== 'width' && k !== 'height' && k !== 'frameRate' && k !== 'aspectRatio')
    .sort();

  const keys = [...order, ...rest];
  let shown = 0;

  keys.forEach((key) => {
    const cap = caps[key];
    if (Array.isArray(cap)) {
      if (createsSelect(key, cap, settings[key], MODE_KEYS.has(key))) shown++;
    } else if (typeof cap === 'boolean') {
      createsCheckbox(key, settings[key]); shown++;
    } else if (cap && typeof cap === 'object' && typeof cap.min === 'number' && typeof cap.max === 'number') {
      createsSlider(key, cap, settings[key]); shown++;
    }
  });

  if (!shown) {
    advancedBox.innerHTML = '<p class="hint">This camera reports no extra settings. The browser may hide them.</p>';
  }
}

function createsSelect(key, values, current, isMode) {
  const wrap = document.createElement('label');
  wrap.className = 'field';

  const span = document.createElement('span');
  span.textContent = capLabel(key);

  const select = document.createElement('select');
  if (isMode) {
    const auto = document.createElement('option');
    auto.value = '';
    auto.textContent = 'Automatic (do not force)';
    select.appendChild(auto);
  }
  values.forEach((v) => {
    const opt = document.createElement('option');
    opt.value = String(v);
    opt.textContent = prettyValue(v);
    select.appendChild(opt);
  });
  if (current !== undefined && values.map(String).includes(String(current))) {
    select.value = String(current);
  }
  select.addEventListener('change', () => {
    if (select.value === '') return;
    const raw = values.find((v) => String(v) === select.value);
    applyConstraint(key, raw !== undefined ? raw : select.value);
  });

  wrap.append(span, select);
  advancedBox.appendChild(wrap);
  return true;
}

function createsCheckbox(key, current) {
  const label = document.createElement('label');
  label.className = 'check';

  const input = document.createElement('input');
  input.type = 'checkbox';
  input.checked = current === true;
  input.addEventListener('change', () => applyConstraint(key, input.checked));

  label.append(input, document.createTextNode(' ' + capLabel(key)));
  advancedBox.appendChild(label);
  rereadLater(key, (v) => { input.checked = v === true; });
  return true;
}

function createsSlider(key, cap, current) {
  const min = cap.min;
  const max = cap.max;
  const step = typeof cap.step === 'number' && cap.step > 0 ? cap.step : (max - min) / 100 || 1;

  let value = typeof current === 'number' ? current : Math.min(Math.max((min + max) / 2, min), max);
  if (key === 'zoom' && current === undefined) value = Math.min(Math.max(1, min), max);

  const wrap = document.createElement('div');
  wrap.className = 'ctl';

  const head = document.createElement('div');
  head.className = 'ctl-head';
  const name = document.createElement('span');
  name.className = 'name';
  name.textContent = capLabel(key);
  const out = document.createElement('output');
  head.append(name, out);

  const input = document.createElement('input');
  input.type = 'range';
  input.min = String(min);
  input.max = String(max);
  input.step = String(step);
  input.value = String(value);
  out.textContent = prettyValue(value);

  const limits = document.createElement('div');
  limits.className = 'limits';
  limits.innerHTML = `<span>${prettyValue(min)}</span><span>${prettyValue(max)}</span>`;

  input.addEventListener('input', () => {
    out.textContent = prettyValue(Number(input.value));
  });
  input.addEventListener('change', () => {
    applyConstraint(key, Number(input.value));
  });

  wrap.append(head, input, limits);
  advancedBox.appendChild(wrap);
  rereadLater(key, (v) => {
    if (typeof v === 'number' && document.activeElement !== input) {
      input.value = String(v);
      out.textContent = prettyValue(v);
    }
  });
  return true;
}

const readers = [];
function rereadLater(key, fn) {
  readers.push({ key, fn });
}
function refreshControlValues() {
  if (!track || !track.getSettings) return;
  const s = track.getSettings();
  readers.forEach(({ key, fn }) => {
    if (key in s) fn(s[key]);
  });
}

/* ---------- render ---------- */

function renderSettings() {
  if (!track) return;
  const s = track.getSettings ? track.getSettings() : {};
  settingsList.innerHTML = '';
  Object.keys(s).forEach((k) => {
    if (k === 'deviceId' || k === 'groupId') return;
    const dt = document.createElement('dt');
    dt.textContent = capLabel(k);
    const dd = document.createElement('dd');
    dd.textContent = prettyValue(s[k]);
    settingsList.append(dt, dd);
  });

  const caps = track.getCapabilities ? track.getCapabilities() : {};
  capsBox.textContent = JSON.stringify(caps, null, 2);

  widthInput.value = s.width || widthInput.value;
  heightInput.value = s.height || heightInput.value;
  if (s.frameRate) fpsInput.value = Math.round(s.frameRate);
}

/* ---------- photo ---------- */

function savePhoto() {
  const w = video.videoWidth;
  const h = video.videoHeight;
  if (!w || !h) {
    showError('No video frame is available yet.');
    return;
  }
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (mirrorBox.checked) {
    ctx.translate(w, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(video, 0, 0, w, h);

  const a = document.createElement('a');
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  a.download = `photo-${w}x${h}-${stamp}.png`;
  a.href = canvas.toDataURL('image/png');
  a.click();
}

/* ---------- wiring ---------- */

startBtn.addEventListener('click', startCamera);
stopBtn.addEventListener('click', stopStream);
snapBtn.addEventListener('click', savePhoto);
applyResBtn.addEventListener('click', applyResolution);
bestBtn.addEventListener('click', requestBest);

mirrorBox.addEventListener('change', () => {
  video.classList.toggle('mirror', mirrorBox.checked);
});
video.classList.toggle('mirror', mirrorBox.checked);

cameraSelect.addEventListener('change', () => {
  if (stream) startCamera();
});

presetSelect.addEventListener('change', () => {
  if (!presetSelect.value) return;
  const [w, h] = presetSelect.value.split('x').map(Number);
  widthInput.value = w;
  heightInput.value = h;
  if (track) applyResolution();
});

[widthInput, heightInput, fpsInput].forEach((el) => {
  el.addEventListener('input', () => { presetSelect.value = ''; });
});

// Keep the readouts in sync when the camera changes a setting by itself.
setInterval(() => {
  if (track) {
    refreshControlValues();
    if (document.activeElement === document.body) renderSettings();
  }
}, 1000);

if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
  showError('This browser does not support camera access. Use a recent Chrome, Edge, Firefox or Safari on https or localhost.');
}

refreshDevices();
