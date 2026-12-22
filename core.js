/* Stick-Kern: Bild -> Einzelformen (Vektoren in mm) -> Stiche je Form.
   Laeuft im Browser (StickCore) und in Node. Braucht engine.js (Garnpalette, Dateischreiber).
   Koordinaten: mm, Rahmenmitte = 0/0, y nach unten. Objekte werden nie veraendert, sondern ersetzt. */
(function (root) {
  'use strict';
  const E = typeof module !== 'undefined' && module.exports ? require('./engine.js') : root.StickEngine;
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const lum = c => 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // ---------- Geometrie ----------
  function bbox(rings) { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (const r of rings) for (const p of r) { if (p[0] < a) a = p[0]; if (p[0] > c) c = p[0]; if (p[1] < b) b = p[1]; if (p[1] > d) d = p[1]; } return [a, b, c, d]; }
  function ringArea(r) { let s = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) s += r[j][0] * r[i][1] - r[i][0] * r[j][1]; return s / 2; }
  function inRing(r, x, y) { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[i], b = r[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; }
  const inside = (rings, x, y) => { let c = false; for (const r of rings) if (inRing(r, x, y)) c = !c; return c; };
  const areaOf = rings => Math.abs(rings.reduce((s, r, i) => s + (i ? -1 : 1) * Math.abs(ringArea(r)), 0));

  function simplify(r, tol) { // Douglas-Peucker fuer geschlossene Ringe
    if (r.length < 5) return r;
    let far = 0, fd = -1; for (let i = 1; i < r.length; i++) { const d = dist(r[0], r[i]); if (d > fd) { fd = d; far = i; } }
    const dp = pts => { const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1; const st = [[0, pts.length - 1]];
      while (st.length) { const [a, b] = st.pop(), A = pts[a], B = pts[b], L = dist(A, B) || 1e-9; let m = -1, md = tol;
        for (let i = a + 1; i < b; i++) { const d = Math.abs((B[0] - A[0]) * (A[1] - pts[i][1]) - (A[0] - pts[i][0]) * (B[1] - A[1])) / L; if (d > md) { md = d; m = i; } }
        if (m > 0) { keep[m] = 1; st.push([a, m], [m, b]); } }
      return pts.filter((_, i) => keep[i]); };
    const a = dp(r.slice(0, far + 1)), b = dp(r.slice(far).concat([r[0]]));
    return a.slice(0, -1).concat(b.slice(0, -1));
  }

  // Marching Squares: Feld (w*h, Werte an Pixelmitten) bei Schwelle t -> geschlossene Ringe in Pixelkoordinaten
  function isoRings(f, w, h, t) {
    const V = (x, y) => x < 0 || y < 0 || x >= w || y >= h ? -1e-6 + Math.min(0, t - 1) : f[y * w + x];
    const next = new Map(), W2 = w + 2, H = (x, y) => ((y + 1) * W2 + x + 1) * 2, U = (x, y) => H(x, y) + 1; // Kanten-IDs: waagrecht / senkrecht
    const pt = new Map(), lerp = (a, b) => clamp((t - a) / (b - a || 1e-9), 0.001, 0.999);
    const add = (a, b) => next.set(a, b);
    for (let y = -1; y < h; y++) for (let x = -1; x < w; x++) {
      const a = V(x, y), b = V(x + 1, y), c = V(x + 1, y + 1), d = V(x, y + 1);
      const k = (a >= t ? 1 : 0) | (b >= t ? 2 : 0) | (c >= t ? 4 : 0) | (d >= t ? 8 : 0);
      if (k === 0 || k === 15) continue;
      const T = H(x, y), B = H(x, y + 1), L = U(x, y), R = U(x + 1, y);
      if ((k & 1) !== ((k >> 1) & 1)) pt.set(T, [x + lerp(a, b), y]);
      if (((k >> 1) & 1) !== ((k >> 2) & 1)) pt.set(R, [x + 1, y + lerp(b, c)]);
      if (((k >> 3) & 1) !== ((k >> 2) & 1)) pt.set(B, [x + lerp(d, c), y + 1]);
      if ((k & 1) !== ((k >> 3) & 1)) pt.set(L, [x, y + lerp(a, d)]);
      switch (k) { // Innenseite immer rechts vom Weg
        case 1: add(T, L); break; case 2: add(R, T); break; case 3: add(R, L); break; case 4: add(B, R); break;
        case 6: add(B, T); break; case 7: add(B, L); break; case 8: add(L, B); break; case 9: add(T, B); break;
        case 11: add(R, B); break; case 12: add(L, R); break; case 13: add(T, R); break; case 14: add(L, T); break;
        case 5: add(T, L); add(B, R); break; case 10: add(R, T); add(L, B); break;
      }
    }
    const rings = [];
    while (next.size) { const s = next.keys().next().value; const r = []; let e = s; while (next.has(e)) { r.push(pt.get(e)); const n = next.get(e); next.delete(e); e = n; } if (r.length > 2) rings.push(r); }
    return rings;
  }

  // Ringe -> Formen (Aussenring + Loecher)
  function groupRings(rings, minArea) {
    const R = rings.map(r => ({ r, a: Math.abs(ringArea(r)), b: bbox([r]) })).filter(q => q.a >= minArea * 0.25).sort((p, q) => q.a - p.a);
    R.forEach((q, i) => { q.depth = 0; q.par = null; const p = q.r[0]; for (let j = i - 1; j >= 0; j--) { const o = R[j]; if (p[0] < o.b[0] || p[0] > o.b[2] || p[1] < o.b[1] || p[1] > o.b[3]) continue; if (inRing(o.r, p[0], p[1])) { q.depth = o.depth + 1; q.par = o; break; } } });
    const out = []; for (const q of R) if (q.depth % 2 === 0) { q.shape = [q.r]; q.keep = q.a >= minArea; if (q.keep) out.push(q.shape); } else if (q.par && q.par.shape) q.par.shape.push(q.r);
    return out;
  }

  // Lokales Raster einer Form (Abstandskarte, Wegsuche, Skelett)
  function raster(rings, res) {
    const b = bbox(rings), bw = b[2] - b[0], bh = b[3] - b[1];
    const mpp = res || Math.max(0.05, Math.sqrt(bw * bh / 2.5e5));
    const w = Math.ceil(bw / mpp) + 5, h = Math.ceil(bh / mpp) + 5, ox = b[0] - 2 * mpp, oy = b[1] - 2 * mpp, m = new Uint8Array(w * h);
    scan(rings, oy, mpp, h, (y, xs) => { for (let i = 0; i + 1 < xs.length; i += 2) { const a = Math.max(0, Math.ceil((xs[i] - ox) / mpp - 0.5)), e = Math.min(w - 1, Math.floor((xs[i + 1] - ox) / mpp - 0.5)); for (let x = a; x <= e; x++) m[y * w + x] = 1; } });
    const R = { w, h, ox, oy, mpp, m, get dt() { return this._dt || (this._dt = E.edt(m, w, h)); } };
    R.idx = p => { const x = Math.floor((p[0] - ox) / mpp), y = Math.floor((p[1] - oy) / mpp); return x < 0 || y < 0 || x >= w || y >= h ? -1 : y * w + x; };
    R.xy = i => [ox + (i % w + 0.5) * mpp, oy + (((i / w) | 0) + 0.5) * mpp];
    R.in = p => { const i = R.idx(p); return i >= 0 && m[i] === 1; };
    return R;
  }
  function scan(rings, oy, mpp, h, cb) { // Schnittpunkte je Pixelzeile
    const rows = Array.from({ length: h }, () => []);
    for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) { let a = r[j], b = r[i]; if (a[1] > b[1]) [a, b] = [b, a];
      const y0 = Math.max(0, Math.ceil((a[1] - oy) / mpp - 0.5)), y1 = Math.min(h - 1, Math.ceil((b[1] - oy) / mpp - 0.5) - 1);
      for (let y = y0; y <= y1; y++) { const yy = oy + (y + 0.5) * mpp; rows[y].push(a[0] + (b[0] - a[0]) * (yy - a[1]) / (b[1] - a[1])); } }
    rows.forEach((xs, y) => { if (xs.length) { xs.sort((p, q) => p - q); cb(y, xs); } });
  }
  function segIn(R, p, q) { const d = dist(p, q), n = Math.ceil(d / (R.mpp * 0.7)); let miss = 0; for (let k = 0; k <= n; k++) { const t = n ? k / n : 0; if (!R.in([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t])) { if (++miss * R.mpp > 0.3) return false; } else miss = 0; } return true; }
  function pathIn(R, p, q) { // kuerzester Weg innerhalb der Form
    const { w, h, m } = R; if (!R.prev) { R.prev = new Int32Array(w * h); R.seen = new Int32Array(w * h); R.n = 0; }
    const near = pt => { const x0 = Math.floor((pt[0] - R.ox) / R.mpp), y0 = Math.floor((pt[1] - R.oy) / R.mpp); for (let r = 0; r <= 6; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue; const x = x0 + dx, y = y0 + dy; if (x >= 0 && y >= 0 && x < w && y < h && m[y * w + x]) return y * w + x; } return -1; };
    const s = near(p), t = near(q); if (s < 0 || t < 0) return null;
    const st = ++R.n, Q = [s]; R.seen[s] = st; R.prev[s] = -1; const D = [-1, 1, -w, w, -w - 1, -w + 1, w - 1, w + 1];
    for (let k = 0; k < Q.length && R.seen[t] !== st; k++) for (const d of D) { const j = Q[k] + d; if (m[j] && R.seen[j] !== st) { R.seen[j] = st; R.prev[j] = Q[k]; Q.push(j); } }
    if (R.seen[t] !== st) return null;
    const P = []; for (let i = t; i !== -1; i = R.prev[i]) P.push(R.xy(i)); P.reverse();
    const out = [p]; let a = 0; while (a < P.length - 1) { let b = Math.min(P.length - 1, a + 60); while (b > a + 1 && !segIn(R, P[a], P[b])) b = Math.max(a + 1, b - 3); out.push(P[b]); a = b; }
    out.push(q); return out;
  }

  // ---------- Bild zerlegen ----------
  /* img: {width,height,data}. opt: mode auto|bw|color, colors 0=auto, thr -1..1, bg (true = Hintergrund weg), tol, minArea mm2, widthMM/heightMM (Zielgroesse), holes
     -> {mode, shapes:[{rings(mm, zentriert), rgb, thread, enclosed}], bgRgb, w, h (mm)} */
  function segment(img, opt) {
    const w = img.width, h = img.height, N = w * h, D = img.data;
    let trans = 0, sl = 0, sn = 0; for (let i = 0; i < N; i++) { const a = D[i * 4 + 3]; if (a < 128) trans++; else { sl += lum([D[i * 4], D[i * 4 + 1], D[i * 4 + 2]]); sn++; } }
    const under = trans > N * 0.02 && sl / Math.max(1, sn) > 170 ? 40 : 255; // helles Motiv auf transparent -> dunkel unterlegen
    let rgb = new Float32Array(N * 3); for (let i = 0; i < N; i++) { const a = D[i * 4 + 3] / 255; for (let c = 0; c < 3; c++) rgb[i * 3 + c] = D[i * 4 + c] * a + under * (1 - a); }
    const alpha = new Uint8Array(N).fill(255);
    if (opt.soft) rgb = E.blur(E.blur(rgb, w, h), w, h);
    const px = i => [rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2]];
    const removeBg = opt.bg !== false;
    const { bg, color: bgc } = E.backgroundMask(rgb, alpha, w, h, removeBg ? 'auto' : 'none', opt.tol || 45);
    // ruhige Pixel (keine Kanten) bestimmen die Farben
    const flat = new Uint8Array(N), fi = [];
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; let ok = true; for (const j of [i - 1, i + 1, i - w, i + w]) { if (Math.abs(rgb[i * 3] - rgb[j * 3]) + Math.abs(rgb[i * 3 + 1] - rgb[j * 3 + 1]) + Math.abs(rgb[i * 3 + 2] - rgb[j * 3 + 2]) > 36) { ok = false; break; } } if (ok) { flat[i] = 1; if (!bg[i]) fi.push(i); } }
    let base = fi; if (base.length < 60) { base = []; for (let i = 0; i < N; i++) if (!bg[i]) base.push(i); }
    if (!base.length) return { mode: 'leer', shapes: [], w: 0, h: 0 };
    let C = E.kmeans(rgb, base, opt.colors ? Math.min(12, opt.colors + 2) : 12, 14);
    const count = () => { const n = C.map(() => 0); const st = Math.max(1, Math.floor(base.length / 30000)); let tot = 0; for (let k = 0; k < base.length; k += st) { n[nearest(px(base[k]), C)]++; tot++; } return n.map(v => v / tot); };
    const merge = (lim, max) => { for (;;) { let bi = -1, bj = -1, bd = Infinity; const n = count(); for (let i = 0; i < C.length; i++) for (let j = 0; j < i; j++) { const d = Math.sqrt(E.cdist(C[i], C[j])); if (d < bd) { bd = d; bi = i; bj = j; } }
      if (bi < 0 || (bd > lim && C.length <= max)) break; const s = n[bi] + n[bj] || 1; C[bj] = C[bj].map((v, c) => (v * n[bj] + C[bi][c] * n[bi]) / s); C.splice(bi, 1); } };
    merge(opt.colors ? 18 : 75, opt.colors || 12);
    if (!opt.colors) { const n = count(); const keep = C.filter((_, i) => n[i] > 0.004); if (keep.length) C = keep; }
    let mode = opt.mode && opt.mode !== 'auto' ? opt.mode : null;
    const distinct = bgc ? C.filter(c => Math.sqrt(E.cdist(c, bgc)) > 90) : C;
    if (!mode) mode = bgc && distinct.length <= 1 ? 'bw' : 'color';
    const mmW = opt.widthMM || 80, shapes = [];
    let list = [];
    if (mode === 'bw') {
      const B = bgc || (lum(px(0)) > 127 ? [255, 255, 255] : [0, 0, 0]);
      let F = distinct.length ? distinct.reduce((a, b) => E.cdist(a, B) > E.cdist(b, B) ? a : b) : (lum(B) > 127 ? [0, 0, 0] : [255, 255, 255]);
      const v = [F[0] - B[0], F[1] - B[1], F[2] - B[2]], L = v[0] ** 2 + v[1] ** 2 + v[2] ** 2 || 1, f = new Float32Array(N);
      for (let i = 0; i < N; i++) f[i] = ((rgb[i * 3] - B[0]) * v[0] + (rgb[i * 3 + 1] - B[1]) * v[1] + (rgb[i * 3 + 2] - B[2]) * v[2]) / L;
      const t = clamp(0.5 - (opt.thr || 0) * 0.42, 0.06, 0.94);
      list = [{ rings: isoRings(f, w, h, t), rgb: F }];
    } else {
      const K = C.length, bgK = K, P = bgc ? C.concat([bgc]) : C, lab = new Uint8Array(N).fill(255);
      for (let i = 0; i < N; i++) { if (bg[i]) lab[i] = bgK; else lab[i] = nearest(px(i), P); }
      // Mischfarben an Kanten (Kantenglaettung) der passenden Nachbarfarbe zuschlagen
      const src = lab.slice(), rad = 3;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (flat[i] || bg[i]) continue; const c = px(i), seen = new Set([src[i]]);
        for (let dy = -rad; dy <= rad; dy++) for (let dx = -rad; dx <= rad; dx++) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < w && yy < h && (flat[yy * w + xx] || bg[yy * w + xx])) seen.add(src[yy * w + xx]); }
        const s = [...seen]; let best = null; for (let a = 0; a < s.length; a++) for (let b = 0; b < a; b++) { if (s[a] === src[i] || s[b] === src[i]) continue; const A = P[s[a]], Bc = P[s[b]]; if (!A || !Bc) continue; const vx = [0, 1, 2].map(q => Bc[q] - A[q]), LL = vx[0] ** 2 + vx[1] ** 2 + vx[2] ** 2 || 1, tt = clamp([0, 1, 2].reduce((u, q) => u + (c[q] - A[q]) * vx[q], 0) / LL, 0, 1), dd = Math.hypot(...[0, 1, 2].map(q => A[q] + vx[q] * tt - c[q])); if (dd < 40 && (!best || dd < best.dd)) best = { dd, l: tt < 0.5 ? s[a] : s[b] }; }
        if (best) lab[i] = best.l; }
      despeckle(lab, w, h, Math.max(4, Math.round((opt.minArea || 0.6) / ((mmW / w) ** 2))));
      const area = new Float64Array(K + 1); for (let i = 0; i < N; i++) area[lab[i]]++;
      const order = [...Array(K).keys()].filter(k => area[k] > 0).sort((a, b) => area[b] * (lum(C[b]) < 60 ? 0.2 : 1) - area[a] * (lum(C[a]) < 60 ? 0.2 : 1));
      const rank = new Uint8Array(256).fill(0); order.forEach((k, r) => { rank[k] = r + 1; });
      // eingeschlossene Hintergrundfarbe -> eigene Farbe
      const grow = Math.max(1, Math.round(0.35 / (mmW / w)));
      for (const k of order) { let m = new Uint8Array(N); for (let i = 0; i < N; i++) if (lab[i] === k) m[i] = 1;
        for (let g = 0; g < grow; g++) { const nm = m.slice(); for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; if (!m[i] && lab[i] !== bgK && rank[lab[i]] > rank[k] && (m[i - 1] || m[i + 1] || m[i - w] || m[i + w])) nm[i] = 1; } m = nm; }
        const f = new Float32Array(N); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; let s = m[i] * 4; for (const [dx, dy, q] of [[1, 0, 2], [-1, 0, 2], [0, 1, 2], [0, -1, 2], [1, 1, 1], [1, -1, 1], [-1, 1, 1], [-1, -1, 1]]) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < w && yy < h) s += m[yy * w + xx] * q; } f[i] = s / 16; }
        list.push({ rings: isoRings(f, w, h, 0.47), rgb: C[k] }); }
      if (bgc) { const reach = floodBg(lab, bgK, w, h), f = new Float32Array(N); let any = 0; for (let i = 0; i < N; i++) if (lab[i] === bgK && !reach[i]) { f[i] = 1; any++; } if (any) list.unshift({ rings: isoRings(f, w, h, 0.5), rgb: bgc, enclosed: true }); }
    }
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; const minPx = 6;
    for (const l of list) for (const r of l.rings) { if (Math.abs(ringArea(r)) < minPx) continue; const b = bbox([r]); x0 = Math.min(x0, b[0]); y0 = Math.min(y0, b[1]); x1 = Math.max(x1, b[2]); y1 = Math.max(y1, b[3]); }
    if (x1 < x0) return { mode, shapes: [], w: 0, h: 0 };
    const k = opt.heightMM ? opt.heightMM / (y1 - y0) : mmW / (x1 - x0), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    for (const l of list) { const rr = l.rings.map(r => simplify(r.map(p => [(p[0] - cx) * k, (p[1] - cy) * k]), 0.035)).filter(r => r.length > 2);
      for (const s of groupRings(rr, opt.minArea || 0.6)) shapes.push({ rings: s.map(r => r.map(p => [+p[0].toFixed(3), +p[1].toFixed(3)])), rgb: l.rgb.map(Math.round), thread: E.nearestThread(l.rgb), enclosed: !!l.enclosed }); }
    return { mode, shapes, bgRgb: bgc && bgc.map(Math.round), w: (x1 - x0) * k, h: (y1 - y0) * k, colors: list.length };
  }
  const nearest = (p, C) => { let b = 0, bd = Infinity; for (let i = 0; i < C.length; i++) { const d = E.cdist(p, C[i]); if (d < bd) { bd = d; b = i; } } return b; };
  function floodBg(lab, bgK, w, h) { const o = new Uint8Array(w * h), s = []; const q = i => { if (!o[i] && lab[i] === bgK) { o[i] = 1; s.push(i); } }; for (let x = 0; x < w; x++) { q(x); q((h - 1) * w + x); } for (let y = 0; y < h; y++) { q(y * w); q(y * w + w - 1); }
    while (s.length) { const i = s.pop(), x = i % w; if (x) q(i - 1); if (x < w - 1) q(i + 1); if (i >= w) q(i - w); if (i < w * (h - 1)) q(i + w); } return o; }
  function despeckle(lab, w, h, min) { const seen = new Uint8Array(w * h);
    for (let s = 0; s < w * h; s++) { if (seen[s]) continue; const L = lab[s], px = [s], cnt = {}; seen[s] = 1; for (let k = 0; k < px.length; k++) { const i = px[k], x = i % w; for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) { if (j < 0 || j >= w * h) continue; if (lab[j] === L) { if (!seen[j]) { seen[j] = 1; px.push(j); } } else cnt[lab[j]] = (cnt[lab[j]] || 0) + 1; } }
      if (px.length < min) { let b = L, bc = 0; for (const l in cnt) if (cnt[l] > bc) { bc = cnt[l]; b = +l; } for (const i of px) lab[i] = b; } } }

  // ---------- Standardwerte ----------
  const STYLE = { type: 'auto', dens: 0.4, len: 3, ang: 45, und: 'auto', comp: 0.15, w: 1.6, pat: 'brick', satMax: 6 };

  // ---------- Stiche einer Form ----------
  class Pen { // sammelt Teilstrecken; neue Teilstrecke = Fadenschnitt
    constructor(R) { this.R = R; this.segs = []; this.cur = null; this.pos = null; }
    up() { this.cur = null; }
    to(p) { if (!this.cur) { this.cur = [p]; this.segs.push(this.cur); } else if (dist(this.pos, p) < 0.25) return; else this.cur.push(p); this.pos = p; }
    run(p, step) { if (!this.cur) return this.to(p); const a = this.pos, d = dist(a, p), n = Math.max(1, Math.ceil(d / (step || 2.2))); for (let k = 1; k <= n; k++) this.to([a[0] + (p[0] - a[0]) * k / n, a[1] + (p[1] - a[1]) * k / n]); }
    travel(p) { // nur innerhalb der Form laufen, sonst schneiden
      if (!this.cur) return this.to(p); if (dist(this.pos, p) < 0.6) return this.to(p);
      if (segIn(this.R, this.pos, p)) return this.run(p);
      const P = pathIn(this.R, this.pos, p); if (!P) { this.up(); return this.to(p); }
      for (const q of P.slice(1)) this.run(q); }
  }

  function fillRows(rings, ang, sp, inset) {
    const c = Math.cos(ang), s = Math.sin(ang), T = rings.map(r => r.map(p => [p[0] * c + p[1] * s, -p[0] * s + p[1] * c])), b = bbox(T), rows = new Map();
    for (const r of T) for (let i = 0, j = r.length - 1; i < r.length; j = i++) { let a = r[j], q = r[i]; if (a[1] > q[1]) [a, q] = [q, a]; for (let k = Math.ceil(a[1] / sp - 0.5); (k + 0.5) * sp < q[1]; k++) { const v = (k + 0.5) * sp; if (v < a[1]) continue; if (!rows.has(k)) rows.set(k, []); rows.get(k).push(a[0] + (q[0] - a[0]) * (v - a[1]) / (q[1] - a[1])); } }
    const out = []; for (let k = Math.floor(b[1] / sp) - 1; k <= b[3] / sp + 1; k++) { const xs = rows.get(k), segs = []; if (xs) { xs.sort((p, q) => p - q); for (let i = 0; i + 1 < xs.length; i += 2) { const a = xs[i] + inset, e = xs[i + 1] - inset; if (e - a >= (inset > 0 ? 0.6 : 0.1)) segs.push({ a, b: e, v: (k + 0.5) * sp, k, used: false }); } } out.push(segs); }
    // zusammenhaengende Bahnen; an Verzweigungen beginnt eine neue
    const regs = [], ov = (p, q) => p.a < q.b && p.b > q.a;
    out.forEach((row, i) => row.forEach(sg => { if (sg.used) return; const reg = []; let cur = sg, j = i; for (;;) { cur.used = true; reg.push(cur); j++; const nx = (out[j] || []).filter(t => ov(t, cur)); if (nx.length !== 1 || nx[0].used) break; if (out[j - 1].filter(t => ov(t, nx[0])).length !== 1) break; cur = nx[0]; } regs.push(reg); }));
    return { regs, xy: (u, v) => [u * c - v * s, u * s + v * c] };
  }

  function rowsFill(P, rings, ang, sp, st, entry, under) {
    const { regs, xy } = fillRows(rings, ang, sp, under ? 0.6 : -(st.comp || 0) ), todo = regs.slice(), LEN = under ? 3 : st.len, SAT = 7;
    const off = k => st.pat === 'half' ? (k & 1) * 0.5 : st.pat === 'line' ? 0 : st.pat === 'random' ? Math.abs(Math.sin(k * 12.9898) * 43758.5453) % 1 : ((k % 3) + 3) % 3 / 3;
    while (todo.length) { let best = null; const from = P.pos || entry;
      for (const r of todo) for (const end of [0, 1]) for (const side of [0, 1]) { const g = end ? r[r.length - 1] : r[0], p = xy(side ? g.b : g.a, g.v), d = from ? dist(from, p) : g.v; if (!best || d < best.d) best = { d, r, end, side, p }; }
      todo.splice(todo.indexOf(best.r), 1); const rr = best.end ? best.r.slice().reverse() : best.r; let side = best.side;
      rr.forEach((g, n) => { const a = side ? g.b : g.a, b = side ? g.a : g.b, pa = xy(a, g.v), pb = xy(b, g.v), L = Math.abs(b - a);
        if (!n || dist(P.pos, pa) > 2) P.travel(pa); else P.to(pa);
        if (under) P.run(pb, 3); else { if (L > SAT || (st.pat !== 'brick' && L > LEN * 1.6)) { const o = off(g.k) * LEN, us = []; for (let q = Math.ceil((g.a - o) / LEN); q * LEN + o < g.b; q++) { const u = q * LEN + o; if (u > g.a + 0.9 && u < g.b - 0.9) us.push(u); } if (side) us.reverse(); for (const u of us) P.to(xy(u, g.v)); } P.to(pb); }
        side = 1 - side; }); }
  }

  const resample = (r, step, closed) => { const q = closed ? r.concat([r[0]]) : r, s = [0]; for (let i = 1; i < q.length; i++) s.push(s[i - 1] + dist(q[i], q[i - 1])); const L = s[s.length - 1]; if (L < 1e-6) return [q[0]]; const n = Math.max(closed ? 3 : 1, Math.round(L / step)), o = []; let j = 0; for (let i = 0; i <= n; i++) { const t = L * i / n; while (j < s.length - 2 && s[j + 1] < t) j++; const f = (t - s[j]) / (s[j + 1] - s[j] || 1); o.push(q[j].map((v, c) => v + (q[j + 1][c] - v) * f)); } return o; };
  const startAt = (r, p) => { if (!p) return r; let b = 0, bd = Infinity; r.forEach((q, i) => { const d = dist(p, q); if (d < bd) { bd = d; b = i; } }); return r.slice(b).concat(r.slice(0, b)); };

  // Ecken behalten: Umriss in Laufstiche teilen, Ecken sind immer Einstiche
  function outlinePts(r, step) { const n = r.length, corner = r.map((p, i) => { const a = r[(i + n - 1) % n], b = r[(i + 1) % n], t = Math.atan2(p[1] - a[1], p[0] - a[0]) - Math.atan2(b[1] - p[1], b[0] - p[0]); return Math.abs(Math.atan2(Math.sin(t), Math.cos(t))) > 0.6; });
    const out = [r[0]]; let run = [r[0]]; for (let i = 1; i <= n; i++) { const p = r[i % n]; run.push(p); if (corner[i % n] || i === n) { out.push(...resample(run, step, false).slice(1)); run = [p]; } } return out; }

  function satinBand(P, C, sp, minW, comp, trimmed) { // C: [{p, l, r}] Mitte + Schienen; Satin von Anfang bis Ende
    let last = null, side = 0, n = 0; const N = C.length;
    for (let i = 0; i < N; i++) { const c = C[i]; if (trimmed && trimmed(i)) continue;
      if (last && i < N - 1) { const dl = dist(last.l, c.l), dr = dist(last.r, c.r); if (Math.max(dl, dr) < sp) continue; }
      let l = c.l, r = c.r; const wd = dist(l, r) || 1e-6, ex = Math.max(minW, wd + 2 * comp) / wd, mx = (l[0] + r[0]) / 2, my = (l[1] + r[1]) / 2;
      l = [mx + (l[0] - mx) * ex, my + (l[1] - my) * ex]; r = [mx + (r[0] - mx) * ex, my + (r[1] - my) * ex];
      if (last) { const dl = dist(last.l, c.l), dr = dist(last.r, c.r); if ((n & 1) && dl < sp * 0.45) l = [l[0] + (mx - l[0]) * 0.4, l[1] + (my - l[1]) * 0.4]; if ((n & 1) && dr < sp * 0.45) r = [r[0] + (mx - r[0]) * 0.4, r[1] + (my - r[1]) * 0.4]; }
      if (P.cur && dist(P.pos, l) > 1.5 && !last) P.run(l); else P.to(l);
      const W = dist(l, r); if (W > 7) { const m = Math.ceil(W / 5), sh = (n % 3 - 1) * 0.18; for (let q = 1; q < m; q++) { const t = (q + sh) / m; P.to([l[0] + (r[0] - l[0]) * t, l[1] + (r[1] - l[1]) * t]); } }
      P.to(r); last = c; n++; }
  }

  // --- Satin-Saeulen aus dem Skelett ---
  function thin(m, w, h) {
    let act = []; for (let i = 0; i < w * h; i++) if (m[i]) act.push(i); let ch = true;
    while (ch) { ch = false; for (let s = 0; s < 2; s++) { const del = []; for (const i of act) { if (!m[i]) continue; const a = m[i - w], b = m[i - w + 1], c = m[i + 1], d = m[i + w + 1], e = m[i + w], f = m[i + w - 1], g = m[i - 1], k = m[i - w - 1], B = a + b + c + d + e + f + g + k; if (B < 2 || B > 6) continue;
        const A = (!a && b) + (!b && c) + (!c && d) + (!d && e) + (!e && f) + (!f && g) + (!g && k) + (!k && a); if (A !== 1) continue; if (s ? (a && c && g) || (a && e && g) : (a && c && e) || (c && e && g)) continue; del.push(i); }
      for (const i of del) m[i] = 0; if (del.length) ch = true; } act = act.filter(i => m[i]); }
    for (const i of act) { const N = m[i - w], e = m[i + 1], S = m[i + w], W = m[i - 1]; if ((N && e && !S && !W && !m[i + w - 1]) || (e && S && !N && !W && !m[i - w - 1]) || (S && W && !N && !e && !m[i - w + 1]) || (W && N && !S && !e && !m[i + w + 1])) m[i] = 0; }
  }
  const plen = p => { let L = 0; for (let i = 1; i < p.length; i++) L += dist(p[i], p[i - 1]); return L; };

  function strokesOf(rings, R) {
    const sk = R.m.slice(); thin(sk, R.w, R.h); const dt = R.dt;
    let ed = E.skelGraph(sk, dt, R.w, R.h).map(([u, v, p]) => ({ u, v, p }));
    for (let it = 0; it < 3; it++) { const deg = {}; ed.forEach(e => { deg[e.u] = (deg[e.u] || 0) + 1; deg[e.v] = (deg[e.v] || 0) + 1; }); const n = ed.length;
      ed = ed.filter(e => { const lu = deg[e.u] === 1, lv = deg[e.v] === 1; if (lu === lv || n === 1) return true; const p = lu ? e.p.slice().reverse() : e.p, hw = p[0][2], tip = p[p.length - 1][2], L = plen(p); return !(L < hw * 0.9 + 1.5 || (L < hw * 1.9 && tip < hw * 0.5)); }); if (ed.length === n) break; }
    if (!ed.length) return null;
    const mm = p => [R.ox + (p[0] + 0.5) * R.mpp, R.oy + (p[1] + 0.5) * R.mpp, p[2] * R.mpp];
    ed.forEach(e => { e.p = e.p.map(mm); e.L = plen(e.p); });
    const ends = {}; ed.forEach((e, i) => { for (const s of [0, 1]) { const p = s ? e.p.slice().reverse() : e.p, hw = p[0][2]; let a = null, b = null, L = 0; for (let k = 1; k < p.length; k++) { L += dist(p[k], p[k - 1]); if (!a && L >= hw * 0.9) a = p[k]; if (L >= hw * 2.6 + 0.4) { b = p[k]; break; } } a = a || p[0]; b = b || p[p.length - 1]; if (dist(a, b) < 0.15) a = p[0]; const d = dist(a, b) || 1; const n = s ? e.v : e.u; (ends[n] = ends[n] || []).push({ i, s, d: [(b[0] - a[0]) / d, (b[1] - a[1]) / d] }); } });
    const mate = {}; for (const n in ends) { const q = ends[n], c = []; for (let a = 0; a < q.length; a++) for (let b = 0; b < a; b++) { if (q[a].i === q[b].i && ed.length > 1 && q.length > 2) continue; const cs = -(q[a].d[0] * q[b].d[0] + q[a].d[1] * q[b].d[1]); c.push([cs, q[a], q[b]]); } c.sort((x, y) => y[0] - x[0]); const used = new Set(), lim = q.length === 2 ? 0.45 : 0.72; for (const [cs, a, b] of c) if (cs > lim && !used.has(a) && !used.has(b)) { used.add(a); used.add(b); mate[a.i + ':' + a.s] = b; mate[b.i + ':' + b.s] = a; } }
    const done = new Set(), S = []; const chain = (i, s) => { const out = []; let c = { i, s }; for (;;) { if (done.has(c.i)) return { out, closed: out.length > 0 && c.i === i }; done.add(c.i); out.push(c); const m = mate[c.i + ':' + (1 - c.s)]; if (!m) return { out, closed: false }; c = { i: m.i, s: m.s }; } };
    const build = ch => { let P = [], nodes = [], L = 0; ch.out.forEach((c, k) => { const e = ed[c.i], p = c.s ? e.p.slice().reverse() : e.p; nodes.push([c.s ? e.v : e.u, L]); if (P.length) L += dist(P[P.length - 1], p[0]); P = P.concat(P.length ? p.slice(1) : p); L += c.L || e.L; if (k === ch.out.length - 1) nodes.push([c.s ? e.u : e.v, L]); }); return { P, nodes, closed: ch.closed || (ch.out.length === 1 && ed[ch.out[0].i].u === ed[ch.out[0].i].v && ed.length === 1) }; };
    ed.forEach((e, i) => { for (const s of [0, 1]) if (!done.has(i) && !mate[i + ':' + s]) S.push(build(chain(i, s))); }); ed.forEach((e, i) => { if (!done.has(i)) S.push(build(chain(i, 0))); });
    // glaetten, verlaengern, Schienen per Strahl auf den echten Umriss
    const edges = []; for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) edges.push([r[j][0], r[j][1], r[i][0] - r[j][0], r[i][1] - r[j][1]]);
    const ray = (p, d) => { let b = Infinity; for (const [x, y, ex, ey] of edges) { const den = d[0] * ey - d[1] * ex; if (Math.abs(den) < 1e-9) continue; const qx = x - p[0], qy = y - p[1], t = (qx * ey - qy * ex) / den, u = (qx * d[1] - qy * d[0]) / den; if (t > 1e-4 && u >= 0 && u <= 1 && t < b) b = t; } return b; };
    // Mittellinie biegt an Ecken/Enden ab: letztes Stueck kappen und gerade weiterfuehren
    const straight = s => { if (s.closed || s.P.length < 4) return; for (const e of [1, 0]) { const node = e ? s.nodes[s.nodes.length - 1][0] : s.nodes[0][0], deg = (ends[node] || []).length; if (deg > 2) continue; let Q = resample(e ? s.P.slice().reverse() : s.P, 0.1, false); const n = Q.length, probe = Q.slice(0, Math.min(n, 60)).map(q => q[2]).sort((a, b) => a - b), hw = probe[Math.floor(probe.length * 0.6)], cut = Math.round(hw * 10), far = Math.round(hw * 28) + 4; if (n < cut + 10) continue;
      const A = Q[cut], B = Q[Math.min(n - 1, far)], d = dist(A, B); if (d < hw * 0.6) continue; const v = [(A[0] - B[0]) / d, (A[1] - B[1]) / d], pro = (Q[0][0] - A[0]) * v[0] + (Q[0][1] - A[1]) * v[1], L = clamp(pro, 0, cut * 0.1), add = []; for (let k = Math.floor(L * 10); k > 0; k--) add.push([A[0] + v[0] * 0.1 * k, A[1] + v[1] * 0.1 * k, hw]); Q = add.concat(Q.slice(cut)); if (Q.length > 3) s.P = e ? Q.reverse() : Q; } };
    const ext = {}; // an Eckknoten nur eine Saeule bis zum Rand
    for (const s of S) { straight(s); let Q = resample(s.P, 0.1, false); s.k0 = 0; const n = Q.length, med = Q.map((q, i) => { const k = Math.round(clamp(q[2] * 14, 5, 25)), a = []; for (let j = Math.max(0, i - k); j <= Math.min(n - 1, i + k); j += 2) a.push(Q[j][2]); a.sort((x, y) => x - y); return a[Math.floor(a.length * 0.4)]; });
      const W = Math.max(...med); s.hw = med; for (let it = 0; it < 2; it++) { const rad = Math.round(clamp(W * 6, 3, 12)); Q = Q.map((q, i) => { let k = s.closed ? rad : Math.min(rad, i, n - 1 - i), a = 0, b = 0, c = 0; for (let j = i - k; j <= i + k; j++) { const o = Q[s.closed ? (j + n - 1) % (n - 1) : j]; a += o[0]; b += o[1]; c++; } return [a / c, b / c, q[2]]; }); }
      s.Q = Q; s.scale = (n - 1) / (s.nodes[s.nodes.length - 1][1] || 1); }
    for (const s of S) { if (s.closed) continue; for (const e of [1, 0]) { const Q = s.Q, n = Q.length, node = e ? s.nodes[s.nodes.length - 1][0] : s.nodes[0][0], deg = (ends[node] || []).length; if (deg > 2 || (deg === 2 && ext[node])) continue; if (deg === 2) ext[node] = 1;
      const hw = s.hw[e ? n - 1 : 0], i0 = e ? n - 1 : 0, i1 = e ? Math.max(0, n - 1 - Math.round(hw * 12 + 3)) : Math.min(n - 1, Math.round(hw * 12 + 3)), A = Q[i0], B = Q[i1], d = dist(A, B); if (d < 0.05) continue; const v = [(A[0] - B[0]) / d, (A[1] - B[1]) / d], t = ray(A, v) - 0.08; if (!(t > 0.1) || t > hw * 2.6 + 0.3) continue; const m = Math.round(t / 0.1), add = []; for (let k = 1; k <= m; k++) add.push([A[0] + v[0] * 0.1 * k, A[1] + v[1] * 0.1 * k, hw]);
      if (e) { s.Q = Q.concat(add); s.hw = s.hw.concat(add.map(() => hw)); } else { s.Q = add.reverse().concat(Q); s.hw = add.map(() => hw).concat(s.hw); s.k0 = add.length; } } }
    for (const s of S) { const Q = s.Q, n = Q.length; s.C = Q.map((q, i) => { const hw = s.hw[i], k = Math.max(2, Math.round(hw * 5)), a = Q[s.closed ? (i - k + n - 1) % (n - 1) : Math.max(0, i - k)], b = Q[s.closed ? (i + k) % (n - 1) : Math.min(n - 1, i + k)], d = dist(a, b) || 1, nx = -(b[1] - a[1]) / d, ny = (b[0] - a[0]) / d, cap = hw * 1.45 + 0.15, l0 = ray(q, [nx, ny]), r0 = ray(q, [-nx, -ny]); return { p: q, nx, ny, a: l0 > cap ? hw : l0, b: r0 > cap ? hw : r0 }; });
      const sm = key => { const v = s.C.map(c => c[key]); s.C.forEach((c, i) => { let t = 0, m = 0; for (let j = Math.max(0, i - 1); j <= Math.min(n - 1, i + 1); j++) { t += v[j]; m++; } c['s' + key] = t / m; }); }; sm('a'); sm('b');
      s.C = s.C.map(c => ({ p: c.p, l: [c.p[0] + c.nx * c.sa, c.p[1] + c.ny * c.sa], r: [c.p[0] - c.nx * c.sb, c.p[1] - c.ny * c.sb], w: c.sa + c.sb })); s.J = s.nodes.map(([id, L]) => [id, clamp(Math.round(L * s.scale) + s.k0, 0, n - 1)]); s.len = n * 0.1; }
    return S;
  }

  function coverSegs(R, segs) { const cov = new Uint8Array(R.w * R.h), rad = Math.max(1, Math.round(0.2 / R.mpp)); for (const s of segs) for (let i = 1; i < s.length; i++) { const a = s[i - 1], b = s[i], n = Math.ceil(dist(a, b) / (R.mpp * 0.8)); for (let k = 0; k <= n; k++) { const j = R.idx([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); if (j < 0) continue; for (let d = -rad; d <= rad; d++) { cov[j + d] = 1; cov[j + d * R.w] = 1; } } }
    let a = 0, u = 0; const rest = new Float32Array(R.w * R.h); for (let i = 0; i < R.m.length; i++) if (R.m[i]) { a++; if (!cov[i]) { u++; rest[i] = 1; } } return { rest, miss: u / Math.max(1, a) }; }
  function coverage(R, S) { // Pixel, die die Saeulen nicht treffen
    const cov = new Uint8Array(R.w * R.h); let spill = 0, tot = 0;
    for (const s of S) for (const c of s.C) { const n = Math.ceil(dist(c.l, c.r) / (R.mpp * 0.6)); for (let k = 0; k <= n; k++) { const t = n ? k / n : 0, i = R.idx([c.l[0] + (c.r[0] - c.l[0]) * t, c.l[1] + (c.r[1] - c.l[1]) * t]); if (i < 0) continue; tot++; if (!R.m[i]) spill++; const w = R.w; cov[i] = cov[i + 1] = cov[i - 1] = cov[i + w] = cov[i - w] = 1; } }
    let a = 0, u = 0; const rest = new Float32Array(R.w * R.h); for (let i = 0; i < R.m.length; i++) if (R.m[i]) { a++; if (!cov[i]) { u++; rest[i] = 1; } }
    return { rest, miss: u / Math.max(1, a), spill: spill / Math.max(1, tot) };
  }

  function satinShape(P, S, cov, rings, st, entry) {
    const R = P.R, start = p => { P.travel(p); };
    if (cov === 'probe') cov = { miss: 0 };
    // Restecken zuerst unterfuellen
    if (cov.miss > 0.002) { const rr = groupRings(isoRings(cov.rest, R.w, R.h, 0.5).map(r => simplify(r.map(p => [R.ox + (p[0] + 0.5) * R.mpp, R.oy + (p[1] + 0.5) * R.mpp]), 0.05)).filter(r => r.length > 2), 0.5); for (const g of rr) { const b = bbox(g); rowsFill(P, g, Math.atan2(b[3] - b[1], b[2] - b[0]) , Math.max(0.35, st.dens), Object.assign({}, st, { comp: 0 }), entry); } }
    const from = entry; let root = S[0], rt = 0, bd = Infinity;
    for (const s of S) for (const t of s.closed ? [0] : [0, s.C.length - 1]) { const d = from ? dist(from, s.C[t].p) : s.C[t].p[0]; if (d < bd) { bd = d; root = s; rt = t; } }
    if (root.closed && from) { const n = root.C.length - 1; let b = 0; root.C.forEach((c, i) => { if (dist(from, c.p) < dist(from, root.C[b].p)) b = i; }); if (b % n) { root.C = root.C.slice(b, n).concat(root.C.slice(0, b + 1)); root.J = root.J.map(([id, t]) => [id, (t - b + n) % n]); } rt = 0; }
    const minW = 0.8, vis = new Set(); const zz = st.und !== 'none' && st.und !== 'center';
    const visit = (s, t0, par) => { vis.add(s); const C = s.C, N = C.length - 1;
      const skip = par ? i => { const p = C[i].p; if (Math.abs(i - t0) > 60) return false; let m = Infinity, w = 0; for (const q of par.C) { const d = dist(p, q.p); if (d < m) { m = d; w = q.w; } } return m < w * 0.28; } : null;
      const half = (a, b) => { const dir = b >= a ? 1 : -1, kids = s.J.filter(([, t]) => dir > 0 ? t >= a && t <= b : t <= a && t >= b).sort((p, q) => dir * (p[1] - q[1])); let k = 0, acc = 0, sd = 1;
        const doKids = i => { while (k < kids.length && (dir > 0 ? kids[k][1] <= i : kids[k][1] >= i)) { const [id, t] = kids[k++]; for (const o of S) { if (vis.has(o)) continue; const j = o.J.find(q => q[0] === id); if (j) { P.travel(C[t].p); visit(o, j[1], s); P.travel(C[t].p); } } } };
        for (let i = a; dir > 0 ? i <= b : i >= b; i += dir) { acc += 0.1; const c = C[i], wide = zz && c.w > 2.2; if (acc >= (wide ? 1.1 : 1.8) || i === b) { acc = 0; if (wide && i !== b) { sd = -sd; const q = sd > 0 ? c.l : c.r; P.to([c.p[0] + (q[0] - c.p[0]) * 0.6, c.p[1] + (q[1] - c.p[1]) * 0.6]); } else P.to(c.p.slice(0, 2)); } doKids(i); }
        const back = dir > 0 ? C.slice(a, b + 1).reverse() : C.slice(b, a + 1), idx = dir > 0 ? i => b - i : i => b + i; satinBand(P, back, st.dens, minW, st.comp, skip ? i => skip(idx(i)) : null); };
      if (t0 < N) half(t0, N); if (t0 > 0) { if (t0 < N) P.travel(C[t0].p.slice(0, 2)); half(t0, 0); } };
    start(root.C[rt].p.slice(0, 2)); visit(root, rt, null); for (const s of S) if (!vis.has(s)) { start(s.C[0].p.slice(0, 2)); visit(s, 0, null); }
  }

  // Form einmal untersuchen (Raster, Skelett) und merken
  const info = new WeakMap();
  function analyse(rings) { let q = info.get(rings); if (q) return q; const R = raster(rings); let mx = 0; const dt = R.dt; for (let i = 0; i < dt.length; i++) if (dt[i] > mx) mx = dt[i]; q = { R, maxW: 2 * mx * R.mpp, area: areaOf(rings) }; info.set(rings, q); return q; }
  const strokeInfo = (q, rings) => { if (q.S === undefined) { q.S = strokesOf(rings, q.R); if (q.S) q.cov = coverage(q.R, q.S); } return q.S; };

  function autoType(rings, st) { const q = analyse(rings), lim = st.satMax || 6; if (q.auto && q.lim === lim) return q.auto; q.lim = lim; q.auto = 'fill'; if (q.maxW <= lim * 1.35) { const S = strokeInfo(q, rings); if (S) { const L = S.reduce((a, s) => a + s.len, 0); const mean = q.area / L; const over = S.reduce((a, s) => a + s.C.reduce((x, c) => x + c.w, 0) * 0.1, 0) / q.area; const T = new Pen(q.R); satinShape(T, S.map(s => Object.assign({}, s)), 'probe', rings, st, null); q.cov = Object.assign(q.cov, { miss: coverSegs(q.R, T.segs).miss }); const holes = rings.length - 1; q.stat = { mean, holes, over, miss: q.cov.miss, spill: q.cov.spill, L }; if (mean < 1.1 ? L > mean * 1.8 && q.cov.miss < 0.25 : L > mean * 1.6 && mean <= lim && over < 1.32 && q.cov.miss < 0.045 && q.cov.spill < 0.06) q.auto = 'satin'; } } return q.auto; }

  function photoStitch(P, o, st) { // Helligkeit -> Zickzackbreite
    const g = o.photo, c = Math.cos(o.rot || 0), s = Math.sin(o.rot || 0), W = o.w, H = o.h, a = (st.ang || 0) * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a), sp = st.dens < 0.7 ? 1.1 : st.dens, R = Math.hypot(W, H) / 2;
    const dark = (x, y) => { const u = (x / W + 0.5) * g.w, v = (y / H + 0.5) * g.h, i = Math.floor(u), j = Math.floor(v); if (i < 0 || j < 0 || i >= g.w || j >= g.h) return 0; const q = 1 - g.d.charCodeAt(j * g.w + i) / 255; return clamp((q - 0.5) * (1 + (st.con || 0.3)) + 0.5 + (st.bri || 0), 0, 1); };
    const world = (x, y) => { if (o.mir) x = -x; return [x * c - y * s + o.x, x * s + y * c + o.y]; }; let row = 0;
    for (let v = -R; v <= R; v += sp, row++) { let gap = 99, sd = 1, dir = row & 1 ? -1 : 1; for (let u = -R; u <= R;) { const uu = u * dir, x = uu * ca - v * sa, y = uu * sa + v * ca; if (Math.abs(x) > W / 2 || Math.abs(y) > H / 2) { u += 0.4; gap += 0.4; continue; } const q = dark(x, y); if (q < 0.1) { u += 0.4; gap += 0.4; continue; } if (gap > 3 && P.cur && !(gap > 90 && dist(P.pos, world(x, y)) < sp * 3)) P.up(); gap = 0; const am = Math.min(sp * 0.62, 0.1 + q * sp * 0.58); sd = -sd; P.to(world(x - sa * am * sd, y + ca * am * sd)); u += 1.1 - 0.72 * q; } if (P.cur) gap = 99; }
  }

  /* Eine Form sticken. entry = letzter Nadelpunkt. Rueckgabe: Liste von Teilstrecken [[x,y],...] */
  function stitchObj(o, entry) {
    const st = Object.assign({}, STYLE, o.st), e0 = o.start || entry || null;
    if (o.k === 'raw') return o.segs;
    if (o.k === 'photo') { const P = new Pen(null); photoStitch(P, o, st); return P.segs.filter(s => s.length > 2); }
    if (o.k === 'line') { const P = new Pen(null), rev = !o.closed && !o.start && entry && dist(entry, o.pts[o.pts.length - 1]) < dist(entry, o.pts[0]); let pts = rev ? o.pts.slice().reverse() : o.pts; if (o.closed) pts = startAt(pts, e0); lineStitch(P, pts, o.closed, st.type === 'auto' ? 'run' : st.type, st); return P.segs; }
    const rings = o.rings, q = analyse(rings), P = new Pen(q.R); let type = st.type === 'auto' ? autoType(rings, st) : st.type;
    if (type === 'run' || type === 'bean' || type === 'osatin') { let left = rings.slice(); while (left.length) { const f = P.pos || e0; let b = 0, bd = Infinity; left.forEach((r, i) => { const d = f ? Math.min(...r.map(p => dist(p, f))) : i; if (d < bd) { bd = d; b = i; } }); const r = left.splice(b, 1)[0]; if (P.cur) P.up(); lineStitch(P, startAt(r, f), true, type === 'osatin' ? 'satin' : type, st); } return P.segs; }
    if (type === 'satin' && strokeInfo(q, rings)) { const cp = () => q.S.map(s => Object.assign({}, s)), T = new Pen(q.R); satinShape(T, cp(), 'probe', rings, st, e0); satinShape(P, cp(), coverSegs(q.R, T.segs), rings, st, e0); return P.segs; }
    if (type === 'contour') { const sp = Math.max(0.35, st.dens), dt = q.R.dt, f = new Float32Array(dt.length); for (let i = 0; i < f.length; i++) f[i] = dt[i] * q.R.mpp - q.R.mpp / 2; let lev = []; for (let d = 0.15; d < q.maxW / 2; d += sp) for (const r of isoRings(f, q.R.w, q.R.h, d)) { const m = r.map(p => [q.R.ox + (p[0] + 0.5) * q.R.mpp, q.R.oy + (p[1] + 0.5) * q.R.mpp]); const k = simplify(m, 0.04); if (k.length > 2 && Math.abs(ringArea(k)) > 0.15) lev.push(k); }
      while (lev.length) { const from = P.pos || e0; let b = 0, bd = Infinity; lev.forEach((r, i) => { let d = from ? Infinity : i; if (from) for (const p of r) d = Math.min(d, dist(p, from)); if (d < bd - 0.01) { bd = d; b = i; } }); const r = startAt(lev.splice(b, 1)[0], from); P.travel(r[0]); for (const p of outlinePts(r, Math.min(st.len, 2.2)).slice(1)) P.to(p); } return P.segs; }
    if (type === 'cross') { const g = clamp(st.dens * 5, 1.4, 4), b = bbox(rings), cells = []; let k = 0; for (let y = Math.ceil(b[1] / g) * g; y < b[3]; y += g, k++) { const row = []; for (let x = Math.ceil(b[0] / g) * g; x < b[2]; x += g) if (inside(rings, x, y)) row.push([x, y]); if (k & 1) row.reverse(); cells.push(...row); }
      const h = g / 2; for (const [x, y] of cells) { if (P.cur && dist(P.pos, [x, y]) > g * 1.6) P.travel([x - h, y - h]); for (const p of [[x - h, y - h], [x + h, y + h], [x, y], [x - h, y + h], [x + h, y - h]]) P.to(p); } return P.segs; }
    // Fuellung
    const ang = st.ang * Math.PI / 180, und = st.und === 'auto' ? (q.area > 60 ? 'both' : q.area > 6 ? 'edge' : 'none') : st.und;
    if ((und === 'edge' || und === 'both') && q.maxW > 1.4) { const f = new Float32Array(q.R.dt.length); for (let i = 0; i < f.length; i++) f[i] = q.R.dt[i] * q.R.mpp; let rr = isoRings(f, q.R.w, q.R.h, 0.55).map(r => simplify(r.map(p => [q.R.ox + (p[0] + 0.5) * q.R.mpp, q.R.oy + (p[1] + 0.5) * q.R.mpp]), 0.06)).filter(r => r.length > 3 && Math.abs(ringArea(r)) > 0.8); while (rr.length) { const from = P.pos || e0; let b = 0, bd = Infinity; rr.forEach((r, i) => { const d = from ? Math.min(...r.map(p => dist(p, from))) : i; if (d < bd) { bd = d; b = i; } }); const r = startAt(rr.splice(b, 1)[0], from); P.travel(r[0]); for (const p of outlinePts(r, 2.2).slice(1)) P.to(p); } }
    if (und === 'cross' || und === 'both') rowsFill(P, rings, ang + Math.PI / 2, 2.2, st, e0, true);
    rowsFill(P, rings, ang, st.dens, st, e0, false);
    return P.segs;
  }

  function lineStitch(P, pts, closed, type, st) {
    if (type === 'satin' || type === 'zigzag') { const hw = Math.max(0.4, st.w / 2); let Q = resample(pts, 0.1, closed); const n = Q.length, k = Math.max(2, Math.round(hw * 4)); if (n < 4) return;
      const C = Q.map((q, i) => { const a = Q[closed ? (i - k + (n - 1) * 9) % (n - 1) : Math.max(0, i - k)], b = Q[closed ? (i + k) % (n - 1) : Math.min(n - 1, i + k)], d = dist(a, b) || 1, nx = -(b[1] - a[1]) / d * hw, ny = (b[0] - a[0]) / d * hw; return { p: q, l: [q[0] + nx, q[1] + ny], r: [q[0] - nx, q[1] - ny], w: hw * 2 }; });
      if (type === 'satin') for (let i = 0; i < n; i += 18) P.to(Q[i]); if (type === 'satin') { P.to(Q[n - 1]); satinBand(P, C.slice().reverse(), st.dens, 0.8, 0); } else satinBand(P, C, 1.6, 0.8, 0); return; }
    const R = closed ? outlinePts(pts, Math.min(st.len, 2.5)) : resample(pts, Math.min(st.len, 2.5), false); P.to(R[0]); for (let i = 1; i < R.length; i++) { P.to(R[i]); if (type === 'bean') { P.to(R[i - 1]); P.to(R[i]); } }
  }

  // ---------- Alles zusammensetzen ----------
  const cache = new WeakMap();
  /* objs in Stickreihenfolge. opt: {join (mm; Luecken bis dahin ohne Schnitt), name}. Ergebnis passt zu E.writePES/E.writeDST. own[i] = Objekt-Index je Stich */
  function build(objs, opt) {
    opt = opt || {}; const st = [], own = [], colors = [], spans = []; let pos = null, col = null, trims = 0, open = false, prev = null, brk = false;
    const push = (p, c, i) => { st.push([Math.round(p[0] * 10), Math.round(p[1] * 10), c]); own.push(i); };
    const tie = (p, q, i) => { const d = dist(p, q) || 1, a = [p[0] + (q[0] - p[0]) / d * 0.5, p[1] + (q[1] - p[1]) / d * 0.5]; push(a, 's', i); push(p, 's', i); push(a, 's', i); push(p, 's', i); };
    const cut = i => { if (!open) return; if (prev) tie(pos, prev, i); push(pos, 't', i); trims++; open = false; };
    objs.forEach((o, oi) => { if (o.hide) return; const key = pos ? Math.round(pos[0]) + ',' + Math.round(pos[1]) : '-'; let c = cache.get(o); if (!c) cache.set(o, c = {}); if (c.key !== key) { c.key = key; c.segs = stitchObj(o, pos).filter(s => s.length > 1); }
      const s0 = st.length; if (!c.segs.length) { spans.push([oi, s0, s0]); return; }
      if (col !== o.thread || brk) { cut(oi); if (col !== null) push(pos, 'c', oi); colors.push(o.thread); col = o.thread; } brk = !!o.stop;
      for (const s of c.segs) { if (open && dist(pos, s[0]) <= (opt.join || 0.3)) { if (dist(pos, s[0]) > 0.05) push(s[0], 's', oi); } else { cut(oi); push(s[0], 'j', oi); push(s[0], 's', oi); tie(s[0], s[1], oi); open = true; }
        for (let k = 1; k < s.length; k++) { const a = s[k - 1], b = s[k], d = dist(a, b), n = Math.ceil(d / 12); for (let q = 1; q <= n; q++) push([a[0] + (b[0] - a[0]) * q / n, a[1] + (b[1] - a[1]) * q / n], 's', oi); } prev = s[s.length - 2]; pos = s[s.length - 1]; }
      spans.push([oi, s0, st.length]); });
    cut(objs.length - 1);
    let b = [Infinity, Infinity, -Infinity, -Infinity], n = 0, thr = 0, lp = null; for (const q of st) { if (q[2] === 's') { n++; b = [Math.min(b[0], q[0]), Math.min(b[1], q[1]), Math.max(b[2], q[0]), Math.max(b[3], q[1])]; if (lp) thr += Math.hypot(q[0] - lp[0], q[1] - lp[1]); lp = q; } else if (q[2] !== 'c') lp = q[2] === 'j' ? q : null; }
    return { stitches: st, own, colors, spans, name: opt.name || 'Motiv', count: n, trims, colorChanges: Math.max(0, colors.length - 1), box: n ? b.map(v => v / 10) : [0, 0, 0, 0], widthMM: n ? (b[2] - b[0]) / 10 : 0, heightMM: n ? (b[3] - b[1]) / 10 : 0, threadM: thr / 10000 };
  }

  // Stiche stueckweise vorberechnen, damit das Handy bedienbar bleibt. alive() = false bricht ab
  async function prepare(objs, alive, tick) { let pos = null, t = Date.now(); for (let i = 0; i < objs.length; i++) { const o = objs[i]; if (o.hide) continue; const key = pos ? Math.round(pos[0]) + ',' + Math.round(pos[1]) : '-'; let c = cache.get(o); if (!c) cache.set(o, c = {}); if (c.key !== key) { const segs = stitchObj(o, pos).filter(s => s.length > 1); c.key = key; c.segs = segs; } if (c.segs.length) { const s = c.segs[c.segs.length - 1]; pos = s[s.length - 1]; }
      if (Date.now() - t > 40) { if (tick) tick(i / objs.length); await new Promise(r => setTimeout(r, 0)); if (!alive()) return false; t = Date.now(); } } return true; }
  const segsOf = o => { const c = cache.get(o); return c && c.segs; };

  // ---------- Formen bearbeiten ----------
  const shapesFrom = (R, f, t, min) => groupRings(isoRings(f, R.w, R.h, t).map(r => simplify(r.map(p => [R.ox + (p[0] + 0.5) * R.mpp, R.oy + (p[1] + 0.5) * R.mpp]), 0.035)).filter(r => r.length > 2), min || 0.3);
  function padRaster(ringsList, pad) { const b = bbox([].concat(...ringsList)), a = [b[0] - pad, b[1] - pad, b[2] + pad, b[3] + pad], mpp = Math.max(0.1, Math.sqrt((a[2] - a[0]) * (a[3] - a[1]) / 1e6)), w = Math.ceil((a[2] - a[0]) / mpp) + 4, h = Math.ceil((a[3] - a[1]) / mpp) + 4, R = { w, h, ox: a[0] - 2 * mpp, oy: a[1] - 2 * mpp, mpp, m: new Uint8Array(w * h) };
    for (const rings of ringsList) scan(rings, R.oy, mpp, h, (y, xs) => { for (let i = 0; i + 1 < xs.length; i += 2) { const p = Math.max(0, Math.ceil((xs[i] - R.ox) / mpp - 0.5)), e = Math.min(w - 1, Math.floor((xs[i + 1] - R.ox) / mpp - 0.5)); for (let x = p; x <= e; x++) R.m[y * w + x] = 1; } }); return R; }
  // Umriss aller Formen um d mm nach aussen, Loecher optional gefuellt
  function offset(ringsList, d, fill) { const R = padRaster(ringsList, d + 1), inv = new Uint8Array(R.m.length); for (let i = 0; i < inv.length; i++) inv[i] = R.m[i] ? 0 : 1; const dt = E.edt(inv, R.w, R.h), f = new Float32Array(inv.length); for (let i = 0; i < f.length; i++) f[i] = d - dt[i] * R.mpp; let s = shapesFrom(R, f, 0, 1); if (fill !== false) s = s.map(r => [r[0]]); return s; }
  // Messer: Linie a-b trennt die Form
  function knife(rings, line) { const R = raster(rings, 0.1 * Math.max(1, Math.sqrt(areaOf([bbox2ring(bbox(rings))]) / 6000))), cut = new Uint8Array(R.m.length), m = R.m.slice(); for (let k = 1; k < line.length; k++) { const a = line[k - 1], b = line[k], n = Math.ceil(dist(a, b) / (R.mpp * 0.4)); for (let q = 0; q <= n; q++) { const i = R.idx([a[0] + (b[0] - a[0]) * q / n, a[1] + (b[1] - a[1]) * q / n]); if (i < 0) continue; for (const j of [i, i + 1, i + R.w]) if (m[j]) cut[j] = 1; } }
    const lab = new Int32Array(m.length).fill(-1), Q = []; let n = 0; for (let s = 0; s < m.length; s++) { if (!m[s] || cut[s] || lab[s] >= 0) continue; const c = [s]; lab[s] = n; for (let k = 0; k < c.length; k++) for (const j of [c[k] - 1, c[k] + 1, c[k] - R.w, c[k] + R.w]) if (m[j] && !cut[j] && lab[j] < 0) { lab[j] = n; c.push(j); } if (c.length < 12) for (const i of c) { lab[i] = -1; cut[i] = 1; } else { n++; for (const i of c) Q.push(i); } }
    if (n < 2) return null; for (let k = 0; k < Q.length; k++) for (const j of [Q[k] - 1, Q[k] + 1, Q[k] - R.w, Q[k] + R.w]) if (m[j] && lab[j] < 0) { lab[j] = lab[Q[k]]; Q.push(j); }
    const out = []; for (let c = 0; c < n; c++) { const f = new Float32Array(m.length); for (let i = 0; i < f.length; i++) if (lab[i] === c) f[i] = 1; out.push(...shapesFrom(R, f, 0.5, 0.2)); } return out.length > 1 ? out : null; }
  const bbox2ring = b => [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]];
  function union(ringsList, close) { const R = padRaster(ringsList, 1 + (close || 0)), f = new Float32Array(R.m.length); if (close) { // kleine Luecken schliessen: aufweiten, wieder schrumpfen
      const inv = R.m.map(v => v ? 0 : 1), d = E.edt(inv, R.w, R.h), big = new Uint8Array(f.length); for (let i = 0; i < f.length; i++) big[i] = d[i] * R.mpp <= close ? 1 : 0; const e = E.edt(big, R.w, R.h); for (let i = 0; i < f.length; i++) f[i] = R.m[i] || e[i] * R.mpp > close + R.mpp ? 1 : 0; } else for (let i = 0; i < f.length; i++) f[i] = R.m[i]; return shapesFrom(R, f, 0.5, 0.2); }

  // Reihenfolge: innerhalb gleicher Farbe naechster Nachbar
  function sortNear(list, from) { const L = list.slice(), out = []; let p = from || null; while (L.length) { let b = 0, bd = Infinity; L.forEach((o, i) => { const c = boxOf(o), d = p ? Math.hypot(Math.max(c[0] - p[0], 0, p[0] - c[2]), Math.max(c[1] - p[1], 0, p[1] - c[3])) + 0.2 * Math.hypot((c[0] + c[2]) / 2 - p[0], (c[1] + c[3]) / 2 - p[1]) : c[0] + c[1]; if (d < bd) { bd = d; b = i; } }); const o = L.splice(b, 1)[0], c = boxOf(o); out.push(o); p = [(c[0] + c[2]) / 2, (c[1] + c[3]) / 2]; } return out; }
  const boxes = new WeakMap();
  function boxOf(o) { let b = boxes.get(o); if (b) return b; if (o.k === 'photo') { const c = Math.abs(Math.cos(o.rot || 0)), s = Math.abs(Math.sin(o.rot || 0)), w = (o.w * c + o.h * s) / 2, h = (o.w * s + o.h * c) / 2; b = [o.x - w, o.y - h, o.x + w, o.y + h]; } else b = bbox(o.k === 'line' ? [o.pts] : o.k === 'raw' ? o.segs : o.rings); boxes.set(o, b); return b; }
  // Verschieben/Skalieren/Drehen/Spiegeln um Punkt c -> neues Objekt
  function transform(o, { dx = 0, dy = 0, s = 1, r = 0, mir = false, c = [0, 0] }) { const co = Math.cos(r), si = Math.sin(r), f = p => { let x = (p[0] - c[0]) * s, y = (p[1] - c[1]) * s; if (mir) x = -x; return [x * co - y * si + c[0] + dx, x * si + y * co + c[1] + dy]; }, n = Object.assign({}, o), R = l => l.map(f); if (o.start) n.start = f(o.start);
    if (o.k === 'photo') { const p = f([o.x, o.y]); n.x = p[0]; n.y = p[1]; n.w *= s; n.h *= s; n.rot = (mir ? -(o.rot || 0) : o.rot || 0) + r; if (mir) n.mir = !o.mir; return n; }
    if (o.k === 'line') n.pts = R(o.pts); else if (o.k === 'raw') n.segs = o.segs.map(R); else n.rings = o.rings.map(R); if ((r || mir) && o.st) { let a = o.st.ang != null ? o.st.ang : STYLE.ang; if (mir) a = -a; a += r * 180 / Math.PI; n.st = Object.assign({}, o.st, { ang: ((Math.round(a) % 180) + 180) % 180 }); } return n; }

  // ---------- PES/DST lesen ----------
  function readFile(buf) { const d = new Uint8Array(buf), txt = (a, n) => String.fromCharCode(...d.slice(a, a + n)); const out = []; let x = 0, y = 0, seg = null, colors = [], ci = 0; const flush = () => { if (seg && seg.length > 1) out.push({ seg, ci }); seg = null; }, stitch = () => { if (!seg) seg = [[x / 10, y / 10]]; else seg.push([x / 10, y / 10]); };
    if (txt(0, 4) === '#PES' || txt(0, 4) === '#PEC') { const base = txt(0, 4) === '#PEC' ? 8 : d[8] | d[9] << 8 | d[10] << 16 | d[11] << 24, n = d[base + 48] + 1; colors = [...d.slice(base + 49, base + 49 + n)]; let i = base + 532;
      const val = () => { let b = d[i++], jump = false; if (b & 0x80) { jump = (b & 0x30) !== 0; let v = ((b & 0x0f) << 8) | d[i++]; if (v & 0x800) v -= 0x1000; return [v, jump]; } if (b & 0x40) b -= 0x80; return [b, false]; };
      while (i < d.length) { if (d[i] === 0xff) break; if (d[i] === 0xfe && d[i + 1] === 0xb0) { i += 3; flush(); ci++; continue; } const a = val(), b = val(); x += a[0]; y += b[0]; if (a[1] || b[1]) flush(); else if (seg || a[0] || b[0] || true) stitch(); }
    } else if (/^LA:/.test(txt(0, 3))) { let jumps = 0; for (let i = 512; i + 2 < d.length; i += 3) { const a = d[i], b = d[i + 1], c = d[i + 2]; if ((c & 0xf3) === 0xf3) break; const B = (v, k) => (v >> k) & 1; x += B(a, 0) - B(a, 1) + 9 * (B(a, 2) - B(a, 3)) + 3 * (B(b, 0) - B(b, 1)) + 27 * (B(b, 2) - B(b, 3)) + 81 * (B(c, 2) - B(c, 3)); y -= B(a, 7) - B(a, 6) + 9 * (B(a, 5) - B(a, 4)) + 3 * (B(b, 7) - B(b, 6)) + 27 * (B(b, 5) - B(b, 4)) + 81 * (B(c, 5) - B(c, 4)); if ((c & 0xc3) === 0xc3) { flush(); ci++; } else if (c & 0x80) { if (++jumps >= 2) flush(); } else { jumps = 0; stitch(); } }
      const def = [20, 5, 2, 56, 13, 29, 43, 53, 12, 30]; for (let k = 0; k <= ci; k++) colors.push(def[k % 10]);
    } else throw new Error('Nur PES und DST können geöffnet werden.');
    flush(); if (!out.length) throw new Error('In der Datei sind keine Stiche.');
    const b = bbox(out.map(o => o.seg)), cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2, valid = t => E.PEC_RGB[t] ? t : 20;
    return out.map(o => ({ k: 'raw', thread: valid(colors[o.ci]), segs: [untie(o.seg).map(p => [p[0] - cx, p[1] - cy])] })).filter(o => o.segs[0].length > 1); }
  // alte Vernaehstiche am Anfang/Ende weg (werden neu gesetzt)
  function untie(s) { let a = 0, b = s.length - 1; while (a < 5 && b - a > 6 && dist(s[a], s[a + 1]) < 0.6) a++; while (s.length - 1 - b < 5 && b - a > 6 && dist(s[b], s[b - 1]) < 0.6) b--; return s.slice(a, b + 1); }

  const api = { prepare, segsOf, isoRings, groupRings, E, STYLE, segment, stitchObj, autoType, build, offset, knife, union, sortNear, transform, readFile, boxOf, bbox, inside, areaOf, ringArea, simplify, resample, dist, lum, analyse };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.StickCore = api;
})(typeof self !== 'undefined' ? self : this);
