/* Editor fuer den Stickdatei-Generator: mehrere Elemente im Rahmen, Einstellungen pro Element und Farbe. */
{
const E = window.StickEngine;
const $ = id => document.getElementById(id);
const cv = $('cv'), ctx = cv.getContext('2d');
const inClaude = !!(window.claude && window.claude.use);
let downloads = null, view = 'st', prog = 1, playing = 0, combo = null, drag = null, uid = 1;

const HOOPS = { '40x60': [40, 60], '100x100': [100, 100], '130x180': [130, 180], '200x200': [200, 200], '300x200': [300, 200], '360x200': [360, 200] };
const FONTS = [['Montserrat', 800, 'Montserrat fett'], ['Anton', 400, 'Anton'], ['Bebas Neue', 400, 'Bebas Neue'], ['Fredoka', 600, 'Fredoka rund'], ['Rubik Mono One', 400, 'Rubik Mono'], ['Playfair Display', 700, 'Playfair Serif'], ['Lobster', 400, 'Lobster'], ['Pacifico', 400, 'Pacifico'], ['Dancing Script', 700, 'Dancing Script'], ['Caveat Brush', 400, 'Caveat Brush'], ['Permanent Marker', 400, 'Permanent Marker']];
const TYPES = [['auto', 'Auto'], ['fill', 'Füllung'], ['satin', 'Satin'], ['run', 'Kontur'], ['bean', 'Kontur 3×']];

let S = { name: 'Motiv', hoop: '100x100', els: [], sel: null };

const thread = i => E.PEC.find(p => p[0] === i) || [0, '#000000', '?'];
const sel = () => S.els.find(e => e.id === S.sel);
function msg(t) { $('msg').textContent = t; }
function opt(selEl, list, val) { selEl.innerHTML = ''; for (const [v, t] of list) { const o = document.createElement('option'); o.value = v; o.textContent = t; selEl.append(o); } selEl.value = String(val); }
const threadList = extra => (extra ? [extra] : []).concat(E.PEC.map(p => [p[0], p[2] + ' (' + p[0] + ')']));

// ---------- Elemente ----------
function newEl(kind, extra) {
  const [hw, hh] = HOOPS[S.hoop];
  return Object.assign({ id: uid++, kind, x: 0, y: 0, size: Math.round(Math.min(hw, hh) * 0.8), sizeBy: 'w', rot: 0, mirror: false,
    txt: { text: 'Happy\nBirthday', font: 0, align: 'center', arc: 0, spacing: 0, thread: 20 },
    ana: { colors: 6, bg: 'auto', tol: 60, detail: 0.8 },
    st: { density: 0.4, satin: true, satMax: 3 },
    cc: {},
    fr: { border: 0, type: 'satin', thread: 20, gap: 1.5, patch: 0, applique: false, appThread: 5 } }, extra || {});
}
const dirtyAna = el => { el._an = null; el._d = null; };
const dirtyGen = el => { el._d = null; };

function loadImage(url) { return new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = url; }); }

async function sourceOf(el) {
  if (el.kind === 'img') { if (!el._img) el._img = await loadImage(el.data); return { el: el._img, w: el._img.naturalWidth, h: el._img.naturalHeight }; }
  return textCanvas(el.txt);
}

async function textCanvas(t) {
  const [fam, wt] = FONTS[t.font] || FONTS[0], px = 200, f = wt + ' ' + px + 'px "' + fam + '"';
  let lines = t.text.split('\n').map(s => s.trimEnd());
  while (lines.length && !lines[0].trim()) lines.shift();
  while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
  if (!lines.length) throw new Error('Bitte einen Text eingeben.');
  try { await document.fonts.load(f, lines.join('')); } catch (e) {}
  const m = document.createElement('canvas').getContext('2d'); m.font = f;
  const sp = (t.spacing || 0) * px / 100;
  const glyphs = l => { let pos = 0; return [...l].map(ch => { const w = m.measureText(ch).width; const g = { ch, pos, w }; pos += w + sp; return g; }); };
  const lineW = gs => gs.length ? gs[gs.length - 1].pos + gs[gs.length - 1].w : 0;
  const c = document.createElement('canvas'), x = () => c.getContext('2d');
  if (t.arc && Math.abs(t.arc) >= 5) {
    const gs = glyphs(lines.join(' ')), W = lineW(gs), th = Math.abs(t.arc) * Math.PI / 180, R = W / th, up = t.arc > 0;
    const half = th / 2, ext = R * Math.sin(Math.min(half, Math.PI / 2)) + px, hgt = R * (1 - Math.cos(Math.min(half, Math.PI))) + px * 2;
    c.width = Math.ceil(2 * ext); c.height = Math.ceil(Math.min(hgt, 2 * R + 2 * px));
    const g = x(); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#000'; g.font = f; g.textAlign = 'center'; g.textBaseline = 'middle';
    const cx = c.width / 2, cy = up ? px + R : c.height - px - R;
    for (const gl of gs) { const phi = -half + (gl.pos + gl.w / 2) / R;
      const gx = cx + R * Math.sin(phi), gy = up ? cy - R * Math.cos(phi) : cy + R * Math.cos(phi);
      g.save(); g.translate(gx, gy); g.rotate(up ? phi : -phi); g.fillText(gl.ch, 0, 0); g.restore(); }
    return { el: c, w: c.width, h: c.height };
  }
  const L = lines.map(glyphs), wmax = Math.max(...L.map(lineW)), lh = px * 1.2;
  c.width = Math.ceil(wmax + px * 0.8); c.height = Math.ceil(lh * lines.length + px * 0.8);
  const g = x(); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#000'; g.font = f; g.textBaseline = 'middle'; g.textAlign = 'left';
  L.forEach((gs, i) => { const w = lineW(gs), x0 = t.align === 'left' ? px * 0.4 : t.align === 'right' ? c.width - px * 0.4 - w : (c.width - w) / 2;
    for (const gl of gs) g.fillText(gl.ch, x0 + gl.pos, px * 0.4 + lh * (i + 0.5)); });
  return { el: c, w: c.width, h: c.height };
}

async function analyzeEl(el) {
  const s = await sourceOf(el), isT = el.kind === 'txt';
  const o = { colors: isT ? 1 : el.ana.colors, background: isT ? 'auto' : el.ana.bg, bgTol: isT ? 100 : el.ana.tol, minArea: el.ana.detail };
  const k = Math.min(1, 400 / Math.max(s.w, s.h)), sc = document.createElement('canvas');
  sc.width = Math.max(1, Math.round(s.w * k)); sc.height = Math.max(1, Math.round(s.h * k));
  const sx = sc.getContext('2d', { willReadFrequently: true }); sx.fillStyle = '#fff'; sx.fillRect(0, 0, sc.width, sc.height); sx.drawImage(s.el, 0, 0, sc.width, sc.height);
  const fb = E.foregroundBox(sx.getImageData(0, 0, sc.width, sc.height), o), pad = 0.01;
  const crop = [Math.max(0, fb[0] - pad) * s.w, Math.max(0, fb[1] - pad) * s.h, Math.min(1, fb[2] + pad) * s.w, Math.min(1, fb[3] + pad) * s.h];
  const cw = crop[2] - crop[0], ch = crop[3] - crop[1], byH = el.sizeBy === 'h';
  const target = Math.max(5, Math.min(360, +el.size || 80)), widthFor = t => byH ? t * cw / ch : t;
  const run = wmm => {
    let mpp = 0.2, W = Math.round(wmm / mpp), H = Math.round(W * ch / cw);
    if (W * H > 1.5e6) { const f = Math.sqrt(1.5e6 / (W * H)); W = Math.round(W * f); H = Math.round(H * f); mpp = wmm / W; }
    const c2 = document.createElement('canvas'); c2.width = W; c2.height = H;
    const g = c2.getContext('2d', { willReadFrequently: true }); g.drawImage(s.el, crop[0], crop[1], cw, ch, 0, 0, W, H);
    el._srcCanvas = c2; el._an = E.analyze(g.getImageData(0, 0, W, H), Object.assign({}, o, { mmPerPx: mpp }));
  };
  run(widthFor(target));
  const an = el._an; let x0 = an.w, x1 = -1, y0 = an.h, y1 = -1;
  for (let i = 0; i < an.label.length; i++) if (an.label[i] !== 255) { const x = i % an.w, y = (i / an.w) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  const real = byH ? (y1 - y0 + 1) * an.mmPerPx : (x1 - x0 + 1) * an.mmPerPx;
  if (x1 >= 0 && Math.abs(real - target) / target > 0.015) run(Math.min(420, widthFor(target) * target / real));
  if (isT) el._an.colors.forEach((c, i) => { if (!el.cc[i]) el.cc[i] = {}; if (c.isBg) el.cc[i].thread = 0; else el.cc[i].thread = el.txt.thread; });
}

function genEl(el) {
  const an = el._an, threads = an.colors.map((c, k) => el.cc[k] && el.cc[k].thread != null ? +el.cc[k].thread : null);
  const cfg = {}; an.colors.forEach((c, k) => { const q = el.cc[k] || {}; cfg[k] = { type: q.type || 'auto', angle: q.angle === 'auto' || q.angle == null ? null : q.angle, spacing: q.spacing || null }; });
  el._d = E.generate(an, { spacing: el.st.density, threads, colorCfg: cfg, satin: el.st.satin, satinMax: el.st.satMax,
    border: el.fr.border, borderType: el.fr.type, borderThread: el.fr.thread, borderGap: el.fr.gap, patchThread: el.fr.patch,
    applique: el.fr.applique, appliqueThread: el.fr.appThread, name: S.name });
}

let busy = false;
async function update() {
  if (busy) { update.again = true; return; }
  busy = true;
  try {
    for (const el of S.els) {
      if (!el._an) { msg('Berechne ' + label(el) + ' …'); await new Promise(r => setTimeout(r, 20)); await analyzeEl(el); el._d = null; }
      if (!el._d) { await new Promise(r => setTimeout(r, 0)); genEl(el); }
    }
    recompose();
    msg(S.els.length ? (combo.count ? 'Fertig. Ziehe Elemente im Rahmen, um sie zu verschieben.' : 'Es bleiben keine Stiche übrig.') : 'Füge ein Bild oder einen Text hinzu.');
  } catch (err) { msg('Fehler: ' + err.message); console.error(err); }
  busy = false;
  if (update.again) { update.again = false; update(); }
}

function recompose() {
  combo = E.compose(S.els.filter(e => e._d).map(e => ({ design: e._d, x: e.x, y: e.y, rot: e.rot, mirror: e.mirror })), fileBase());
  prog = 1; $('prog').value = 1000; stopPlay();
  render(); showStats(); panel(); save();
}

const label = el => el.kind === 'txt' ? '„' + (el.txt.text.split('\n')[0] || 'Text').slice(0, 14) + '“' : (el.name || 'Bild');

// ---------- Zeichnen ----------
let geo = null;
function render() {
  const W = cv.width, H = cv.height; ctx.clearRect(0, 0, W, H);
  const [hw, hh] = HOOPS[S.hoop];
  let ext = [hw / 2 + 5, hh / 2 + 5];
  if (combo && combo.count) ext = [Math.max(ext[0], Math.abs(combo.box[0]) + 3, Math.abs(combo.box[2]) + 3), Math.max(ext[1], Math.abs(combo.box[1]) + 3, Math.abs(combo.box[3]) + 3)];
  const sc = Math.min(W / (2 * ext[0]), H / (2 * ext[1])), cx = W / 2, cy = H / 2;
  geo = { sc, cx, cy };
  const P = (x, y) => [cx + x * sc, cy + y * sc];
  // Rahmen
  ctx.fillStyle = getComputedStyle($('hoopProbe')).backgroundColor || '#fff';
  const [ax, ay] = P(-hw / 2, -hh / 2); ctx.fillRect(ax, ay, hw * sc, hh * sc);
  ctx.strokeStyle = 'rgba(128,128,128,.25)'; ctx.lineWidth = 1;
  for (let g = -Math.floor(hw / 20) * 10; g <= hw / 2; g += 10) { const [x] = P(g, 0); ctx.beginPath(); ctx.moveTo(x, ay); ctx.lineTo(x, ay + hh * sc); ctx.stroke(); }
  for (let g = -Math.floor(hh / 20) * 10; g <= hh / 2; g += 10) { const [, y] = P(0, g); ctx.beginPath(); ctx.moveTo(ax, y); ctx.lineTo(ax + hw * sc, y); ctx.stroke(); }
  ctx.strokeStyle = '#c8371e'; ctx.lineWidth = 2; ctx.strokeRect(ax, ay, hw * sc, hh * sc);
  if (view === 'or') { for (const el of S.els) if (el._srcCanvas && el._d) drawSrc(el); }
  else if (combo) {
    if (view === 'both') { ctx.globalAlpha = 0.35; for (const el of S.els) if (el._srcCanvas && el._d) drawSrc(el); ctx.globalAlpha = 1; }
    const limit = Math.round(combo.count * prog); let ci = 0, last = null, n = 0, lastPt = null;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(0.8, 0.35 * sc);
    ctx.strokeStyle = thread(combo.colors[0])[1]; ctx.beginPath();
    for (const [x, y, c] of combo.stitches) {
      if (c === 's') { if (n++ >= limit) break; const px = cx + x / 10 * sc, py = cy + y / 10 * sc; if (last) ctx.lineTo(px, py); else ctx.moveTo(px, py); last = lastPt = [px, py]; }
      else { last = null; if (c === 'c') { ctx.stroke(); ci++; ctx.strokeStyle = thread(combo.colors[ci])[1]; ctx.beginPath(); } }
    }
    ctx.stroke();
    if (prog < 1 && lastPt) { ctx.fillStyle = '#c8371e'; ctx.beginPath(); ctx.arc(lastPt[0], lastPt[1], 7, 0, 7); ctx.fill(); }
  }
  const s = sel(); if (s && s._d && prog >= 1) { const c = corners(s); ctx.setLineDash([8, 6]); ctx.strokeStyle = '#c8371e'; ctx.lineWidth = 2; ctx.beginPath(); c.forEach(([x, y], i) => { const [px, py] = P(x, y); i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }); ctx.closePath(); ctx.stroke(); ctx.setLineDash([]); }
}
function drawSrc(el) {
  const { sc, cx, cy } = geo, d = el._d, w = el._srcCanvas.width * el._an.mmPerPx, h = el._srcCanvas.height * el._an.mmPerPx;
  ctx.save(); ctx.translate(cx + el.x * sc, cy + el.y * sc); ctx.rotate(el.rot * Math.PI / 180); if (el.mirror) ctx.scale(-1, 1);
  ctx.drawImage(el._srcCanvas, -w / 2 * sc, -h / 2 * sc, w * sc, h * sc); ctx.restore();
}
function corners(el) {
  const w = el._d.widthMM / 2, h = el._d.heightMM / 2, a = el.rot * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  return [[-w, -h], [w, -h], [w, h], [-w, h]].map(([x, y]) => [x * c - y * s + el.x, x * s + y * c + el.y]);
}
function hit(mx, my) {
  for (let i = S.els.length - 1; i >= 0; i--) { const el = S.els[i]; if (!el._d) continue;
    const a = -el.rot * Math.PI / 180, dx = mx - el.x, dy = my - el.y, lx = dx * Math.cos(a) - dy * Math.sin(a), ly = dx * Math.sin(a) + dy * Math.cos(a);
    if (Math.abs(lx) <= el._d.widthMM / 2 + 2 && Math.abs(ly) <= el._d.heightMM / 2 + 2) return el; }
  return null;
}
const toMM = e => { const r = cv.getBoundingClientRect(), x = (e.clientX - r.left) * cv.width / r.width, y = (e.clientY - r.top) * cv.height / r.height; return [(x - geo.cx) / geo.sc, (y - geo.cy) / geo.sc]; };
cv.addEventListener('pointerdown', e => {
  if (!geo) return; const [mx, my] = toMM(e), el = hit(mx, my);
  if (el) { S.sel = el.id; drag = { el, mx, my, x: el.x, y: el.y, moved: false }; cv.setPointerCapture(e.pointerId); e.preventDefault(); render(); panel(); }
});
cv.addEventListener('pointermove', e => { if (!drag) return; const [mx, my] = toMM(e);
  drag.el.x = Math.round((drag.x + mx - drag.mx) * 2) / 2; drag.el.y = Math.round((drag.y + my - drag.my) * 2) / 2; drag.moved = true;
  combo = E.compose(S.els.filter(x => x._d).map(x => ({ design: x._d, x: x.x, y: x.y, rot: x.rot, mirror: x.mirror })), fileBase()); render(); });
const endDrag = () => { if (drag && drag.moved) recompose(); drag = null; };
cv.addEventListener('pointerup', endDrag); cv.addEventListener('pointercancel', endDrag);

// ---------- Statistik ----------
function showStats() {
  const d = combo, st = $('stats');
  if (!d || !d.count) { st.hidden = true; $('warn').textContent = ''; $('dl').disabled = true; $('playRow').hidden = true; return; }
  const min = d.count / 700 + d.trims * 5 / 60 + d.colorChanges * 15 / 60;
  const items = [[d.widthMM.toFixed(0) + ' × ' + d.heightMM.toFixed(0) + ' mm', 'Gesamtgröße'], [d.count.toLocaleString('de-DE'), 'Stiche'], [String(d.colors.length), 'Farbblöcke'], [String(d.trims), 'Fadenschnitte'], ['ca. ' + Math.max(1, Math.round(min)) + ' min', 'Stickzeit']];
  st.hidden = false; st.innerHTML = '';
  for (const [b, s] of items) { const div = document.createElement('div'), B = document.createElement('b'), Sp = document.createElement('span'); B.textContent = b; Sp.textContent = s; div.append(B, Sp); st.append(div); }
  const [hw, hh] = HOOPS[S.hoop], warn = [];
  if (d.box[0] < -hw / 2 - 0.1 || d.box[2] > hw / 2 + 0.1 || d.box[1] < -hh / 2 - 0.1 || d.box[3] > hh / 2 + 0.1) warn.push('Ein Teil liegt außerhalb des Rahmens ' + hw + ' × ' + hh + ' mm (rote Linie). Verschieben, verkleinern oder größeren Rahmen wählen.');
  if (new Set(d.colors).size > 10) warn.push('Mehr als 10 verschiedene Garne: die Maschine hat nur 10 Nadeln.');
  if (d.count > 80000) warn.push('Sehr viele Stiche. Kleiner machen oder Dichte „leicht“ wählen.');
  $('warn').textContent = warn.join(' ');
  $('dl').disabled = inClaude && !downloads; $('playRow').hidden = false;
  // Garnliste fuer die Maschine
  const ul = $('seq'); ul.innerHTML = '';
  d.colors.forEach((t, i) => { const li = document.createElement('li'), sw = document.createElement('span'), tx = document.createElement('span');
    sw.className = 'sw sm'; sw.style.background = thread(t)[1]; tx.textContent = (i + 1) + '. ' + thread(t)[2] + ' (' + t + ')' + (i > 0 && d.colors[i - 1] === t ? ' – Stopp (Applikation)' : ''); li.append(sw, tx); ul.append(li); });
}

// ---------- Seitenleiste ----------
function panel() {
  // Elementliste
  const list = $('els'); list.innerHTML = '';
  S.els.forEach(el => { const b = document.createElement('button'); b.className = 'chip'; b.setAttribute('aria-pressed', String(el.id === S.sel)); b.textContent = (el.kind === 'txt' ? 'T ' : '▣ ') + label(el);
    b.addEventListener('click', () => { S.sel = el.id; render(); panel(); }); list.append(b); });
  const el = sel(); $('elPanel').hidden = !el; $('noSel').hidden = !!el; if (!el) return;
  $('elKind').textContent = el.kind === 'txt' ? 'Text' : 'Bild';
  $('imgOpts').hidden = el.kind !== 'img'; $('imgMore').hidden = el.kind !== 'img'; $('txtOpts').hidden = el.kind !== 'txt';
  const setv = (id, v) => { const e = $(id); if (e.type === 'checkbox') e.checked = !!v; else if (document.activeElement !== e) e.value = String(v); };
  setv('eSize', el.size); setv('eSizeBy', el.sizeBy); setv('eRot', el.rot); $('eRotOut').textContent = el.rot + '°'; setv('eMir', el.mirror ? '1' : '0');
  setv('eX', el.x); setv('eY', el.y);
  setv('eColors', el.ana.colors); $('eColorsOut').textContent = el.ana.colors; setv('eBg', el.ana.bg); setv('eTol', el.ana.tol); $('eTolOut').textContent = el.ana.tol; setv('eDetail', el.ana.detail);
  setv('tText', el.txt.text); setv('tFont', el.txt.font); setv('tAlign', el.txt.align); setv('tArc', el.txt.arc); $('tArcOut').textContent = el.txt.arc + '°'; setv('tSpace', el.txt.spacing); $('tSpaceOut').textContent = el.txt.spacing; setv('tThread', el.txt.thread);
  setv('sDensity', el.st.density); setv('sSatin', el.st.satin); setv('sSatMax', el.st.satMax); $('sSatOut').textContent = String(el.st.satMax).replace('.', ',');
  setv('fBorder', el.fr.border); setv('fType', el.fr.type); setv('fThread', el.fr.thread); setv('fGap', el.fr.gap); setv('fPatch', el.fr.patch); setv('fApp', el.fr.applique); setv('fAppThread', el.fr.appThread);
  // Farben
  const ul = $('colorList'); ul.innerHTML = '';
  if (!el._an || !el._d) return;
  const ord = el._an.colors.map((c, k) => k).sort((a, b) => { const pa = el._d.layerOrder.indexOf(a), pb = el._d.layerOrder.indexOf(b); return (pa < 0 ? 99 : pa) - (pb < 0 ? 99 : pb); });
  ord.forEach(k => { const c = el._an.colors[k];
    const q = el.cc[k] || (el.cc[k] = {}), cur = q.thread != null ? +q.thread : c.thread, pos = el._d.layerOrder.indexOf(k);
    const li = document.createElement('li'), top = document.createElement('div'), num = document.createElement('span'), sw = document.createElement('span');
    top.className = 'ctop'; num.className = 'num'; num.textContent = pos >= 0 ? (pos + 1) + '.' : '–';
    sw.className = 'sw' + (cur ? '' : ' off'); if (cur) sw.style.background = thread(cur)[1];
    const ts = document.createElement('select'); ts.setAttribute('aria-label', 'Garn Farbe ' + (k + 1)); opt(ts, threadList([0, '— nicht sticken —']), cur);
    ts.addEventListener('change', () => { q.thread = +ts.value; dirtyGen(el); update(); });
    top.append(num, sw, ts); li.append(top);
    if (cur) {
      const row = document.createElement('div'); row.className = 'crow';
      const ty = document.createElement('select'); ty.setAttribute('aria-label', 'Stichart Farbe ' + (k + 1)); opt(ty, TYPES, q.type || 'auto');
      const an = document.createElement('select'); an.setAttribute('aria-label', 'Stichwinkel Farbe ' + (k + 1)); opt(an, [['auto', '∠ auto']].concat([0, 15, 30, 45, 60, 75, 90, 105, 120, 135, 150, 165].map(a => [a, a + '°'])), q.angle == null ? 'auto' : q.angle);
      const de = document.createElement('select'); de.setAttribute('aria-label', 'Dichte Farbe ' + (k + 1)); opt(de, [['', 'Dichte'], ['0.3', 'sehr dicht'], ['0.35', 'dicht'], ['0.45', 'locker'], ['0.6', 'leicht']], q.spacing || '');
      ty.addEventListener('change', () => { q.type = ty.value; dirtyGen(el); update(); });
      an.addEventListener('change', () => { q.angle = an.value === 'auto' ? null : +an.value; dirtyGen(el); update(); });
      de.addEventListener('change', () => { q.spacing = de.value ? +de.value : null; dirtyGen(el); update(); });
      row.append(ty, an, de); li.append(row);
    }
    if (c.isBg) { const n = document.createElement('div'); n.className = 'hint'; n.textContent = 'Eingeschlossene Flächen in Hintergrundfarbe (Augen, Löcher). „nicht sticken“ lässt sie frei.'; li.append(n); }
    ul.append(li);
  });
}

// Felder binden: [id, Pfad, Art der Aenderung]
const bind = (id, apply, kind, ev) => $(id).addEventListener(ev || 'change', () => { const el = sel(); if (!el) return; apply(el, $(id).type === 'checkbox' ? $(id).checked : $(id).value);
  if (kind === 'ana') dirtyAna(el); else if (kind === 'gen') dirtyGen(el); if (kind === 'pos') { recompose(); } else update(); });
bind('eSize', (e, v) => { e.size = Math.max(5, Math.min(360, +v || 80)); }, 'ana');
bind('eSizeBy', (e, v) => { e.sizeBy = v; }, 'ana');
bind('eRot', (e, v) => { e.rot = +v; $('eRotOut').textContent = v + '°'; }, 'pos', 'input');
bind('eMir', (e, v) => { e.mirror = v === '1'; }, 'pos');
bind('eX', (e, v) => { e.x = +v || 0; }, 'pos');
bind('eY', (e, v) => { e.y = +v || 0; }, 'pos');
bind('eColors', (e, v) => { e.ana.colors = +v; e.cc = {}; }, 'ana');
$('eColors').addEventListener('input', () => { $('eColorsOut').textContent = $('eColors').value; });
bind('eBg', (e, v) => { e.ana.bg = v; e.cc = {}; }, 'ana');
bind('eTol', (e, v) => { e.ana.tol = +v; e.cc = {}; }, 'ana');
$('eTol').addEventListener('input', () => { $('eTolOut').textContent = $('eTol').value; });
bind('eDetail', (e, v) => { e.ana.detail = +v; }, 'ana');
bind('tText', (e, v) => { e.txt.text = v; }, 'ana');
bind('tFont', (e, v) => { e.txt.font = +v; }, 'ana');
bind('tAlign', (e, v) => { e.txt.align = v; }, 'ana');
bind('tArc', (e, v) => { e.txt.arc = +v; }, 'ana');
$('tArc').addEventListener('input', () => { $('tArcOut').textContent = $('tArc').value + '°'; });
bind('tSpace', (e, v) => { e.txt.spacing = +v; }, 'ana');
$('tSpace').addEventListener('input', () => { $('tSpaceOut').textContent = $('tSpace').value; });
bind('tThread', (e, v) => { e.txt.thread = +v; for (const k in e.cc) if (e.cc[k].thread) e.cc[k].thread = +v; }, 'gen');
bind('sDensity', (e, v) => { e.st.density = +v; }, 'gen');
bind('sSatin', (e, v) => { e.st.satin = v; }, 'gen');
bind('sSatMax', (e, v) => { e.st.satMax = +v; }, 'gen');
$('sSatMax').addEventListener('input', () => { $('sSatOut').textContent = $('sSatMax').value.replace('.', ','); });
bind('fBorder', (e, v) => { e.fr.border = +v; }, 'gen');
bind('fType', (e, v) => { e.fr.type = v; if (!e.fr.border) e.fr.border = 3; }, 'gen');
bind('fThread', (e, v) => { e.fr.thread = +v; }, 'gen');
bind('fGap', (e, v) => { e.fr.gap = +v; }, 'gen');
bind('fPatch', (e, v) => { e.fr.patch = +v; }, 'gen');
bind('fApp', (e, v) => { e.fr.applique = v; if (v && !e.fr.border) { e.fr.border = 3; e.fr.type = 'satin'; } }, 'gen');
bind('fAppThread', (e, v) => { e.fr.appThread = +v; }, 'gen');

$('eCenter').addEventListener('click', () => { const el = sel(); if (!el) return; el.x = 0; el.y = 0; recompose(); });
$('eDup').addEventListener('click', () => { const el = sel(); if (!el) return; const c = Object.assign({}, JSON.parse(JSON.stringify(strip(el))), { id: uid++, x: el.x + 10, y: el.y + 10 });
  c._img = el._img; c._an = el._an; c._srcCanvas = el._srcCanvas; c._d = el._d; S.els.push(c); S.sel = c.id; recompose(); });
$('eDel').addEventListener('click', () => { const i = S.els.findIndex(e => e.id === S.sel); if (i < 0) return; S.els.splice(i, 1); S.sel = S.els.length ? S.els[S.els.length - 1].id : null; recompose(); });
$('eUp').addEventListener('click', () => move(1)); $('eDown').addEventListener('click', () => move(-1));
function move(d) { const i = S.els.findIndex(e => e.id === S.sel), j = i + d; if (i < 0 || j < 0 || j >= S.els.length) return; [S.els[i], S.els[j]] = [S.els[j], S.els[i]]; recompose(); }

// Hinzufuegen
$('file').addEventListener('change', async e => {
  const f = e.target.files[0]; if (!f) return; e.target.value = '';
  try {
    const url = URL.createObjectURL(f), im = await loadImage(url);
    // verkleinert speichern, damit Projekte in den Speicher passen
    const k = Math.min(1, 1600 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas');
    c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
    const el = newEl('img', { data: c.toDataURL('image/png'), name: E.asciiName(f.name.replace(/\.[^.]+$/, '')).slice(0, 16) });
    if (S.name === 'Motiv' && !S.els.length) { S.name = el.name; $('name').value = S.name; }
    S.els.push(el); S.sel = el.id; panel(); update();
  } catch (err) { msg('Dieses Bild kann der Browser nicht lesen. Bitte als JPG oder PNG versuchen.'); }
});
$('addTxt').addEventListener('click', () => { const el = newEl('txt'); if (S.els.length) el.y = 25; el.size = Math.round(HOOPS[S.hoop][0] * 0.7); S.els.push(el); S.sel = el.id; panel(); update(); });

$('name').addEventListener('change', () => { S.name = $('name').value || 'Motiv'; save(); });
$('hoop').addEventListener('change', () => { S.hoop = $('hoop').value; render(); showStats(); save(); });

// ---------- Ansicht + Abspielen ----------
for (const [id, v] of [['vSt', 'st'], ['vOr', 'or'], ['vBoth', 'both']]) $(id).addEventListener('click', () => { view = v; for (const b of ['vSt', 'vOr', 'vBoth']) $(b).setAttribute('aria-pressed', String(b === id)); render(); });
function stopPlay() { if (playing) cancelAnimationFrame(playing); playing = 0; $('play').textContent = '▶ Abspielen'; }
$('play').addEventListener('click', () => {
  if (playing) { stopPlay(); return; } if (prog >= 1) prog = 0;
  $('play').textContent = '❚❚ Pause'; if (view === 'or') $('vSt').click();
  const t0 = performance.now(), p0 = prog, dur = Math.min(30000, Math.max(8000, combo.count / 2));
  const step = t => { prog = Math.min(1, p0 + (t - t0) / dur); $('prog').value = Math.round(prog * 1000); render(); if (prog < 1) playing = requestAnimationFrame(step); else stopPlay(); };
  playing = requestAnimationFrame(step);
});
$('prog').addEventListener('input', () => { stopPlay(); prog = $('prog').value / 1000; render(); });

// ---------- Speichern / Projekte ----------
const strip = el => { const o = {}; for (const k in el) if (k[0] !== '_') o[k] = el[k]; return o; };
const LS = 'sticken-projekte', CUR = 'sticken-aktuell';
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } } };
let saveT = 0;
function save() { clearTimeout(saveT); saveT = setTimeout(() => { store.set(CUR, { name: S.name, hoop: S.hoop, els: S.els.map(strip) }); }, 400); }
function loadState(st) {
  stopPlay(); S = { name: st.name || 'Motiv', hoop: st.hoop || '100x100', els: (st.els || []).map(e => Object.assign(newEl(e.kind), e, { id: uid++ })), sel: null };
  S.sel = S.els.length ? S.els[0].id : null; $('name').value = S.name; $('hoop').value = S.hoop; combo = null; panel(); update();
}
function projList() {
  const all = store.get(LS) || {}, ul = $('projs'); ul.innerHTML = '';
  const names = Object.keys(all).sort((a, b) => (all[b].t || 0) - (all[a].t || 0));
  if (!names.length) { const li = document.createElement('li'); li.className = 'hint'; li.textContent = 'Noch keine gespeicherten Projekte.'; ul.append(li); }
  for (const n of names) { const li = document.createElement('li'), t = document.createElement('span'), o = document.createElement('button'), d = document.createElement('button');
    t.textContent = n; o.textContent = 'Öffnen'; d.textContent = 'Löschen'; o.className = d.className = 'small';
    o.addEventListener('click', () => { loadState(all[n].s); msg('Projekt „' + n + '“ geöffnet.'); });
    d.addEventListener('click', () => { if (d.dataset.sure) { delete all[n]; store.set(LS, all); projList(); } else { d.dataset.sure = '1'; d.textContent = 'Sicher?'; } });
    li.append(t, o, d); ul.append(li); }
}
$('pSave').addEventListener('click', () => { const all = store.get(LS) || {}, n = S.name || 'Motiv'; all[n] = { t: Date.now(), s: { name: S.name, hoop: S.hoop, els: S.els.map(strip) } };
  $('pMsg').textContent = store.set(LS, all) ? 'Gespeichert als „' + n + '“.' : 'Speicher voll. Bitte alte Projekte löschen.'; projList(); });
$('pNew').addEventListener('click', () => { loadState({ name: 'Motiv', hoop: S.hoop, els: [] }); });

// ---------- Herunterladen ----------
const fileBase = () => E.asciiName(S.name || 'Motiv').replace(/[^A-Za-z0-9_-]+/g, '_') || 'Motiv';
function directDownload(name, bytes) {
  const url = URL.createObjectURL(new Blob([bytes], { type: 'application/octet-stream' }));
  const a = document.createElement('a'); a.href = url; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
}
$('dl').addEventListener('click', async () => {
  if (!combo || !combo.count) return;
  const nm = fileBase(); combo.name = nm;
  const pes = E.writePES(combo), dst = E.writeDST(combo);
  if (!inClaude) { directDownload(nm + '.pes', pes); $('dlDst').hidden = false; $('dlDst').onclick = () => directDownload(nm + '.dst', dst); $('dlMsg').textContent = nm + '.pes gespeichert. PES behält die Farben, DST ist die Reserve.'; return; }
  if (!downloads) return;
  $('dlMsg').textContent = 'Datei wird angeboten …';
  try { await downloads.save({ filename: nm + '.zip', data: new Blob([E.zip([{ name: nm + '.pes', data: pes }, { name: nm + '.dst', data: dst }])]) }); $('dlMsg').textContent = 'Gespeichert: ' + nm + '.zip (enthält .pes und .dst).'; }
  catch (e) { const c = e && e.code; $('dlMsg').textContent = c === 'declined' ? 'Speichern abgebrochen.' : c === 'rate_limited' ? 'Bitte kurz warten und nochmal tippen.' : 'Speichern ging nicht (' + (c || 'Fehler') + ').'; }
});

// ---------- Start ----------
opt($('tFont'), FONTS.map((f, i) => [i, f[2]]), 0);
for (const id of ['tThread', 'fThread']) opt($(id), threadList(), 20);
opt($('fAppThread'), threadList(), 5);
opt($('fPatch'), threadList([0, 'keine']), 0);
opt($('hoop'), Object.keys(HOOPS).map(k => [k, k.replace('x', ' × ') + ' mm']), '100x100');
if (inClaude) { $('dl').textContent = 'PES + DST herunterladen (ZIP)';
  window.claude.use('downloads').then(d => { downloads = d; showStats(); if (!d) $('dlMsg').textContent = 'Herunterladen geht hier nicht. Bitte in der App öffnen.'; }).catch(() => {}); }
else if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
projList();
const last = store.get(CUR);
if (last && last.els && last.els.length) { loadState(last); msg('Letztes Projekt geladen.'); } else { render(); panel(); }
window.__S = () => S; window.__combo = () => combo;
}
