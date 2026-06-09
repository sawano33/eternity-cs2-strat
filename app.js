/* ============================================================
   ETERNITY · CS2 Strategy Tool — app.js
   ============================================================ */

'use strict';

// ── Maps ──────────────────────────────────────────────────────
const MAPS = [
  { name: 'Mirage',   color: '#f97316', img: 'https://cdn.akamai.steamstatic.com/apps/csgo/maps/screenshots/1000x562/cs2_mirage.jpg' },
  { name: 'Inferno',  color: '#ef4444', img: 'https://cdn.akamai.steamstatic.com/apps/csgo/maps/screenshots/1000x562/cs2_inferno.jpg' },
  { name: 'Dust II',  color: '#eab308', img: 'https://cdn.akamai.steamstatic.com/apps/csgo/maps/screenshots/1000x562/cs2_dust2.jpg' },
  { name: 'Nuke',     color: '#22c55e', img: 'https://cdn.akamai.steamstatic.com/apps/csgo/maps/screenshots/1000x562/cs2_nuke.jpg' },
  { name: 'Ancient',  color: '#a78bfa', img: 'https://cdn.akamai.steamstatic.com/apps/csgo/maps/screenshots/1000x562/cs2_ancient.jpg' },
  { name: 'Anubis',   color: '#38bdf8', img: 'https://cdn.akamai.steamstatic.com/apps/csgo/maps/screenshots/1000x562/cs2_anubis.jpg' },
  { name: 'Vertigo',  color: '#fb7185', img: 'https://cdn.akamai.steamstatic.com/apps/csgo/maps/screenshots/1000x562/cs2_vertigo.jpg' },
  { name: 'Train',    color: '#34d399', img: 'https://cdn.akamai.steamstatic.com/apps/csgo/maps/screenshots/1000x562/cs2_train.jpg' },
  { name: 'Overpass', color: '#60a5fa', img: 'https://cdn.akamai.steamstatic.com/apps/csgo/maps/screenshots/1000x562/cs2_overpass.jpg' },
];

const COLORS = ['#f97316', '#ef4444', '#22c55e', '#3b82f6', '#a855f7', '#eab308', '#ffffff', '#111827'];

const TOOL_LABELS = {
  pen: 'Crayon', line: 'Ligne', arrow: 'Flèche',
  rect: 'Rectangle', circle: 'Cercle', text: 'Texte', eraser: 'Gomme'
};

// ── State ─────────────────────────────────────────────────────
let state = {
  mapIndex: 0,
  tool: 'pen',
  color: '#f97316',
  size: 3,
  opacity: 1.0,
  drawing: false,
  strokes: [],       // current map strokes
  redoStack: [],
  allStrokes: {},    // per-map stroke history: { mapIndex: [] }
  currentStroke: null,
  startX: 0,
  startY: 0,
};

// Pre-fill stroke stores
MAPS.forEach((_, i) => { state.allStrokes[i] = []; });

// ── DOM References ─────────────────────────────────────────────
const canvas      = document.getElementById('draw-canvas');
const ctx         = canvas.getContext('2d');
const mapImg      = document.getElementById('map-img');
const mapBadge    = document.getElementById('map-badge-name');
const mapList     = document.getElementById('map-list');
const swatchesEl  = document.getElementById('swatches');
const strokeCount = document.getElementById('stroke-count');
const cursorPos   = document.getElementById('cursor-pos');
const toolLabel   = document.getElementById('active-tool-label');
const textInput   = document.getElementById('text-input-overlay');
const canvasArea  = document.getElementById('canvas-area');

// ── Build Sidebar Map List ─────────────────────────────────────
function buildMapList() {
  mapList.innerHTML = '';
  MAPS.forEach((m, i) => {
    const btn = document.createElement('button');
    btn.className = 'map-nav-btn' + (i === state.mapIndex ? ' active' : '');
    btn.setAttribute('aria-label', `Sélectionner la map ${m.name}`);
    btn.dataset.mapIndex = i;

    const dot = document.createElement('span');
    dot.className = 'map-dot';

    const label = document.createElement('span');
    label.textContent = m.name;

    const count = document.createElement('span');
    count.className = 'map-stroke-count';
    count.id = `map-count-${i}`;
    const n = state.allStrokes[i].length;
    if (n > 0) { count.textContent = n; count.classList.add('visible'); }

    btn.appendChild(dot);
    btn.appendChild(label);
    btn.appendChild(count);
    btn.addEventListener('click', () => switchMap(i));
    mapList.appendChild(btn);
  });
}

function updateMapCountBadge(index) {
  const el = document.getElementById(`map-count-${index}`);
  if (!el) return;
  const n = index === state.mapIndex ? state.strokes.length : state.allStrokes[index].length;
  el.textContent = n;
  el.classList.toggle('visible', n > 0);
}

// ── Build Swatches ────────────────────────────────────────────
function buildSwatches() {
  swatchesEl.innerHTML = '';
  COLORS.forEach(c => {
    const s = document.createElement('div');
    s.className = 'color-swatch' + (c === state.color ? ' active' : '');
    s.style.background = c;
    s.title = c;
    s.setAttribute('role', 'button');
    s.setAttribute('aria-label', `Couleur ${c}`);
    s.addEventListener('click', () => {
      state.color = c;
      document.getElementById('color-picker-input').value = c;
      refreshSwatches();
    });
    swatchesEl.appendChild(s);
  });
}

function refreshSwatches() {
  swatchesEl.querySelectorAll('.color-swatch').forEach((s, i) => {
    s.classList.toggle('active', COLORS[i] === state.color);
  });
}

// ── Map Loading ───────────────────────────────────────────────
function switchMap(i) {
  // Save current strokes
  state.allStrokes[state.mapIndex] = [...state.strokes];
  state.mapIndex = i;
  state.strokes = [...(state.allStrokes[i] || [])];
  state.redoStack = [];
  loadCurrentMap();
  buildMapList();
}

function loadCurrentMap() {
  const m = MAPS[state.mapIndex];
  mapBadge.textContent = m.name.toUpperCase();
  mapBadge.style.color = m.color;
  mapBadge.parentElement.querySelector
    && (mapBadge.style.borderColor = `rgba(${hexToRgb(m.color)}, 0.5)`);

  mapImg.src = m.img;
}

mapImg.addEventListener('load', () => {
  resizeCanvas();
  redraw();
});

mapImg.addEventListener('error', () => {
  // Fallback: draw placeholder on canvas
  const w = 800, h = 450;
  setCanvasSize(w, h);
  ctx.fillStyle = '#0a1628';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#1e3a5f';
  ctx.lineWidth = 1;
  for (let x = 0; x < w; x += 40) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
  for (let y = 0; y < h; y += 40) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
  ctx.fillStyle = MAPS[state.mapIndex].color;
  ctx.font = 'bold 32px Rajdhani';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(MAPS[state.mapIndex].name.toUpperCase(), w / 2, h / 2);
  redraw();
});

function resizeCanvas() {
  const maxW = canvasArea.clientWidth - 48;
  const maxH = canvasArea.clientHeight - 48;
  let w = mapImg.naturalWidth || 1000;
  let h = mapImg.naturalHeight || 562;
  const scale = Math.min(maxW / w, maxH / h, 1);
  w = Math.round(w * scale);
  h = Math.round(h * scale);
  setCanvasSize(w, h);
}

function setCanvasSize(w, h) {
  mapImg.style.width  = w + 'px';
  mapImg.style.height = h + 'px';
  canvas.width  = w;
  canvas.height = h;
  canvas.style.width  = w + 'px';
  canvas.style.height = h + 'px';
}

// ── Drawing ───────────────────────────────────────────────────
function getEventPos(e) {
  const rect = canvas.getBoundingClientRect();
  const src  = e.touches ? e.touches[0] : e;
  return {
    x: Math.round(src.clientX - rect.left),
    y: Math.round(src.clientY - rect.top),
  };
}

function redraw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  state.strokes.forEach(drawStroke);
  if (state.currentStroke) drawStroke(state.currentStroke);
}

function drawStroke(s) {
  ctx.save();
  ctx.globalAlpha  = s.opacity;
  ctx.strokeStyle  = s.color;
  ctx.fillStyle    = s.color;
  ctx.lineWidth    = s.size;
  ctx.lineCap      = 'round';
  ctx.lineJoin     = 'round';

  switch (s.type) {
    case 'pen':
      if (s.pts.length < 2) break;
      ctx.beginPath();
      ctx.moveTo(s.pts[0].x, s.pts[0].y);
      for (let i = 1; i < s.pts.length; i++) ctx.lineTo(s.pts[i].x, s.pts[i].y);
      ctx.stroke();
      break;

    case 'line':
      ctx.beginPath();
      ctx.moveTo(s.x1, s.y1);
      ctx.lineTo(s.x2, s.y2);
      ctx.stroke();
      break;

    case 'arrow':
      drawArrow(s.x1, s.y1, s.x2, s.y2, s.size);
      break;

    case 'rect':
      ctx.strokeRect(s.x1, s.y1, s.x2 - s.x1, s.y2 - s.y1);
      break;

    case 'circle': {
      const rx = Math.abs(s.x2 - s.x1) / 2;
      const ry = Math.abs(s.y2 - s.y1) / 2;
      ctx.beginPath();
      ctx.ellipse(s.x1 + (s.x2 - s.x1) / 2, s.y1 + (s.y2 - s.y1) / 2, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }

    case 'text':
      ctx.font = `bold ${Math.max(12, s.size * 4 + 10)}px Rajdhani`;
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(s.text, s.x, s.y);
      break;
  }

  ctx.restore();
}

function drawArrow(x1, y1, x2, y2, w) {
  const dx    = x2 - x1, dy = y2 - y1;
  const angle = Math.atan2(dy, dx);
  const ah    = Math.max(w * 4, 14);

  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - ah * Math.cos(angle - 0.38), y2 - ah * Math.sin(angle - 0.38));
  ctx.lineTo(x2 - ah * Math.cos(angle + 0.38), y2 - ah * Math.sin(angle + 0.38));
  ctx.closePath();
  ctx.fill();
}

// ── Pointer Events ────────────────────────────────────────────
canvas.addEventListener('mousedown', onPointerDown);
canvas.addEventListener('mousemove', onPointerMove);
canvas.addEventListener('mouseup',   onPointerUp);
canvas.addEventListener('mouseleave', onPointerLeave);
canvas.addEventListener('contextmenu', e => { e.preventDefault(); eraseAt(getEventPos(e)); });

canvas.addEventListener('touchstart',  e => { e.preventDefault(); onPointerDown(e); }, { passive: false });
canvas.addEventListener('touchmove',   e => { e.preventDefault(); onPointerMove(e); }, { passive: false });
canvas.addEventListener('touchend',    e => { e.preventDefault(); onPointerUp(e);   }, { passive: false });

function onPointerDown(e) {
  if (e.button === 2) return; // handled by contextmenu
  const p = getEventPos(e);

  if (state.tool === 'text') {
    openTextInput(p);
    return;
  }

  state.drawing = true;
  state.startX  = p.x;
  state.startY  = p.y;

  if (state.tool === 'pen' || state.tool === 'eraser') {
    state.currentStroke = {
      type:    state.tool === 'eraser' ? 'eraser' : 'pen',
      pts:     [p],
      color:   state.color,
      size:    state.tool === 'eraser' ? state.size * 6 : state.size,
      opacity: state.opacity,
    };
  } else {
    state.currentStroke = {
      type:    state.tool,
      x1: p.x, y1: p.y,
      x2: p.x, y2: p.y,
      color:   state.color,
      size:    state.size,
      opacity: state.opacity,
    };
  }
}

function onPointerMove(e) {
  const p = getEventPos(e);
  cursorPos.textContent = `x: ${p.x}, y: ${p.y}`;

  if (!state.drawing || !state.currentStroke) return;

  if (state.tool === 'pen') {
    state.currentStroke.pts.push(p);
    redraw();
  } else if (state.tool === 'eraser') {
    state.currentStroke.pts.push(p);
    eraseNear(p, state.size * 6);
    redraw();
  } else {
    state.currentStroke.x2 = p.x;
    state.currentStroke.y2 = p.y;
    redraw();
  }
}

function onPointerUp(e) {
  if (!state.drawing) return;
  state.drawing = false;

  if (state.currentStroke && state.currentStroke.type !== 'eraser') {
    const s = state.currentStroke;
    const valid = (s.type === 'pen' && s.pts.length > 1)
      || (s.type !== 'pen' && (Math.abs((s.x2||0) - (s.x1||0)) > 2 || Math.abs((s.y2||0) - (s.y1||0)) > 2));
    if (valid) {
      state.strokes.push({ ...s });
      state.redoStack = [];
      updateCounts();
    }
  }

  state.currentStroke = null;
  redraw();
}

function onPointerLeave() {
  if (state.drawing) onPointerUp({});
}

// ── Erase ─────────────────────────────────────────────────────
function eraseNear(p, radius) {
  state.strokes = state.strokes.filter(s => !strokeHitsPoint(s, p, radius));
}

function eraseAt(p) {
  const before = state.strokes.length;
  eraseNear(p, Math.max(state.size * 6, 20));
  if (state.strokes.length < before) {
    state.redoStack = [];
    redraw();
    updateCounts();
  }
}

function strokeHitsPoint(s, p, radius) {
  if (s.type === 'pen') {
    return s.pts.some(pt => Math.hypot(pt.x - p.x, pt.y - p.y) < radius);
  }
  if (s.type === 'text') {
    return Math.hypot(s.x - p.x, s.y - p.y) < 40;
  }
  const mx = ((s.x1 || 0) + (s.x2 || 0)) / 2;
  const my = ((s.y1 || 0) + (s.y2 || 0)) / 2;
  return Math.hypot(mx - p.x, my - p.y) < radius;
}

// ── Text Input ────────────────────────────────────────────────
function openTextInput(p) {
  textInput.style.display = 'block';
  textInput.style.left    = p.x + 'px';
  textInput.style.top     = (p.y - 24) + 'px';
  textInput.style.color   = state.color;
  textInput.value         = '';
  textInput._pos          = p;
  textInput.focus();
}

textInput.addEventListener('keydown', e => {
  if (e.key === 'Enter') {
    commitText();
  } else if (e.key === 'Escape') {
    textInput.style.display = 'none';
  }
  e.stopPropagation();
});

textInput.addEventListener('blur', () => {
  if (textInput.style.display !== 'none' && textInput.value.trim()) commitText();
  else textInput.style.display = 'none';
});

function commitText() {
  if (textInput.value.trim()) {
    state.strokes.push({
      type: 'text',
      text: textInput.value.trim(),
      x: textInput._pos.x,
      y: textInput._pos.y,
      color: state.color,
      size: state.size,
      opacity: state.opacity,
    });
    state.redoStack = [];
    redraw();
    updateCounts();
  }
  textInput.style.display = 'none';
  textInput.value = '';
}

// ── Tool Selection ────────────────────────────────────────────
document.querySelectorAll('.tool-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    const t = btn.dataset.tool;
    state.tool = t;
    document.querySelectorAll('.tool-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    canvas.className = `tool-${t}`;
    toolLabel.textContent = `Outil : ${TOOL_LABELS[t]}`;
  });
});

// ── Sliders ───────────────────────────────────────────────────
document.getElementById('size-slider').addEventListener('input', function () {
  state.size = +this.value;
  document.getElementById('size-val').textContent = this.value + 'px';
});

document.getElementById('opacity-slider').addEventListener('input', function () {
  state.opacity = this.value / 100;
  document.getElementById('opacity-val').textContent = this.value + '%';
});

// ── Color picker ──────────────────────────────────────────────
document.getElementById('color-picker-input').addEventListener('input', function () {
  state.color = this.value;
  refreshSwatches();
});

// ── Actions ───────────────────────────────────────────────────
document.getElementById('btn-undo').addEventListener('click', () => {
  if (state.strokes.length) {
    state.redoStack.push(state.strokes.pop());
    redraw();
    updateCounts();
  }
});

document.getElementById('btn-redo').addEventListener('click', () => {
  if (state.redoStack.length) {
    state.strokes.push(state.redoStack.pop());
    redraw();
    updateCounts();
  }
});

document.getElementById('btn-clear').addEventListener('click', () => {
  if (confirm('Effacer tous les tracés de cette map ?')) {
    state.strokes   = [];
    state.redoStack = [];
    redraw();
    updateCounts();
  }
});

document.getElementById('btn-save').addEventListener('click', () => {
  const merge  = document.createElement('canvas');
  merge.width  = canvas.width;
  merge.height = canvas.height;
  const mctx   = merge.getContext('2d');
  mctx.drawImage(mapImg, 0, 0, canvas.width, canvas.height);
  mctx.drawImage(canvas, 0, 0);
  const a      = document.createElement('a');
  a.href       = merge.toDataURL('image/png');
  a.download   = `strat_${MAPS[state.mapIndex].name.toLowerCase().replace(' ', '_')}.png`;
  a.click();
});

// Keyboard shortcuts
document.addEventListener('keydown', e => {
  if (e.target === textInput) return;
  if (e.ctrlKey || e.metaKey) {
    if (e.key === 'z' && !e.shiftKey) { e.preventDefault(); document.getElementById('btn-undo').click(); }
    if (e.key === 'z' &&  e.shiftKey) { e.preventDefault(); document.getElementById('btn-redo').click(); }
    if (e.key === 'y') { e.preventDefault(); document.getElementById('btn-redo').click(); }
  }
  // Tool shortcuts
  const shortcuts = { p: 'pen', l: 'line', a: 'arrow', r: 'rect', c: 'circle', t: 'text', e: 'eraser' };
  if (shortcuts[e.key] && !e.ctrlKey && !e.metaKey) {
    const btn = document.getElementById(`btn-${shortcuts[e.key]}`);
    if (btn) btn.click();
  }
});

// ── Status Update ─────────────────────────────────────────────
function updateCounts() {
  const n = state.strokes.length;
  strokeCount.textContent = `${n} tracé${n !== 1 ? 's' : ''}`;
  updateMapCountBadge(state.mapIndex);
}

// ── Helpers ───────────────────────────────────────────────────
function hexToRgb(hex) {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `${r}, ${g}, ${b}`;
}

// ── Window resize ─────────────────────────────────────────────
window.addEventListener('resize', () => {
  if (mapImg.complete && mapImg.naturalWidth > 0) {
    resizeCanvas();
    redraw();
  }
});

// ── Init ──────────────────────────────────────────────────────
buildMapList();
buildSwatches();
loadCurrentMap();
