/* Stick-Engine: Bild -> Stiche -> PES/DST. Laeuft im Browser und in Node.
   Koordinaten intern in mm, y nach unten. Dateien in 0,1 mm. */
(function (root) {
  'use strict';

  // Brother-PEC-Garnpalette (Index, Farbe, Name)
  const PEC = [[1,"#0e1f7c","Prussian Blue"],[2,"#0a55a3","Blue"],[3,"#008777","Teal Green"],[4,"#4b6baf","Cornflower Blue"],[5,"#ed171f","Red"],[6,"#d15c00","Reddish Brown"],[7,"#913697","Magenta"],[8,"#e49acb","Light Lilac"],[9,"#915fac","Lilac"],[10,"#9ed67d","Mint Green"],[11,"#e8a900","Deep Gold"],[12,"#feba35","Orange"],[13,"#ffff00","Yellow"],[14,"#70bc1f","Lime Green"],[15,"#ba9800","Brass"],[16,"#a8a8a8","Silver"],[17,"#7d6f00","Russet Brown"],[18,"#ffffb3","Cream Brown"],[19,"#4f5556","Pewter"],[20,"#000000","Black"],[21,"#0b3d91","Ultramarine"],[22,"#770176","Royal Purple"],[23,"#293133","Dark Gray"],[24,"#2a1301","Dark Brown"],[25,"#f64a8a","Deep Rose"],[26,"#b27624","Light Brown"],[27,"#fcbbc5","Salmon Pink"],[28,"#fe370f","Vermilion"],[29,"#f0f0f0","White"],[30,"#6a1c8a","Violet"],[31,"#a8ddc4","Seacrest"],[32,"#2584bb","Sky Blue"],[33,"#feb343","Pumpkin"],[34,"#fff36b","Cream Yellow"],[35,"#d0a660","Khaki"],[36,"#d15400","Clay Brown"],[37,"#66ba49","Leaf Green"],[38,"#134a46","Peacock Blue"],[39,"#878787","Gray"],[40,"#d8ccc6","Warm Gray"],[41,"#435607","Dark Olive"],[42,"#fdd9de","Flesh Pink"],[43,"#f993bc","Pink"],[44,"#003822","Deep Green"],[45,"#b2afd4","Lavender"],[46,"#686ab0","Wisteria Violet"],[47,"#efe3b9","Beige"],[48,"#f73866","Carmine"],[49,"#b54b64","Amber Red"],[50,"#132b1a","Olive Green"],[51,"#c70156","Dark Fuchsia"],[52,"#fe9e32","Tangerine"],[53,"#a8deeb","Light Blue"],[54,"#00673e","Emerald Green"],[55,"#4e2990","Purple"],[56,"#2f7e20","Moss Green"],[57,"#ffcccc","Flesh Pink 2"],[58,"#ffd911","Harvest Gold"],[59,"#095ba6","Electric Blue"],[60,"#f0f970","Lemon Yellow"],[61,"#e3f35b","Fresh Green"],[62,"#ff9900","Orange 2"],[63,"#fff08d","Cream Yellow 2"]];
  const PEC_RGB = {};
  for (const [i, h] of PEC) PEC_RGB[i] = [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

  function cdist(a, b) { // "redmean"-Farbabstand
    const rm = (a[0] + b[0]) / 2, dr = a[0] - b[0], dg = a[1] - b[1], db = a[2] - b[2];
    return (2 + rm / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rm) / 256) * db * db;
  }
  function lab(rgb) {
    const f = v => { v /= 255; return v > 0.04045 ? Math.pow((v + 0.055) / 1.055, 2.4) : v / 12.92; };
    const r = f(rgb[0]), g = f(rgb[1]), b = f(rgb[2]);
    const X = (r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047, Y = r * 0.2126 + g * 0.7152 + b * 0.0722, Z = (r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883;
    const h = t => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
    return [116 * h(Y) - 16, 500 * (h(X) - h(Y)), 200 * (h(Y) - h(Z))];
  }
  const PEC_LAB = {}; for (const [i] of PEC) PEC_LAB[i] = lab(PEC_RGB[i]);
  function nearestThread(rgb) {
    const L = lab(rgb); let best = 20, bd = Infinity;
    for (const [i] of PEC) { const q = PEC_LAB[i]; const d = (L[0] - q[0]) ** 2 + (L[1] - q[1]) ** 2 + (L[2] - q[2]) ** 2; if (d < bd) { bd = d; best = i; } }
    return best;
  }

  // ---------- Bildanalyse ----------
  let seed = 12345;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);

  function blur(rgb, w, h) { // 3x3 Box-Blur auf Float32 RGB
    const out = new Float32Array(rgb.length);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let r = 0, g = 0, b = 0, n = 0;
      for (let dy = -1; dy <= 1; dy++) { const yy = y + dy; if (yy < 0 || yy >= h) continue;
        for (let dx = -1; dx <= 1; dx++) { const xx = x + dx; if (xx < 0 || xx >= w) continue;
          const j = (yy * w + xx) * 3; r += rgb[j]; g += rgb[j + 1]; b += rgb[j + 2]; n++; } }
      const i = (y * w + x) * 3; out[i] = r / n; out[i + 1] = g / n; out[i + 2] = b / n;
    }
    return out;
  }

  function backgroundMask(rgb, alpha, w, h, mode, tol) {
    const N = w * h, bg = new Uint8Array(N);
    for (let i = 0; i < N; i++) if (alpha[i] < 128) bg[i] = 1;
    if (mode === 'none') return { bg, color: null };
    // haeufigste Randfarbe
    const counts = new Map(); let total = 0;
    const border = [];
    for (let x = 0; x < w; x++) { border.push(x, (h - 1) * w + x); }
    for (let y = 0; y < h; y++) { border.push(y * w, y * w + w - 1); }
    for (const i of border) { if (bg[i]) continue; total++;
      const k = (rgb[i * 3] >> 4) << 8 | (rgb[i * 3 + 1] >> 4) << 4 | (rgb[i * 3 + 2] >> 4);
      counts.set(k, (counts.get(k) || 0) + 1); }
    if (!total) return { bg, color: null };
    let bk = 0, bc = 0; for (const [k, c] of counts) if (c > bc) { bc = c; bk = k; }
    // Mittelwert der Randpixel nahe der haeufigsten Farbe
    const ref = [((bk >> 8) & 15) * 16 + 8, ((bk >> 4) & 15) * 16 + 8, (bk & 15) * 16 + 8];
    let s = [0, 0, 0], n = 0;
    for (const i of border) { if (bg[i]) continue; const c = [rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2]];
      if (Math.hypot(c[0] - ref[0], c[1] - ref[1], c[2] - ref[2]) < tol) { s[0] += c[0]; s[1] += c[1]; s[2] += c[2]; n++; } }
    if (n < total * 0.3) return { bg, color: null };
    const col = [s[0] / n, s[1] / n, s[2] / n];
    const near = i => Math.hypot(rgb[i * 3] - col[0], rgb[i * 3 + 1] - col[1], rgb[i * 3 + 2] - col[2]) < tol;
    const stack = [];
    for (const i of border) if (!bg[i] && near(i)) { bg[i] = 1; stack.push(i); }
    for (let i = 0; i < N; i++) if (alpha[i] < 128) stack.push(i);
    while (stack.length) {
      const i = stack.pop(), x = i % w, y = (i / w) | 0;
      const nb = [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < h - 1 ? i + w : -1];
      for (const j of nb) if (j >= 0 && !bg[j] && near(j)) { bg[j] = 1; stack.push(j); }
    }
    return { bg, color: col };
  }

  function kmeans(rgb, idx, k, iters) {
    seed = 12345;
    const n = Math.min(idx.length, 20000), S = new Float32Array(n * 3);
    for (let t = 0; t < n; t++) { const i = idx[Math.floor(t * idx.length / n)]; S[t * 3] = rgb[i * 3]; S[t * 3 + 1] = rgb[i * 3 + 1]; S[t * 3 + 2] = rgb[i * 3 + 2]; }
    const C = [];
    C.push([S[0], S[1], S[2]]);
    const D = new Float64Array(n).fill(Infinity);
    while (C.length < k) {
      const c = C[C.length - 1]; let sum = 0;
      for (let t = 0; t < n; t++) { const d = cdist([S[t * 3], S[t * 3 + 1], S[t * 3 + 2]], c); if (d < D[t]) D[t] = d; sum += D[t]; }
      if (sum === 0) break;
      let r = rnd() * sum, t = 0; for (; t < n - 1; t++) { r -= D[t]; if (r <= 0) break; }
      C.push([S[t * 3], S[t * 3 + 1], S[t * 3 + 2]]);
    }
    const lab = new Int32Array(n);
    for (let it = 0; it < iters; it++) {
      const acc = C.map(() => [0, 0, 0, 0]);
      for (let t = 0; t < n; t++) { const p = [S[t * 3], S[t * 3 + 1], S[t * 3 + 2]]; let b = 0, bd = Infinity;
        for (let c = 0; c < C.length; c++) { const d = cdist(p, C[c]); if (d < bd) { bd = d; b = c; } }
        lab[t] = b; const a = acc[b]; a[0] += p[0]; a[1] += p[1]; a[2] += p[2]; a[3]++; }
      for (let c = 0; c < C.length; c++) if (acc[c][3]) C[c] = [acc[c][0] / acc[c][3], acc[c][1] / acc[c][3], acc[c][2] / acc[c][3]];
    }
    return C;
  }

  // Zusammenhangskomponenten; same(i,j) bestimmt Zugehoerigkeit; eight = 8er-Nachbarschaft
  function components(w, h, member, eight) {
    const comp = new Int32Array(w * h).fill(-1), list = [];
    const stack = [];
    for (let s = 0; s < w * h; s++) {
      if (comp[s] >= 0 || !member(s)) continue;
      const id = list.length, px = [];
      comp[s] = id; stack.push(s);
      while (stack.length) {
        const i = stack.pop(); px.push(i);
        const x = i % w, y = (i / w) | 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue; if (!eight && dx && dy) continue;
          const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
          const j = yy * w + xx; if (comp[j] < 0 && member(j) && sameAs(i, j)) { comp[j] = id; stack.push(j); }
        }
      }
      list.push(px);
    }
    return { comp, list };
    function sameAs() { return true; }
  }

  /* Analyse: liefert Labelkarte + Farben (vor der Stich-Erzeugung, damit die
     Oberflaeche Farben tauschen kann ohne neu zu clustern). */
  function analyze(img, opt) {
    const { width: w, height: h, data } = img;
    const N = w * h;
    let rgb = new Float32Array(N * 3); const alpha = new Uint8Array(N);
    for (let i = 0; i < N; i++) { rgb[i * 3] = data[i * 4]; rgb[i * 3 + 1] = data[i * 4 + 1]; rgb[i * 3 + 2] = data[i * 4 + 2]; alpha[i] = data[i * 4 + 3]; }
    rgb = blur(rgb, w, h);
    const { bg, color: bgCol } = backgroundMask(rgb, alpha, w, h, opt.background || 'auto', opt.bgTol || 60);
    const fgIdx = []; for (let i = 0; i < N; i++) if (!bg[i]) fgIdx.push(i);
    if (!fgIdx.length) throw new Error('Kein Motiv gefunden (alles Hintergrund).');
    let centers = kmeans(rgb, fgIdx, Math.max(1, Math.min(10, opt.colors || 4)), 12);
    // eingeschlossene Flaechen in Hintergrundfarbe bekommen eine eigene Farbe (kann man weglassen)
    let bgK = -1;
    if (bgCol && !centers.some(c => cdist(c, bgCol) < 900)) { bgK = centers.length; centers.push(bgCol); }
    // Zentren -> Garnfarben, gleiche Garne zusammenlegen
    let threads = centers.map(c => nearestThread(c));
    const label = new Uint8Array(N).fill(255);
    for (const i of fgIdx) { const p = [rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2]]; let b = 0, bd = Infinity;
      for (let c = 0; c < centers.length; c++) { const d = cdist(p, centers[c]); if (d < bd) { bd = d; b = c; } } label[i] = b; }
    // Saumpixel am Hintergrund, die naeher an der Hintergrundfarbe liegen -> Hintergrund
    if (bgCol) for (let pass = 0; pass < 2; pass++) {
      const nb = bg.slice();
      for (const i of fgIdx) { if (bg[i]) continue; const x = i % w, y = (i / w) | 0;
        if (!((x > 0 && nb[i - 1]) || (x < w - 1 && nb[i + 1]) || (y > 0 && nb[i - w]) || (y < h - 1 && nb[i + w]))) continue;
        const p = [rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2]];
        if (cdist(p, bgCol) < cdist(p, centers[label[i]])) { bg[i] = 1; label[i] = 255; } }
    }
    const uniq = [...new Set(threads)], remap = threads.map(t => uniq.indexOf(t));
    for (const i of fgIdx) if (label[i] !== 255) label[i] = remap[label[i]];
    const colors = uniq.map(t => ({ thread: t, rgb: centers[threads.indexOf(t)], isBg: bgK >= 0 && threads[bgK] === t && threads.indexOf(t) === bgK }));
    smoothLabels(label, w, h, 2);
    const minPx = Math.max(2, Math.round((opt.minArea || 0.8) / (opt.mmPerPx * opt.mmPerPx)));
    removeSpecks(label, w, h, minPx);
    const area = colors.map(() => 0); for (let i = 0; i < N; i++) if (label[i] !== 255) area[label[i]]++;
    colors.forEach((c, k) => { c.area = area[k] * opt.mmPerPx * opt.mmPerPx; });
    return { w, h, label, colors, mmPerPx: opt.mmPerPx };
  }

  // Rahmen des Motivs (ohne Hintergrund) in Bruchteilen 0..1
  function foregroundBox(img, opt) {
    const { width: w, height: h, data } = img, N = w * h;
    let rgb = new Float32Array(N * 3); const alpha = new Uint8Array(N);
    for (let i = 0; i < N; i++) { rgb[i * 3] = data[i * 4]; rgb[i * 3 + 1] = data[i * 4 + 1]; rgb[i * 3 + 2] = data[i * 4 + 2]; alpha[i] = data[i * 4 + 3]; }
    rgb = blur(rgb, w, h);
    const { bg } = backgroundMask(rgb, alpha, w, h, opt.background || 'auto', opt.bgTol || 60);
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (!bg[y * w + x]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) return [0, 0, 1, 1];
    return [x0 / w, y0 / h, (x1 + 1) / w, (y1 + 1) / h];
  }

  function smoothLabels(label, w, h, passes) {
    for (let p = 0; p < passes; p++) {
      const src = label.slice();
      for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
        const i = y * w + x; if (src[i] === 255) continue;
        const cnt = {}; let best = src[i], bc = 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const l = src[i + dy * w + dx]; if (l === 255) continue; cnt[l] = (cnt[l] || 0) + 1; if (cnt[l] > bc) { bc = cnt[l]; best = l; } }
        if (best !== src[i] && bc >= 5) label[i] = best;
      }
    }
  }

  function removeSpecks(label, w, h, minPx) {
    for (let round = 0; round < 2; round++) {
      const comp = new Int32Array(w * h).fill(-1); const stack = []; let id = 0;
      for (let s = 0; s < w * h; s++) {
        if (comp[s] >= 0) continue; const L = label[s]; const px = [];
        comp[s] = id; stack.push(s);
        while (stack.length) { const i = stack.pop(); px.push(i); const x = i % w, y = (i / w) | 0;
          const nb = [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < h - 1 ? i + w : -1];
          for (const j of nb) if (j >= 0 && comp[j] < 0 && label[j] === L) { comp[j] = id; stack.push(j); } }
        if (px.length < minPx) {
          const cnt = {}; let best = L, bc = 0;
          for (const i of px) { const x = i % w, y = (i / w) | 0;
            const nb = [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < h - 1 ? i + w : -1];
            for (const j of nb) if (j >= 0 && label[j] !== L) { const l = label[j]; cnt[l] = (cnt[l] || 0) + 1; if (cnt[l] > bc) { bc = cnt[l]; best = l; } } }
          for (const i of px) label[i] = best;
        }
        id++;
      }
    }
  }

  // ---------- Stich-Design ----------
  const TIE = 0.4, RUN = 2.5;
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

  class Design {
    constructor() { this.cmds = []; this.pos = null; this.cut = true; this.trims = 0; this.colors = []; }
    _st(p) { if (this.pos && dist(this.pos, p) < 0.3) return; this.cmds.push(['s', p[0], p[1]]); this.pos = p; this.cut = false; }
    stitch(p) { this._st(p); }
    runTo(p, step = RUN) {
      if (!this.pos) { this._st(p); return; }
      const d = dist(this.pos, p), n = Math.max(1, Math.ceil(d / step)), [x0, y0] = this.pos;
      for (let k = 1; k <= n; k++) this._st([x0 + (p[0] - x0) * k / n, y0 + (p[1] - y0) * k / n]);
    }
    tie(toward) {
      const p = this.pos, d = dist(p, toward); if (d < 1e-6) return;
      const q = [p[0] + (toward[0] - p[0]) / d * TIE, p[1] + (toward[1] - p[1]) / d * TIE];
      for (const t of [q, p, q, p]) this.cmds.push(['s', t[0], t[1]]);
    }
    prevPoint() { for (let i = this.cmds.length - 1; i >= 0; i--) { const c = this.cmds[i]; if (c[0] !== 's') break; if (dist([c[1], c[2]], this.pos) > 0.2) return [c[1], c[2]]; } return null; }
    trim() { if (this.cut || !this.pos) return; const pr = this.prevPoint(); if (pr) this.tie(pr); this.cmds.push(['t', this.pos[0], this.pos[1]]); this.trims++; this.cut = true; }
    startAt(p, nxt) {
      this.trim();
      this.cmds.push(['j', p[0], p[1]]); this.cmds.push(['s', p[0], p[1]]); this.pos = p; this.cut = false;
      if (nxt) this.tie(nxt);
    }
    color(thread) { this.trim(); if (this.colors.length) this.cmds.push(['c', this.pos ? this.pos[0] : 0, this.pos ? this.pos[1] : 0]); this.colors.push(thread); this.pos = null; }
    count() { return this.cmds.filter(c => c[0] === 's').length; }
  }

  // Reihen-Scan im gedrehten System. test(x,y) in mm.
  function scanRegions(test, box, ang, spacing) {
    const c = Math.cos(ang), s = Math.sin(ang), step = 0.1;
    const us = [], vs = [];
    for (const [x, y] of [[box[0], box[1]], [box[2], box[1]], [box[0], box[3]], [box[2], box[3]]]) { us.push(x * c + y * s); vs.push(-x * s + y * c); }
    const umin = Math.min(...us) - step, umax = Math.max(...us) + step, vmin = Math.min(...vs), vmax = Math.max(...vs);
    const rows = []; let k = 0;
    for (let v = vmin + spacing / 2; v < vmax; v += spacing, k++) {
      const segs = []; let u0 = null, last = null;
      for (let u = umin; u <= umax; u += step) {
        const inside = test(u * c - v * s, u * s + v * c);
        if (inside && u0 === null) u0 = u;
        if (inside) last = u;
        if (!inside && u0 !== null) { if (last - u0 >= 0.3) segs.push({ a: u0 - step / 2, b: last + step / 2, v, k, used: false }); u0 = null; }
      }
      if (u0 !== null && last - u0 >= 0.3) segs.push({ a: u0 - step / 2, b: last + step / 2, v, k, used: false });
      rows.push(segs);
    }
    const regions = [];
    for (let i = 0; i < rows.length; i++) for (const sg of rows[i]) {
      if (sg.used) continue; const reg = []; let cur = sg, j = i;
      while (cur) { cur.used = true; reg.push(cur); j++; let nx = null;
        if (j < rows.length) for (const t of rows[j]) if (!t.used && t.a < cur.b - 0.15 && t.b > cur.a + 0.15) { nx = t; break; }
        cur = nx; }
      regions.push(reg);
    }
    const toXY = (u, v) => [u * c - v * s, u * s + v * c];
    return { regions, toXY };
  }

  function lineInside(test, p, q) {
    const d = dist(p, q), n = Math.ceil(d / 0.1);
    for (let k = 1; k < n; k++) if (!test(p[0] + (q[0] - p[0]) * k / n, p[1] + (q[1] - p[1]) * k / n)) return false;
    return true;
  }

  // Kuerzester Weg durch die Flaeche (Pixelraster), null wenn keiner
  function gridPath(G, p, q) {
    const { w, h, mpp, inComp } = G;
    const toI = pt => { const x = Math.min(w - 1, Math.max(0, Math.floor(pt[0] / mpp))), y = Math.min(h - 1, Math.max(0, Math.floor(pt[1] / mpp))); return y * w + x; };
    const near = i => { if (inComp(i)) return i; const x = i % w, y = (i / w) | 0;
      for (let r = 1; r <= 3; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < w && yy < h && inComp(yy * w + xx)) return yy * w + xx; } return -1; };
    const s = near(toI(p)), t = near(toI(q)); if (s < 0 || t < 0) return null;
    const prev = G.prev, stamp = ++G.ctr.n, seen = G.seen;
    const queue = [s]; seen[s] = stamp; prev[s] = -1; let found = s === t;
    for (let qi = 0; qi < queue.length && !found; qi++) {
      const i = queue[qi], x = i % w, y = (i / w) | 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue; const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
        const j = yy * w + xx; if (seen[j] === stamp || !inComp(j)) continue;
        seen[j] = stamp; prev[j] = i; queue.push(j); if (j === t) { found = true; break; }
      }
    }
    if (!found) return null;
    const path = []; for (let i = t; i !== -1; i = prev[i]) path.push([(i % w + 0.5) * mpp, (((i / w) | 0) + 0.5) * mpp]);
    path.reverse();
    // vereinfachen: Punkte, zwischen denen die Gerade in der Flaeche bleibt
    const out = [p]; let a = 0;
    while (a < path.length - 1) { let b = Math.min(path.length - 1, a + 40); while (b > a + 1 && !lineInside(G.test, path[a], path[b])) b--; out.push(path[b]); a = b; }
    out.push(q); return out;
  }

  function travel(D, test, q, nxt, G) {
    if (!D.pos) { D.startAt(q, nxt); return; }
    if (dist(D.pos, q) < 0.05) return;
    if (lineInside(test, D.pos, q)) { D.runTo(q); return; }
    if (G) { const path = gridPath(G, D.pos, q); if (path) { let L = 0; for (let i = 1; i < path.length; i++) L += dist(path[i - 1], path[i]);
      if (L < Math.max(15, 4 * dist(D.pos, q))) { for (const pt of path.slice(1)) D.runTo(pt); return; } } }
    D.startAt(q, nxt);
  }

  function emitFill(D, test, box, ang, spacing, mode, G) {
    // mode: 'top' (Satin/Tatami) oder 'under' (grobe Unterlage)
    const { regions, toXY } = scanRegions(test, box, ang, spacing);
    const todo = regions.slice(), TAT = 3.0, SAT = 7.0;
    while (todo.length) {
      let best = null;
      for (const r of todo) for (const rev of [false, true]) {
        const f = r[0], pt = toXY(rev ? f.b : f.a, f.v), d = D.pos ? dist(D.pos, pt) : 0;
        if (!best || d < best.d) best = { d, r, rev, pt };
      }
      todo.splice(todo.indexOf(best.r), 1);
      let ltr = !best.rev;
      best.r.forEach((sg, k) => {
        const a = ltr ? sg.a : sg.b, b = ltr ? sg.b : sg.a, pa = toXY(a, sg.v), pb = toXY(b, sg.v);
        if (k === 0 || !D.pos || dist(D.pos, pa) > 1.5) travel(D, test, pa, pb, G); else D.stitch(pa);
        const L = sg.b - sg.a;
        if (mode === 'under') { D.runTo(pb, 3.0); }
        else {
          if (L > SAT) { // Tatami mit versetztem Raster
            const off = (sg.k % 3) * TAT / 3, sgn = ltr ? 1 : -1;
            const pts = [];
            for (let g = Math.ceil((sg.a - off) / TAT); g * TAT + off < sg.b; g++) { const u = g * TAT + off; if (u > sg.a + 0.8 && u < sg.b - 0.8) pts.push(u); }
            if (sgn < 0) pts.reverse();
            for (const u of pts) D.stitch(toXY(u, sg.v));
          }
          D.stitch(pb);
        }
        ltr = !ltr;
      });
    }
  }

  function pca(px, w, mpp) {
    let sx = 0, sy = 0; for (const i of px) { sx += i % w; sy += (i / w) | 0; }
    const mx = sx / px.length, my = sy / px.length; let cxx = 0, cyy = 0, cxy = 0;
    for (const i of px) { const dx = i % w - mx, dy = ((i / w) | 0) - my; cxx += dx * dx; cyy += dy * dy; cxy += dx * dy; }
    cxx /= px.length; cyy /= px.length; cxy /= px.length;
    const tr = cxx + cyy, det = cxx * cyy - cxy * cxy, disc = Math.sqrt(Math.max(0, tr * tr / 4 - det));
    const l1 = tr / 2 + disc, l2 = Math.max(1e-6, tr / 2 - disc);
    return { major: 0.5 * Math.atan2(2 * cxy, cxx - cyy), ratio: l1 / l2 };
  }

  // ---------- Satin entlang der Mittellinie ----------
  function edt(inside, w, h) { // Abstand (px) jedes Innenpixels zum naechsten Aussenpixel
    const INF = 1e10, g = new Float64Array(w * h), n = Math.max(w, h);
    const f = new Float64Array(n), d = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1);
    for (let i = 0; i < w * h; i++) g[i] = inside[i] ? INF : 0;
    const dt1 = len => { let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF;
      for (let q = 1; q < len; q++) { let s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
        while (s <= z[k]) { k--; s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]); }
        k++; v[k] = q; z[k] = s; z[k + 1] = INF; }
      k = 0; for (let q = 0; q < len; q++) { while (z[k + 1] < q) k++; d[q] = (q - v[k]) * (q - v[k]) + f[v[k]]; } };
    for (let x = 0; x < w; x++) { for (let y = 0; y < h; y++) f[y] = g[y * w + x]; dt1(h); for (let y = 0; y < h; y++) g[y * w + x] = d[y]; }
    for (let y = 0; y < h; y++) { for (let x = 0; x < w; x++) f[x] = g[y * w + x]; dt1(w); for (let x = 0; x < w; x++) g[y * w + x] = Math.sqrt(d[x]); }
    return g;
  }

  function thin(m, w, h) { // Zhang-Suen, Rand muss 0 sein
    const del = []; let changed = true;
    while (changed) { changed = false;
      for (let step = 0; step < 2; step++) { del.length = 0;
        for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; if (!m[i]) continue;
          const p = [m[i - w], m[i - w + 1], m[i + 1], m[i + w + 1], m[i + w], m[i + w - 1], m[i - 1], m[i - w - 1]];
          const B = p.reduce((a, b) => a + b, 0); if (B < 2 || B > 6) continue;
          let A = 0; for (let t = 0; t < 8; t++) if (!p[t] && p[(t + 1) % 8]) A++; if (A !== 1) continue;
          const [p2, , p4, , p6, , p8] = p;
          if (step === 0 ? (p2 * p4 * p6 === 0 && p4 * p6 * p8 === 0) : (p2 * p4 * p8 === 0 && p2 * p6 * p8 === 0)) del.push(i); }
        for (const i of del) m[i] = 0; if (del.length) changed = true; } }
    // Treppenstufen entfernen
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; if (!m[i]) continue;
      const N = m[i - w], E = m[i + 1], S = m[i + w], W = m[i - 1], NE = m[i - w + 1], SE = m[i + w + 1], SW = m[i + w - 1], NW = m[i - w - 1];
      if ((N && E && !S && !W && !SW) || (E && S && !N && !W && !NW) || (S && W && !N && !E && !NE) || (W && N && !S && !E && !SE)) m[i] = 0; }
  }

  // Skelett-Graph: Kanten als Pixelpfade [x,y,halbbreite]
  function skelGraph(sk, dt, w, h) {
    const N8 = [-w - 1, -w, -w + 1, -1, 1, w - 1, w, w + 1];
    const nb = i => N8.map(o => i + o).filter(j => sk[j]);
    const pix = []; for (let i = 0; i < w * h; i++) if (sk[i]) pix.push(i);
    const isNode = new Uint8Array(w * h); for (const i of pix) if (nb(i).length !== 2) isNode[i] = 1;
    const nid = new Int32Array(w * h).fill(-1); let k = 0;
    for (const q of pix) { if (!isNode[q] || nid[q] >= 0) continue; const st = [q]; nid[q] = k;
      while (st.length) { const c = st.pop(); for (const r of nb(c)) if (isNode[r] && nid[r] < 0) { nid[r] = k; st.push(r); } } k++; }
    const seen = new Uint8Array(w * h), edges = [];
    const P = i => [i % w, (i / w) | 0, dt[i]];
    const trace = (start, first) => { const path = [start, first]; let prev = start, cur = first;
      while (!isNode[cur]) { seen[cur] = 1; const nx = nb(cur).filter(r => r !== prev && !path.slice(-3).includes(r));
        if (!nx.length) break; nx.sort((a, b) => (isNode[b] - isNode[a]) || (seen[a] - seen[b])); prev = cur; cur = nx[0]; path.push(cur); if (cur === first) break; }
      return path; };
    for (const q of pix) { if (!isNode[q]) continue;
      for (const r of nb(q)) { if (isNode[r] || seen[r]) continue; const path = trace(q, r), end = path[path.length - 1];
        if (nid[end] < 0) continue; edges.push([nid[q], nid[end], path.map(P)]); } }
    for (const q of pix) { // Ringe ohne Knoten
      if (seen[q] || isNode[q]) continue; isNode[q] = 1; nid[q] = k; const r = nb(q)[0];
      if (r !== undefined) { const path = trace(q, r); if (path[path.length - 1] !== q) path.push(q); edges.push([k, k, path.map(P)]); } k++; }
    return edges;
  }

  function prune(edges) {
    for (let it = 0; it < 2; it++) { const deg = {}; for (const [u, v] of edges) { deg[u] = (deg[u] || 0) + 1; deg[v] = (deg[v] || 0) + 1; }
      edges = edges.filter(([u, v, p]) => { let L = 0; for (let i = 1; i < p.length; i++) L += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
        const hw = Math.max(...p.map(q => q[2])); const leaf = (deg[u] === 1) !== (deg[v] === 1);
        return !(leaf && L < 1.3 * hw + 2 && edges.length > 1); }); }
    return edges;
  }

  function resample(P, step) { // P: [[x,y,wd]] in mm -> gleichmaessig + geglaettet
    const s = [0]; for (let i = 1; i < P.length; i++) s.push(s[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
    const L = s[s.length - 1]; if (L < 1e-6) return [P[0]];
    const n = Math.max(2, Math.ceil(L / step) + 1), Q = []; let j = 0;
    for (let i = 0; i < n; i++) { const t = L * i / (n - 1); while (j < s.length - 2 && s[j + 1] < t) j++;
      const f = (t - s[j]) / Math.max(1e-9, s[j + 1] - s[j]); Q.push([0, 1, 2].map(c => P[j][c] + (P[j + 1][c] - P[j][c]) * f)); }
    const k = 4; if (Q.length <= 2 * k + 1) return Q;
    return Q.map((q, i) => { if (i === 0 || i === Q.length - 1) return q; const a = Math.max(0, i - k), b = Math.min(Q.length, i + k + 1);
      const r = [0, 0, 0]; for (let t = a; t < b; t++) for (let c = 0; c < 3; c++) r[c] += Q[t][c]; return r.map(v => v / (b - a)); });
  }

  function extendEnd(Q, atStart) {
    if (Q.length < 2) return Q; const a = atStart ? Q[0] : Q[Q.length - 1], b = atStart ? Q[Math.min(3, Q.length - 1)] : Q[Math.max(0, Q.length - 4)];
    const dx = a[0] - b[0], dy = a[1] - b[1], L = Math.hypot(dx, dy); if (L < 1e-6) return Q;
    const e = Math.max(0, a[2] / 2 - 0.15), ext = [a[0] + dx / L * e, a[1] + dy / L * e, a[2]];
    return atStart ? [ext, ...Q] : [...Q, ext];
  }

  function satinAlong(D, Q, closed, sp, minW) {
    const s = [0]; for (let i = 1; i < Q.length; i++) s.push(s[i - 1] + Math.hypot(Q[i][0] - Q[i - 1][0], Q[i][1] - Q[i - 1][1]));
    const L = s[s.length - 1], at = t => { let j = 0; while (j < s.length - 2 && s[j + 1] < t) j++; const f = Math.max(0, Math.min(1, (t - s[j]) / Math.max(1e-9, s[j + 1] - s[j]))); return [0, 1, 2].map(c => Q[j][c] + (Q[j + 1][c] - Q[j][c]) * f); };
    if (L < 1e-6) { const p = Q[0]; D.stitch([p[0] - p[2] / 2, p[1]]); D.stitch([p[0] + p[2] / 2, p[1]]); return; }
    const n = Math.max(2, Math.round(L / sp));
    for (let i = 0; i <= n; i++) { const t = L * i / n, c = at(t), wd = Math.max(minW, c[2] + 0.1);
      const t1 = closed ? (t - 0.35 + L) % L : Math.max(0, t - 0.35), t2 = closed ? (t + 0.35) % L : Math.min(L, t + 0.35);
      const p1 = at(t1), p2 = at(t2); let dx = p2[0] - p1[0], dy = p2[1] - p1[1]; const dl = Math.hypot(dx, dy) || 1; dx /= dl; dy /= dl;
      D.stitch([c[0] - dy * wd / 2, c[1] + dx * wd / 2]); D.stitch([c[0] + dy * wd / 2, c[1] - dx * wd / 2]); }
  }

  // Eine Form per Skelett-Satin sticken. local: Maske im Ausschnitt (mit 1px Rand), ox/oy: Ausschnitt-Ursprung
  function satinShape(D, local, lw, lh, ox, oy, mpp, sp, test, G, mode) {
    mode = mode || 'satin';
    const dt = edt(local, lw, lh), sk = local.slice(); thin(sk, lw, lh);
    let edges = prune(skelGraph(sk, dt, lw, lh));
    const toMM = p => [(ox + p[0] + 0.5) * mpp, (oy + p[1] + 0.5) * mpp, 2 * p[2] * mpp];
    if (!edges.length) { let sx = 0, sy = 0, n = 0, r = 0; for (let i = 0; i < lw * lh; i++) if (local[i]) { sx += i % lw; sy += (i / lw) | 0; n++; r = Math.max(r, dt[i]); }
      if (!n) return; const c = [sx / n, sy / n]; edges = [[0, 1, [[c[0], c[1] - r * 0.4, r], [c[0], c[1], r], [c[0], c[1] + r * 0.4, r]]]]; }
    const deg = {}; for (const [u, v] of edges) { deg[u] = (deg[u] || 0) + 1; deg[v] = (deg[v] || 0) + 1; }
    const E = edges.map(([u, v, p]) => { let Q = resample(p.map(toMM), 0.15); if (u !== v && deg[u] === 1) Q = extendEnd(Q, true); if (u !== v && deg[v] === 1) Q = extendEnd(Q, false); return { u, v, Q, done: false }; });
    const npos = {}; for (const e of E) { npos[e.u] = e.Q[0]; npos[e.v] = e.Q[e.Q.length - 1]; }
    const cand = Object.keys(npos).filter(k => deg[k] === 1); const keys = cand.length ? cand : Object.keys(npos);
    const st = +keys.reduce((a, b) => (D.pos ? dist(npos[a], D.pos) < dist(npos[b], D.pos) : npos[a][0] < npos[b][0]) ? a : b);
    const first = E.find(e => e.u === st || e.v === st), fq = first.u === st ? first.Q : first.Q.slice().reverse();
    travel(D, test, [npos[st][0], npos[st][1]], [fq[Math.min(3, fq.length - 1)][0], fq[Math.min(3, fq.length - 1)][1]], G);
    const vis = new Set([st]);
    const visit = u => { for (;;) { const e = E.find(e => !e.done && (e.u === u || e.v === u)); if (!e) return; e.done = true;
      const Q = e.u === u ? e.Q : e.Q.slice().reverse(), v = e.u === u ? e.v : e.u;
      const closed = e.u === e.v, runStep = mode === 'satin' ? 1.0 : 2.0;
      const pts = []; let acc = 0; for (let i = 1; i < Q.length; i++) { acc += dist(Q[i], Q[i - 1]); if (acc >= runStep || i === Q.length - 1) { pts.push([Q[i][0], Q[i][1]]); acc = 0; } }
      if (mode === 'bean') { let prev = [Q[0][0], Q[0][1]]; for (const p of pts) { D.stitch(p); D.stitch(prev); D.stitch(p); prev = p; } }
      else for (const p of pts) D.stitch(p);
      if (!vis.has(v)) { vis.add(v); visit(v); }
      if (mode === 'satin') { satinAlong(D, Q.slice().reverse(), closed, sp, 0.8); D.stitch([Q[0][0], Q[0][1]]); }
      else if (!closed) { for (let i = pts.length - 2; i >= 0; i--) D.stitch(pts[i]); D.stitch([Q[0][0], Q[0][1]]); } } };
    visit(st);
  }

  function fillHoles(fg, w, h) { // Flaechen ohne Verbindung zum Rand fuellen
    const out = new Uint8Array(w * h), st = [];
    for (let x = 0; x < w; x++) for (const y of [0, h - 1]) { const i = y * w + x; if (!fg[i] && !out[i]) { out[i] = 1; st.push(i); } }
    for (let y = 0; y < h; y++) for (const x of [0, w - 1]) { const i = y * w + x; if (!fg[i] && !out[i]) { out[i] = 1; st.push(i); } }
    while (st.length) { const i = st.pop(), x = i % w, y = (i / w) | 0;
      for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < h - 1 ? i + w : -1]) if (j >= 0 && !fg[j] && !out[j]) { out[j] = 1; st.push(j); } }
    const r = new Uint8Array(w * h); for (let i = 0; i < w * h; i++) r[i] = out[i] ? 0 : 1; return r;
  }

  /* Stiche erzeugen. opt: spacing, threads[k] (0 = weglassen), satin (true), satinMax (mm),
     border (Randbreite mm, 0 = aus), borderThread, borderGap (mm), patchThread (0 = kein Patch-Hintergrund),
     rotate (0/90/180/270), mirror, underlay, name */
  function generate(an, opt) {
    const mpp = an.mmPerPx, spacing = opt.spacing || 0.4;
    const threads = an.colors.map((c, k) => (opt.threads && opt.threads[k] != null) ? opt.threads[k] : c.thread);
    const border = opt.border || 0, gap = opt.borderGap != null ? opt.borderGap : 1.0, patch = opt.patchThread || 0;
    // Raster vergroessern, wenn Rand/Patch ueber das Motiv hinausgeht
    const appl = opt.applique ? (opt.appliqueThread || opt.borderThread || 20) : 0;
    const m = (border || patch || appl) ? Math.ceil((gap + border + 1.5) / mpp) + 2 : 0;
    const w = an.w + 2 * m, h = an.h + 2 * m, label = new Uint8Array(w * h).fill(255);
    // gleiche Garne zusammenlegen, weggelassene Farben raus
    const canon = threads.map((t, k) => threads.indexOf(t));
    for (let y = 0; y < an.h; y++) for (let x = 0; x < an.w; x++) { const l = an.label[y * an.w + x]; if (l !== 255 && threads[l]) label[(y + m) * w + x + m] = canon[l]; }
    const area = threads.map(() => 0); for (let i = 0; i < w * h; i++) if (label[i] !== 255) area[label[i]]++;
    const lum = k => { const r = PEC_RGB[threads[k]]; return 0.3 * r[0] + 0.59 * r[1] + 0.11 * r[2]; };
    const keys = threads.map((_, k) => k).filter(k => threads[k] && canon[k] === k && area[k] > 0);
    const order = keys.sort((a, b) => (area[b] * (lum(b) < 60 ? 0.25 : 1)) - (area[a] * (lum(a) < 60 ? 0.25 : 1)));
    const rank = new Int32Array(256).fill(1e6); order.forEach((k, r) => { rank[k] = r; });
    const grow = Math.max(1, Math.round(0.4 / mpp));
    const layers = [];
    let outDT = null;
    if (border || patch || appl) { const fg = new Uint8Array(w * h); for (let i = 0; i < w * h; i++) fg[i] = label[i] !== 255 ? 1 : 0;
      const filled = fillHoles(fg, w, h), outside = new Uint8Array(w * h); for (let i = 0; i < w * h; i++) outside[i] = filled[i] ? 0 : 1;
      outDT = edt(outside, w, h); }
    const band = (lo, hi) => { const mk = new Uint8Array(w * h); for (let i = 0; i < w * h; i++) if (outDT[i] > lo && outDT[i] <= hi) mk[i] = 1; return mk; };
    if (appl) { // Applikation: Platzierungslinie -> Stopp -> Heftstich (Zickzack), danach Motiv und Rand
      const mid = (gap + border / 2) / mpp;
      layers.push({ thread: appl, mask: band(mid - 0.6, mid + 0.6), key: -3, mode: 'run' });
      layers.push({ thread: appl, mask: band(mid - 0.75 / mpp, mid + 0.75 / mpp), key: -4, mode: 'satin', sp: 1.2 });
    }
    if (patch && !appl) { // Hintergrundflaeche innerhalb des Randes, 0,4 mm unter das Motiv
      const lim = (gap + border / 2) / mpp; const mk = new Uint8Array(w * h);
      for (let i = 0; i < w * h; i++) if (outDT[i] <= lim && label[i] === 255) mk[i] = 1;
      layers.push({ thread: patch, mask: dilateInto(mk, w, h, grow, i => label[i] !== 255), key: -1 });
    }
    order.forEach((k, layerNo) => {
      const mk = new Uint8Array(w * h); for (let i = 0; i < w * h; i++) if (label[i] === k) mk[i] = 1;
      const cfg = (opt.colorCfg && opt.colorCfg[k]) || {};
      const outline = cfg.type === 'run' || cfg.type === 'bean';
      let mask;
      if (outline) { const dt = edt(mk, w, h); mask = new Uint8Array(w * h); for (let i = 0; i < w * h; i++) if (mk[i] && dt[i] <= 1.6) mask[i] = 1; }
      else mask = dilateInto(mk, w, h, grow, i => label[i] !== 255 && rank[label[i]] > layerNo);
      layers.push({ thread: threads[k], mask, key: k, mode: outline ? cfg.type : cfg.type === 'satin' ? 'satin' : cfg.type === 'fill' ? 'fill' : null,
        angle: cfg.angle != null && cfg.angle !== '' ? +cfg.angle : null, spacing: cfg.spacing ? +cfg.spacing : null });
    });
    const btype = opt.borderType || 'satin';
    if (border) {
      const bw = btype === 'satin' ? border : 0.4;
      layers.push({ thread: opt.borderThread || 20, mask: band(gap / mpp, (gap + bw) / mpp + (btype === 'satin' ? 0 : 1)), key: -2, mode: btype });
    }

    const D = new Design();
    const GP = new Int32Array(w * h), GS = new Int32Array(w * h), ctr = { n: 0 };
    const satinMax = opt.satinMax || 3.0;
    layers.forEach((L, layerNo) => {
      const { comp, list } = components(w, h, i => L.mask[i] === 1, true);
      D.color(L.thread);
      const minPx = Math.max(3, Math.round(0.3 / (mpp * mpp)));
      const info = list.map((px, id) => {
        let x0 = w, y0 = h, x1 = 0, y1 = 0; for (const i of px) { const x = i % w, y = (i / w) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
        return { id, px, bx: [x0, y0, x1, y1], box: [x0 * mpp, y0 * mpp, (x1 + 1) * mpp, (y1 + 1) * mpp], cx: (x0 + x1 + 1) / 2 * mpp, cy: (y0 + y1 + 1) / 2 * mpp };
      }).filter(c => c.px.length >= minPx);
      const defAng = (layerNo % 2 ? 135 : 45) * Math.PI / 180;
      while (info.length) {
        let bi = 0;
        if (D.pos) { let bd = Infinity; info.forEach((c, i) => { const d = Math.hypot(c.cx - D.pos[0], c.cy - D.pos[1]); if (d < bd) { bd = d; bi = i; } }); }
        const c = info.splice(bi, 1)[0];
        const test = (x, y) => { const px = Math.floor(x / mpp), py = Math.floor(y / mpp); return px >= 0 && py >= 0 && px < w && py < h && comp[py * w + px] === c.id; };
        const G = { w, h, mpp, inComp: i => comp[i] === c.id, test, prev: GP, seen: GS, ctr };
        // lokaler Ausschnitt fuer Breitenmessung / Skelett
        const ox = c.bx[0] - 1, oy = c.bx[1] - 1, lw = c.bx[2] - c.bx[0] + 3, lh = c.bx[3] - c.bx[1] + 3, local = new Uint8Array(lw * lh);
        for (const i of c.px) local[(((i / w) | 0) - oy) * lw + (i % w) - ox] = 1;
        const sp = L.spacing || spacing;
        if (L.mode === 'run' || L.mode === 'bean') { satinShape(D, local, lw, lh, ox, oy, mpp, sp, test, G, L.mode); continue; }
        let useSatin = L.mode === 'satin';
        if (!L.mode && opt.satin !== false) { const dt = edt(local, lw, lh); let mx = 0; for (let i = 0; i < dt.length; i++) if (dt[i] > mx) mx = dt[i]; useSatin = 2 * mx * mpp <= satinMax; }
        if (useSatin) { satinShape(D, local, lw, lh, ox, oy, mpp, L.sp || Math.max(0.3, sp * 0.95), test, G, 'satin'); continue; }
        const { major, ratio } = pca(c.px, w, mpp);
        const ang = L.angle != null ? L.angle * Math.PI / 180 : ratio > 4 ? major + Math.PI / 2 : defAng;
        if (opt.underlay !== false && c.px.length * mpp * mpp > 12) {
          const e = 0.5;
          const inner = (x, y) => test(x, y) && test(x - e, y) && test(x + e, y) && test(x, y - e) && test(x, y + e);
          emitFill(D, inner, c.box, ang + Math.PI / 2, 2.0, 'under', G);
        }
        emitFill(D, test, c.box, ang, sp, 'top', G);
      }
    });
    D.trim();
    return finalize(D, layers.map(l => l.key), opt);
  }

  function dilateInto(mk, w, h, n, allowed) {
    let m = mk;
    for (let g = 0; g < n; g++) { const nm = m.slice();
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (m[i] || !allowed(i)) continue;
        if ((x > 0 && m[i - 1]) || (x < w - 1 && m[i + 1]) || (y > 0 && m[i - w]) || (y < h - 1 && m[i + w])) nm[i] = 1; }
      m = nm; }
    return m;
  }

  // In 0,1-mm-Ganzzahlen, zentriert, optional gedreht/gespiegelt
  function finalize(D, layerKeys, opt) {
    const rot = ((opt.rotate || 0) % 360 + 360) % 360, mir = !!opt.mirror;
    const tf = (x, y) => { if (mir) x = -x; if (rot === 90) return [-y, x]; if (rot === 180) return [-x, -y]; if (rot === 270) return [y, -x]; return [x, y]; };
    const pts = D.cmds.map(c => { const [x, y] = tf(c[1], c[2]); return [x, y, c[0]]; });
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const c of pts) if (c[2] === 's') { x0 = Math.min(x0, c[0]); x1 = Math.max(x1, c[0]); y0 = Math.min(y0, c[1]); y1 = Math.max(y1, c[1]); }
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    const st = pts.map(c => [Math.round((c[0] - cx) * 10), Math.round((c[1] - cy) * 10), c[2]]);
    return { stitches: st, colors: D.colors, layerOrder: layerKeys, name: opt.name || 'Motiv', widthMM: x1 - x0, heightMM: y1 - y0,
      count: st.filter(s => s[2] === 's').length, trims: D.trims, colorChanges: D.colors.length - 1 };
  }

  // Mehrere Designs (je in 0,1 mm, zentriert) auf eine Flaeche setzen.
  // parts: [{design, x, y (mm, Rahmenmitte = 0), rot (Grad), mirror}]
  function compose(parts, name) {
    const st = [], colors = [], owner = []; let trims = 0;
    parts.forEach((p, pi) => {
      const d = p.design; if (!d || !d.count) return;
      const a = (p.rot || 0) * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a);
      let ci = 0, first = true;
      for (const [x0, y0, c] of d.stitches) {
        if (first) { // Farbe am Anfang des Teils
          if (!colors.length) { colors.push(d.colors[0]); owner.push(pi); }
          else if (colors[colors.length - 1] !== d.colors[0] || owner[owner.length - 1] === pi) { st.push([st.length ? st[st.length - 1][0] : 0, st.length ? st[st.length - 1][1] : 0, 'c']); colors.push(d.colors[0]); owner.push(pi); }
          first = false;
        }
        if (c === 'c') { ci++; const lx = st.length ? st[st.length - 1] : [0, 0]; st.push([lx[0], lx[1], 'c']); colors.push(d.colors[ci]); owner.push(pi); continue; }
        let x = p.mirror ? -x0 : x0, y = y0;
        st.push([Math.round(x * ca - y * sa + p.x * 10), Math.round(x * sa + y * ca + p.y * 10), c]);
      }
      trims += d.trims;
    });
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const c of st) if (c[2] === 's') { x0 = Math.min(x0, c[0]); x1 = Math.max(x1, c[0]); y0 = Math.min(y0, c[1]); y1 = Math.max(y1, c[1]); }
    const count = st.filter(s => s[2] === 's').length;
    return { stitches: st, colors, owner, name: name || 'Motiv', widthMM: count ? (x1 - x0) / 10 : 0, heightMM: count ? (y1 - y0) / 10 : 0,
      box: [x0 / 10, y0 / 10, x1 / 10, y1 / 10], count, trims, colorChanges: Math.max(0, colors.length - 1) };
  }

  // ---------- Dateien ----------
  function bounds(st) { let a = [Infinity, Infinity, -Infinity, -Infinity]; for (const [x, y, c] of st) if (c === 's') { a[0] = Math.min(a[0], x); a[1] = Math.min(a[1], y); a[2] = Math.max(a[2], x); a[3] = Math.max(a[3], y); } return a; }

  class Buf { constructor() { this.a = []; } u8(v) { this.a.push(v & 255); } u16(v) { this.u8(v); this.u8(v >> 8); } u24(v) { this.u16(v); this.u8(v >> 16); } u32(v) { this.u16(v); this.u16(v >>> 16); }
    f32(v) { const b = new DataView(new ArrayBuffer(4)); b.setFloat32(0, v, true); for (let i = 0; i < 4; i++) this.u8(b.getUint8(i)); }
    str(s) { for (const ch of s) this.u8(ch.charCodeAt(0) & 255); } bytes(arr) { for (const v of arr) this.u8(v); } get len() { return this.a.length; }
    set16(p, v) { this.a[p] = v & 255; this.a[p + 1] = (v >> 8) & 255; } set24(p, v) { this.set16(p, v); this.a[p + 2] = (v >> 16) & 255; } set32(p, v) { this.set16(p, v); this.set16(p + 2, v >>> 16); }
    out() { return new Uint8Array(this.a); } }

  const asciiName = n => (n || 'Motiv').normalize('NFD').replace(/[^\x20-\x7e]/g, '').slice(0, 16) || 'Motiv';

  function dstRecord(dx, dy, flag) {
    let b0 = 0, b1 = 0, b2 = 0, x = dx, y = -dy;
    if (flag === 'c') return [0, 0, 0xC3];
    if (flag === 'e') return [0, 0, 0xF3];
    if (flag === 'j') b2 |= 0x80;
    b2 |= 3;
    if (x > 40) { b2 |= 4; x -= 81; } if (x < -40) { b2 |= 8; x += 81; }
    if (x > 13) { b1 |= 4; x -= 27; } if (x < -13) { b1 |= 8; x += 27; }
    if (x > 4) { b0 |= 4; x -= 9; } if (x < -4) { b0 |= 8; x += 9; }
    if (x > 1) { b1 |= 1; x -= 3; } if (x < -1) { b1 |= 2; x += 3; }
    if (x > 0) { b0 |= 1; x -= 1; } if (x < 0) { b0 |= 2; x += 1; }
    if (y > 40) { b2 |= 0x20; y -= 81; } if (y < -40) { b2 |= 0x10; y += 81; }
    if (y > 13) { b1 |= 0x20; y -= 27; } if (y < -13) { b1 |= 0x10; y += 27; }
    if (y > 4) { b0 |= 0x20; y -= 9; } if (y < -4) { b0 |= 0x10; y += 9; }
    if (y > 1) { b1 |= 0x80; y -= 3; } if (y < -1) { b1 |= 0x40; y += 3; }
    if (y > 0) { b0 |= 0x80; y -= 1; } if (y < 0) { b0 |= 0x40; y += 1; }
    if (x || y) throw new Error('DST-Schritt zu gross');
    return [b0, b1, b2];
  }

  function writeDST(design) {
    const st = design.stitches, recs = [];
    let xx = 0, yy = 0, n = 0;
    const move = (x, y, flag) => { // in Schritten <= 121 zerlegen
      let dx = x - xx, dy = y - yy; const k = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 121));
      for (let i = 1; i <= k; i++) { const tx = xx + Math.round(dx * i / k) - (xx + Math.round(dx * (i - 1) / k)), ty = Math.round(dy * i / k) - Math.round(dy * (i - 1) / k);
        recs.push(dstRecord(tx, ty, i < k ? 'j' : flag)); }
      xx = x; yy = y;
    };
    for (const [x, y, c] of st) {
      if (c === 's') { move(x, y, 's'); n++; }
      else if (c === 'j') move(x, y, 'j');
      else if (c === 't') { recs.push(dstRecord(2, 2, 'j'), dstRecord(-4, -4, 'j'), dstRecord(2, 2, 'j')); }
      else if (c === 'c') recs.push(dstRecord(0, 0, 'c'));
    }
    recs.push(dstRecord(0, 0, 'e'));
    const b = bounds(st), B = new Buf();
    const pad = (v, n) => String(v).padStart(n, ' ');
    const sgn = v => (v >= 0 ? '+' : '-') + pad(Math.abs(v), 5);
    B.str('LA:' + asciiName(design.name).padEnd(16, ' ') + '\r');
    B.str('ST:' + pad(recs.length, 7) + '\r');
    B.str('CO:' + pad(design.colorChanges, 3) + '\r');
    B.str('+X:' + pad(Math.abs(b[2]), 5) + '\r'); B.str('-X:' + pad(Math.abs(b[0]), 5) + '\r');
    B.str('+Y:' + pad(Math.abs(b[1]), 5) + '\r'); B.str('-Y:' + pad(Math.abs(b[3]), 5) + '\r');
    B.str('AX:' + sgn(xx) + '\r'); B.str('AY:' + sgn(-yy) + '\r');
    B.str('MX:+    0\r'); B.str('MY:+    0\r'); B.str('PD:******\r');
    for (const t of design.colors) { const p = PEC.find(q => q[0] === t); B.str('TC:' + p[1] + ',' + p[2] + ',' + t + '\r'); }
    B.u8(0x1a); while (B.len < 512) B.u8(0x20);
    for (const r of recs) B.bytes(r);
    return B.out();
  }

  const BLANK = [0,0,0,0,0,0,240,255,255,255,255,15,8,0,0,0,0,16,4,0,0,0,0,32].concat(...Array(28).fill([2,0,0,0,0,64])).concat([4,0,0,0,0,32,8,0,0,0,0,16,240,255,255,255,255,15,0,0,0,0,0,0]);

  function icon(points, b) {
    const g = BLANK.slice(), W = 48, H = 38, buf = 4;
    const dw = Math.max(1, b[2] - b[0]), dh = Math.max(1, b[3] - b[1]);
    const sc = Math.min((W - buf) / dw, (H - buf) / dh), cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2;
    for (const [x, y] of points) { const px = Math.floor((x - cx) * sc + W / 2), py = Math.floor((y - cy) * sc + H / 2);
      if (px >= 0 && py >= 0 && px < W && py < H) g[py * 6 + (px >> 3)] |= 1 << (px & 7); }
    return g;
  }

  function writePEC(B, design) {
    const st = design.stitches, b = bounds(st);
    B.str('LA:' + asciiName(design.name).slice(0, 8).padEnd(16, ' ') + '\r');
    B.bytes([32,32,32,32,32,32,32,32,32,32,32,32,0xFF,0]);
    B.u8(6); B.u8(38);
    B.bytes([32,32,32,32,32,32,32,32,32,32,32,32]);
    B.u8(design.colors.length - 1); B.bytes(design.colors);
    for (let i = design.colors.length; i < 463; i++) B.u8(0x20);
    const start = B.len;
    B.u16(0); B.u24(0); B.bytes([0x31, 0xff, 0xf0]);
    B.u16(b[2] - b[0]); B.u16(b[3] - b[1]); B.u16(0x1E0); B.u16(0x1B0);
    const val = (v, long, flag) => { if (!long && v > -64 && v < 63) B.u8(v & 0x7f); else { v = (v & 0x0fff) | 0x8000 | (flag << 8); B.u8(v >> 8); B.u8(v); } };
    let xx = 0, yy = 0, jumping = true, init = true, two = true;
    for (const [x, y, c] of st) {
      const dx = x - xx, dy = y - yy;
      if (c === 's') { xx = x; yy = y; if (jumping) { if (dx !== 0 && dy !== 0) { val(0); val(0); } jumping = false; } val(dx); val(dy); }
      else if (c === 'j') { jumping = true; const f = init ? 0x10 : 0x20; const k = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 2000));
        for (let i = 1; i <= k; i++) { const tx = Math.round(dx * i / k) - Math.round(dx * (i - 1) / k), ty = Math.round(dy * i / k) - Math.round(dy * (i - 1) / k); val(tx, true, f); val(ty, true, f); }
        xx = x; yy = y; }
      else if (c === 'c') { if (jumping) { val(0); val(0); jumping = false; } B.bytes([0xfe, 0xb0, two ? 2 : 1]); two = !two; }
      else continue;
      init = false;
    }
    B.u8(0xff);
    B.set24(start + 2, B.len - start);
    B.bytes(icon(st.filter(s => s[2] === 's'), b));
    let blk = [];
    const flush = () => { B.bytes(icon(blk, b)); blk = []; };
    for (const s of st) { if (s[2] === 'c') flush(); else if (s[2] === 's') blk.push(s); }
    flush();
  }

  function writePES(design) {
    const st = design.stitches, b = bounds(st), B = new Buf();
    B.str('#PES0001'); const ph = B.len; B.u32(0);
    B.u16(1); B.u16(1); B.u16(1); B.u16(0xFFFF); B.u16(0);
    // CEmbOne
    B.u16(7); B.str('CEmbOne');
    for (let i = 0; i < 8; i++) B.u16(0);
    const width = b[2] - b[0], height = b[3] - b[1];
    B.f32(1); B.f32(0); B.f32(0); B.f32(1); B.f32(350 + 650 - width / 2); B.f32(100 + height + 900 - height / 2);
    B.u16(1); B.u16(0); B.u16(0); B.u16(width); B.u16(height); B.bytes([0, 0, 0, 0, 0, 0, 0, 0]);
    const secPh = B.len; B.u16(0);
    B.u16(0xFFFF); B.u16(0);
    B.u16(7); B.str('CSewSeg');
    // Segmente: Stichbloecke (flag 0) und Spruenge (flag 1)
    const ax = b[0], ay = b[3];
    let ci = 0, color = design.colors[0], prevColor = -1, sections = 0, flag = -1, sx = 0, sy = 0;
    const log = [];
    const seg = (pts, fl) => { if (flag !== -1) B.u16(0x8003); flag = fl;
      if (prevColor !== color) { log.push([sections, color]); prevColor = color; }
      B.u16(fl); B.u16(color); B.u16(pts.length); for (const [x, y] of pts) { B.u16(x - ax); B.u16(y - ay); } sections++; };
    // nach Befehlsart gruppieren (wie pyembroidery)
    let i = 0;
    while (i < st.length) {
      const c = st[i][2]; let j = i; while (j < st.length && st[j][2] === c) j++;
      const blk = st.slice(i, j);
      if (c === 's') { seg(blk.map(s => [s[0], s[1]]), 0); sx = blk[blk.length - 1][0]; sy = blk[blk.length - 1][1]; }
      else if (c === 'j') { const l = blk[blk.length - 1]; seg([[sx, sy], [l[0], l[1]]], 1); }
      else if (c === 'c') { ci += blk.length; color = design.colors[ci]; }
      i = j;
    }
    B.u16(log.length); for (const [s, c] of log) { B.u16(s); B.u16(c); }
    B.set16(secPh, sections);
    B.u16(0); B.u16(0);
    B.set32(ph, B.len);
    writePEC(B, design);
    return B.out();
  }

  // ---------- ZIP (ohne Kompression) ----------
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = d => { let c = 0xFFFFFFFF; for (let i = 0; i < d.length; i++) c = CRC[(c ^ d[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  function zip(files) { // [{name, data:Uint8Array}]
    const B = new Buf(), central = [];
    for (const f of files) {
      const off = B.len, crc = crc32(f.data), nm = f.name;
      B.u32(0x04034b50); B.u16(20); B.u16(0); B.u16(0); B.u16(0); B.u16(0x21); B.u32(crc); B.u32(f.data.length); B.u32(f.data.length); B.u16(nm.length); B.u16(0); B.str(nm);
      for (const v of f.data) B.a.push(v);
      central.push({ off, crc, nm, size: f.data.length });
    }
    const cd = B.len;
    for (const c of central) { B.u32(0x02014b50); B.u16(20); B.u16(20); B.u16(0); B.u16(0); B.u16(0); B.u16(0x21); B.u32(c.crc); B.u32(c.size); B.u32(c.size); B.u16(c.nm.length); B.u16(0); B.u16(0); B.u16(0); B.u16(0); B.u32(0); B.u32(c.off); B.str(c.nm); }
    const cdLen = B.len - cd;
    B.u32(0x06054b50); B.u16(0); B.u16(0); B.u16(central.length); B.u16(central.length); B.u32(cdLen); B.u32(cd); B.u16(0);
    return B.out();
  }

  const api = { cdist, blur, backgroundMask, kmeans, edt, skelGraph, PEC, PEC_RGB, nearestThread, foregroundBox, analyze, generate, compose, writeDST, writePES, zip, asciiName };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.StickEngine = api;
})(typeof self !== 'undefined' ? self : this);
