// Elevation renderer: draws cabinet front / section / wall views from project.json → elevations.
// Units are cm; elevation y is measured up from the finished floor. Pure string output, no DOM needed.
// render(elev, viewId, state, T) — T translates the few literal labels drawn here (data labels arrive localized).
(() => {
'use strict';
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt = n => { const r = Math.round(n * 10) / 10; return Number.isInteger(r) ? String(r) : r.toFixed(1); };
const C = {
  line:'#2f443c', thin:'#7f8c84', faint:'#b9c2bb', front:'#fbfaf5', interior:'#eef1ea', board:'#d3c4aa',
  plinth:'#d7dbd2', dim:'#a96f47', item:'#ffffff', itemLine:'#55695f', box:'#eadcc4', garment:'#cfdcd2',
  stone:'#c9c5bb', glass:'#e3edf0', level:'#8fa197', steel:'#e4e6e2', dark:'#4b5751',
  paper:'#e6e4de', warm:'#f3c46b', screen:'#3d4743', socket:'#f7f7f4', cavity:'#e2ddd2'
};
let T = s => s;
// Current door state while rendering; extras with `when: 'open'|'closed'` only draw in that state (interiors, sockets).
let ST = 'closed';
// LW: stroke scale for dimension / airflow lines (view.lineScale, front views only — e.g. a small end elevation drawn with a small font).
let LW = 1;
// Elevation-level front style (elev.frontStyle), e.g. handleless slab fronts for the whole kitchen; null = classic fronts.
let FS = null;
// gap = reveal between fronts (0.3 = 3 mm); lip = wall-door overhang below the carcass (finger pull from below);
// groove = top-edge finger groove depth on base fronts; lipAbove = fronts whose bottom is at/above this height use the lip.
const FRONT_STYLES = {slab: {gap:.3, lip:2, groove:2, lipAbove:140}};
// FL = draw labels on front faces (view.frontLabels === false hides them in the closed state).
let FL = true;
// Fit a label into a w × h box: horizontal unless the box is taller than wide and the text does not fit across; font shrinks to fit.
function fitLabel(g, cx, cy, w, h, s, base, a = {}) {
  const L = Math.max(em(s), .5), across = L * base <= w - 1.5, vert = !across && h > w;
  const fs = Math.max(base * .5, Math.min(base, ((vert ? h : w) - 1.5) / L));
  if (vert) g.vtext(cx + fs * .32, cy, s, {...a, 'font-size':fs});
  else g.text(cx, cy - fs * .35, s, {'text-anchor':'middle', ...a, 'font-size':fs});
}
// Rough text width in em: CJK ≈ 1em, other ≈ 0.56em.
const em = s => [...String(s)].reduce((w, ch) => w + (/[\u3000-\u30ff\u4e00-\u9fff\uff00-\uffef]/.test(ch) ? 1 : .56), 0);
const levelMargin = (view, f) => view.levels?.length ? Math.max(f * 6.2, Math.max(...view.levels.map(lv => em(`▽ ${fmt(lv.y)} ${lv.label || ''}`))) * f * .72 + f * .9) : f * 2;

// Resolve bands (bottom → top) to absolute ranges inside a unit.
function bands(u) { let y = 0; return u.bands.map(b => { const r = {...b, y0:y, y1:y + b.h}; y += b.h; return r; }); }
function checkUnit(u) { const total = u.bands.reduce((s, b) => s + b.h, 0); return Math.abs(total - u.h) < 0.05; }

function canvas(H, font) {
  const out = [];
  const Y = y => H - y; // floor-up cm → svg y
  const f = font;
  return {
    out, f, Y,
    rect(x, y, w, h, a = {}) { out.push(`<rect x="${x}" y="${Y(y + h)}" width="${w}" height="${h}" ${attrs(a)}/>`); },
    line(x1, y1, x2, y2, a = {}) { out.push(`<line x1="${x1}" y1="${Y(y1)}" x2="${x2}" y2="${Y(y2)}" ${attrs(a)}/>`); },
    path(d, a = {}) { out.push(`<path d="${d}" ${attrs(a)}/>`); },
    text(x, y, s, a = {}) { out.push(`<text x="${x}" y="${Y(y)}" ${attrs({'font-size':f, ...a})}>${esc(s)}</text>`); },
    vtext(x, y, s, a = {}) { out.push(`<text x="${x}" y="${Y(y)}" transform="rotate(-90 ${x} ${Y(y)})" text-anchor="middle" ${attrs({'font-size':f, ...a})}>${esc(s)}</text>`); },
  };
}
function attrs(a) { return Object.entries(a).filter(([, v]) => v != null).map(([k, v]) => `${k}="${esc(v)}"`).join(' '); }

function frontLeaves(u, fr) {
  // fr.leaves: explicit unit-relative leaves [{x, w}] (e.g. inner fronts between spacer strips and a centre divider).
  if (fr.leaves) return fr.leaves.map(l => ({x:l.x, w:l.w, hinge:l.hinge ?? 'L'}));
  const n = fr.count || 1, gap = 0.4, w = (u.w - gap * (n + 1)) / n;
  return Array.from({length:n}, (_, i) => ({x: gap + i * (w + gap), w, hinge: fr.hinges?.[i] ?? (n === 2 ? (i === 0 ? 'L' : 'R') : 'L')}));
}

// Built-in / freestanding appliance face (oven, dishwasher).
function appliance(g, it, x, y, w, h, labels) {
  g.rect(x, y, w, h, {fill:C.steel, stroke:C.line, 'stroke-width':.35, rx:.6});
  if (it.type === 'oven') {
    const panel = Math.min(10, h * .17);
    g.rect(x, y + h - panel, w, panel, {fill:C.dark, stroke:'none', rx:.6});
    for (const k of [.18, .82]) g.rect(x + w * k - 1.4, y + h - panel / 2 - 1.4, 2.8, 2.8, {fill:'#9aa39d', stroke:'none', rx:1.4});
    g.rect(x + w * .12, y + h - panel - 4.2, w * .76, 1.1, {fill:'#8a948e', stroke:'none', rx:.55});
    g.rect(x + w * .1, y + 5, w * .8, h - panel - 13, {fill:'#c9d1cf', stroke:'#8a948e', 'stroke-width':.3, rx:1.2});
  } else if (it.type === 'dishwasher' && FS) {
    // Slab kitchens: factory panel in white, hidden top controls — no bar handle, no front control strip; thin top recess only.
    g.rect(x, y, w, h, {fill:'#f6f5f0', stroke:C.line, 'stroke-width':.3, rx:.6});
    g.line(x + .8, y + h - 1.6, x + w - .8, y + h - 1.6, {stroke:'#b9bdb6', 'stroke-width':.3});
  } else if (it.type === 'dishwasher') {
    g.rect(x, y + h - 6.5, w, 6.5, {fill:'#d4d8d3', stroke:'none'});
    g.rect(x + w * .3, y + h - 9.5, w * .4, 1, {fill:'#8a948e', stroke:'none', rx:.5});
    g.rect(x + w - 9, y + h - 4.3, 6, 1.6, {fill:'#7a8580', stroke:'none', rx:.4});
  }
  if (labels !== false && it.name) {
    const cy = it.type === 'oven' ? y + h * .42 : y + h * .5;
    g.text(x + w / 2, cy, it.name, {'text-anchor':'middle', fill:C.line, 'font-size':g.f * .82});
    if (it.sizeLabel) g.text(x + w / 2, cy - g.f * 1.15, it.sizeLabel, {'text-anchor':'middle', fill:C.thin, 'font-size':g.f * .66});
    if (it.sub) fitLabel(g, x + w / 2, cy - g.f * 2.1, w, g.f, it.sub, g.f * .6, {fill:C.thin});
  }
}

// Draw a unit (front elevation) at (ox, oy).
function drawUnit(g, u, ox, oy, state, detail, labels) {
  // board = shelf/carcass board thickness; side = side-panel thickness (defaults to board).
  const t = u.board ?? 1.8, sd = u.side ?? t, B = bands(u), sw = detail ? .35 : .3;
  // sideL / sideR override one side panel (e.g. two sub-columns sharing one divider); default = side.
  const sl = u.sideL ?? sd, sr = u.sideR ?? sd;
  if (!u.noCarcass) g.rect(ox, oy, u.w, u.h, {fill:C.interior, stroke:'none'});
  // Closed state: contents of a band fully behind a closed front are hidden anyway — skip them so their labels never
  // collide (in bbox or on screen) with the front's own label.
  // Drawer / pull-out fronts stay drawn in the open state too (the section view shows them pulled out).
  const hidden = b => (u.fronts || []).some(fr => (state !== 'open' || fr.kind === 'drawer' || fr.kind === 'pullout' || fr.kind === 'fixed') && fr.from <= b.y0 + .01 && fr.to >= b.y1 - .01);
  for (const b of B) {
    const y0 = oy + b.y0, ix = ox + sl, iw = u.w - sl - sr;
    // plinth.inset: plinth sits between end gables that run to the floor; fill: e.g. a shadowed recessed face.
    if (b.kind === 'plinth') { const ins = b.inset ?? 0; g.rect(ox + ins, y0, u.w - 2 * ins, b.h, {fill:b.fill || C.plinth, stroke:C.thin, 'stroke-width':.2}); continue; }
    if (b.kind === 'filler') { g.rect(ox, y0, u.w, b.h, {fill:'url(#elev-hatch)', stroke:C.thin, 'stroke-width':.2}); continue; }
    if (b.kind === 'board') { g.rect(ox, y0, u.w, b.h, FS && state !== 'open' ? {fill:C.front, stroke:'#8d9891', 'stroke-width':.15} : {fill:C.board, stroke:'none'}); if (b.led) ledStrip(g, b, ix, iw, y0, state, detail); continue; }
    if (b.kind === 'panel') { g.rect(ox, y0, u.w, b.h, {fill:C.front, stroke:C.line, 'stroke-width':sw}); if (FS) g.rect(ox, y0, u.w, b.h, {fill:'url(#elev-grain)', stroke:'none'}); continue; }
    if (b.kind === 'worktop') { g.rect(ox, y0, u.w, b.h, {fill:C.stone, stroke:C.line, 'stroke-width':.25}); continue; }
    if (b.kind === 'builtin') {
      const it = b.item, w = Math.min(it.w, u.w), h = Math.min(it.h, b.h), x = ox + (u.w - w) / 2;
      if (!u.noCarcass) { g.rect(ox, y0, u.w, b.h, {fill:C.front, stroke:C.line, 'stroke-width':sw}); if (FS) g.rect(ox, y0, u.w, b.h, {fill:'url(#elev-grain)', stroke:'none'}); }
      else g.rect(ox, y0, u.w, b.h, {fill:'#f4f5f1', stroke:C.faint, 'stroke-width':.25, 'stroke-dasharray':'1.4 1'});
      appliance(g, it, x, y0 + (it.lift ?? 0), w, h, labels);
      continue;
    }
    if (b.kind === 'tier') {
      g.rect(ix + .4, y0, iw - .8, 1.6, {fill:C.board, stroke:C.thin, 'stroke-width':.2});
      if (detail && !b.noSocket && !b.socket) g.rect(ix + 1.5, oy + b.y1 - 4.5, 3.6, 2.4, {fill:'#fff', stroke:C.thin, 'stroke-width':.2, rx:.4});
      if (!hidden(b)) placeItems(g, b.items || [], ix, iw, y0 + 1.6, detail, b.h - 1.6, b.align, b.gap);
      // b.socket {x (from the unit's left), h (centre AFF), label}: back-wall socket of an open tier, drawn over the appliance.
      if (b.socket) { socketMark(g, {x:ox + b.socket.x, y:oy + b.socket.h, gang:1}); if (b.socket.label) { const r = b.socket.x > u.w / 2; g.text(ox + b.socket.x + (r ? -5 : 5), oy + b.socket.h - g.f * .25, b.socket.label, {fill:C.dim, 'font-size':g.f * .55, ...(r ? {'text-anchor':'end'} : {})}); } }
      continue;
    }
    if (b.kind === 'boxes' || b.kind === 'cabinet') {
      for (const s of b.shelves || []) g.rect(ix, y0 + s, iw, b.glass ? .8 : t, b.glass ? {fill:C.glass, stroke:'#9fb4ba', 'stroke-width':.2} : {fill:C.board, stroke:'none'});
      if (!hidden(b)) placeItems(g, b.items || [], ix, iw, y0, detail, b.h, b.align, b.gap);
      continue;
    }
    if (b.kind === 'toprack') { if (state === 'open') topRackFront(g, b, ox, oy + b.y1, detail, labels); continue; }
    if (b.kind === 'hang') {
      const rail = oy + b.rail, n = b.garments?.count ?? 8, lens = b.garments?.lens;
      for (let i = 0; i < n; i++) {
        const gl = lens?.length ? lens[i % lens.length] : (b.garments?.len ?? 90);
        const cx = ix + 4 + (i + .5) * ((iw - 8) / n), wv = Math.min(4.2, (iw - 8) / n * .55);
        g.path(`M${cx} ${g.Y(rail)}v3.2`, {stroke:C.thin, 'stroke-width':.25, fill:'none'});
        g.rect(cx - wv / 2, rail - 3.2 - gl, wv, gl, {fill:C.garment, stroke:'#9db0a3', 'stroke-width':.2, rx:1.2});
      }
      g.rect(ix, rail - .6, iw, 1.2, {fill:'#8f9a93', stroke:'none', rx:.6});
      if (detail) g.text(ix + iw / 2, y0 + 1.6, b.garments?.label || '', {'text-anchor':'middle', fill:C.thin, 'font-size':g.f * .78});
    }
  }
  // Slab style: panel-only units (end / filler panels) are one finished panel, no carcass sides; built-in openings and
  // fronts-less units show their side boards edge-banded in the door finish. Classic style: tan board edges.
  const panelOnly = u.bands.every(b => b.kind === 'plinth' || b.kind === 'panel');
  // (Open state keeps tan boards on units with fronts, matching the interior/construction rendering.)
  const finSides = FS && (state !== 'open' || !u.fronts?.length || u.bands.some(b => b.kind === 'builtin'));
  if (!u.noCarcass && !(FS && panelOnly)) {
    const side = finSides ? {fill:C.front, stroke:'#8d9891', 'stroke-width':.2} : {fill:C.board, stroke:'none'};
    for (const [sx, swd] of [[ox, sl], [ox + u.w - sr, sr]]) {
      g.rect(sx, oy, swd, u.h, side);
      if (finSides) g.rect(sx, oy, swd, u.h, {fill:'url(#elev-grain)', stroke:'none'});
    }
  }
  // Slab style, closed: light carcass outline drawn beneath the fronts, so the fine reveals (not unit boxes) read as the face
  // and overhanging lip doors cover the carcass bottom edge.
  const slabShut = FS && state !== 'open';
  if (!u.noCarcass && slabShut) g.rect(ox, oy, u.w, u.h, {fill:'none', stroke:'#8d9891', 'stroke-width':.25});
  // u.posts: vertical boards seen when the doors are open — {x, w, from, to, kind: 'divider' | 'spacer'} (unit-relative).
  if (state === 'open') for (const p of u.posts || []) g.rect(ox + p.x, oy + p.from, p.w, p.to - p.from, p.kind === 'spacer' ? {fill:'#e9dfcc', stroke:C.thin, 'stroke-width':.2} : {fill:C.board, stroke:C.thin, 'stroke-width':.2});
  const late = [];
  for (const fr of u.fronts || []) {
    // fr.inner: front behind a full-height door (inner drawer / pull-out) — only drawn when the doors are open.
    if (fr.inner && state !== 'open') continue;
    if (FS && fr.kind !== 'mirror' && !fr.mirror && !fr.swing) { slabFront(g, u, fr, ox, oy, state, labels, detail, late); continue; }
    const y0 = oy + fr.from, h = fr.to - fr.from;
    // kind 'mirror' = fixed mirror panel (never opens); door + mirror:true = mirrored door leaf.
    const dashed = state === 'open' && fr.kind !== 'drawer' && fr.kind !== 'mirror';
    // fr.openLeaves: leaves (by index) drawn pulled out in the open state, revealing fr.inside (unit-relative extras).
    const opened = i => state === 'open' && fr.openLeaves?.includes(i);
    if (state === 'open' && fr.inside) extras(g, fr.inside.map(e => shift(e, ox, oy)), state);
    frontLeaves(u, fr).forEach((lf, li) => {
      const i = li, x = ox + lf.x;
      if (fr.kind === 'mirror') {
        mirrorFace(g, x, y0 + .2, lf.w, h - .4, sw);
      } else if (opened(i)) {
        g.rect(x, y0 + .2, lf.w, h - .4, {fill:'none', stroke:C.dim, 'stroke-width':.3, 'stroke-dasharray':'1.6 1.1'});
      } else if (dashed) {
        g.rect(x, y0 + .2, lf.w, h - .4, {fill:'none', stroke:C.faint, 'stroke-width':.25, 'stroke-dasharray':'1.4 1'});
        // swing object (wardrobe): foreshortened open leaf; swing true (mirror cabinet): leaf seen edge-on outside its hinge.
        if (fr.swing && typeof fr.swing === 'object') swingLeaf(g, fr, lf, li, x, y0, h, labels);
        else if (fr.swing) g.rect(lf.hinge === 'L' ? x - 2.3 : x + lf.w, y0 + .2, 2.3, h - .4, {fill:fr.mirror ? C.glass : C.front, stroke:C.line, 'stroke-width':sw});
      } else if (fr.mirror) {
        mirrorFace(g, x, y0 + .2, lf.w, h - .4, sw);
        const hx = lf.hinge === 'L' ? x : x + lf.w, fx = lf.hinge === 'L' ? x + lf.w : x, my = y0 + h / 2;
        g.path(`M${fx} ${g.Y(y0 + h - .2)}L${hx} ${g.Y(my)}L${fx} ${g.Y(y0 + .2)}`, {fill:'none', stroke:C.thin, 'stroke-width':.25, 'stroke-dasharray':'1.4 1'});
        g.rect(lf.hinge === 'L' ? fx - 7 : fx + 1, y0 + .2, 6, .7, {fill:C.dark, stroke:'none'});
      } else if ((fr.kind === 'drawer' || fr.kind === 'pullout') && fr.grip === 'groove') {
        // Handleless top-edge finger groove (J-pull) on a classic-style front: panel stops `groove` short, shadow band above.
        const gv = fr.groove ?? 2;
        g.rect(x, y0 + h - gv, lf.w, gv - .2, {fill:'#b9b2a3', stroke:'none'});
        g.rect(x, y0 + .2, lf.w, h - gv - .2, {fill:C.front, stroke:C.line, 'stroke-width':sw});
        g.rect(x + .1, y0 + h - gv - .8, lf.w - .2, .6, {fill:'#e6e2d8', stroke:'none'});
        if (fr.labels?.[i] && labels) fitLabel(g, x + lf.w / 2, y0 + (h - gv) / 2, lf.w, h - gv, fr.labels[i], g.f * (detail ? .7 : .66), {fill:C.thin});
      } else if (fr.kind === 'drawer' || fr.kind === 'pullout') {
        g.rect(x, y0 + .2, lf.w, h - .4, {fill:C.front, stroke:C.line, 'stroke-width':sw});
        if (fr.notch) { if (!fr.notchLeaves || fr.notchLeaves.includes(i)) notch(g, x + lf.w / 2, y0 + h - .2, fr.notch.w, fr.notch.h); }
        else g.rect(x + lf.w * .3, y0 + h - 2.6, lf.w * .4, .7, {fill:C.thin, stroke:'none', rx:.35});
      } else {
        g.rect(x, y0 + .2, lf.w, h - .4, {fill:C.front, stroke:C.line, 'stroke-width':sw});
        // fr.notch on a lift-up flap: same arc finger-pull as the drawers beside it (keeps the row's grip rhythm).
        if (fr.kind === 'lift' && fr.notch) notch(g, x + lf.w / 2, y0 + h - .2, fr.notch.w, fr.notch.h);
        // fr.handle === false: handleless (finger pull) door — no bar handle and no swing diagonals on the closed face.
        else if (fr.handle !== false) {
          const hx = lf.hinge === 'L' ? x : x + lf.w, fx = lf.hinge === 'L' ? x + lf.w : x, my = y0 + h / 2;
          g.path(`M${fx} ${g.Y(y0 + h - .2)}L${hx} ${g.Y(my)}L${fx} ${g.Y(y0 + .2)}`, {fill:'none', stroke:C.faint, 'stroke-width':.25, 'stroke-dasharray':'1.4 1'});
          const hy = Math.min(Math.max(y0 + 4, 100), y0 + h - 14), handleX = lf.hinge === 'L' ? x + lf.w - 1.6 : x + 1;
          g.rect(handleX, hy, .6, Math.min(12, h * .4), {fill:C.thin, stroke:'none', rx:.3});
        }
        // Concealed hinge cups (behind the closed leaf), drawn faint on the hinge edge.
        for (const hm of fr.hingeMarks?.[li] || []) g.rect(lf.hinge === 'L' ? x + .6 : x + lf.w - 4.1, hm - 1.75, 3.5, 3.5, {fill:'none', stroke:C.faint, 'stroke-width':.25, rx:1.75});
      }
    });
    if (fr.label && !dashed && labels) {
      if (fr.vertical && h > u.w) g.vtext(ox + u.w / 2 + g.f * .3, y0 + h / 2, fr.label, {fill:C.thin, 'font-size':g.f * .74});
      else fitLabel(g, ox + u.w / 2, y0 + h / 2 + g.f * .05, u.w, h, fr.label, g.f * (detail ? .78 : .74), {fill:C.thin, 'paint-order':'stroke', stroke:C.front, 'stroke-width':g.f * .25, 'stroke-linejoin':'round'});
    }
  }
  if (!u.noCarcass && !slabShut) g.rect(ox, oy, u.w, u.h, {fill:'none', stroke:C.line, 'stroke-width':detail ? .5 : .4});
  late.forEach(fn => fn());
}

// Top-mounted side-pull trouser racks (band kind 'toprack'), front view: per row (b.rows[{x, label}], unit-relative) the rail's
// end cap hangs from the board above (top = board underside), a hook cantilevers to the right at b.rail.hookAt below it,
// and the front-most folded garment hangs from the hook. b.rail = {w, h, hook, hookAt}; b.garments.lens per row.
function topRackFront(g, b, ox, top, detail, labels) {
  const R = b.rail || {}, rw = R.w ?? 3.4, rh = R.h ?? 13, hk = R.hook ?? 22, hy = top - (R.hookAt ?? 12), lens = b.garments?.lens || [52];
  b.rows.forEach((row, i) => {
    const x = ox + row.x, L = lens[i % lens.length], gx = x + rw + .6, gw = hk - 1.2;
    g.rect(gx, hy - L, gw, L, {fill:C.garment, stroke:'#9db0a3', 'stroke-width':.25, rx:1.4});
    g.rect(gx, hy - 3.2, gw, 3.2, {fill:'#bccdc1', stroke:'none', rx:1});
    g.rect(x + rw, hy - .5, hk, 1, {fill:'#5b625e', stroke:'none', rx:.5});
    g.rect(x, top - rh, rw, rh, {fill:'#5b625e', stroke:C.line, 'stroke-width':.2, rx:.4});
    g.rect(x + rw, top - 2.2, hk, 2.2, {fill:'#d9dcd7', stroke:C.thin, 'stroke-width':.2});
    if (labels && row.label) fitLabel(g, gx + gw / 2, hy - L / 2, gw, L - 4, row.label, g.f * (detail ? .7 : .66), {fill:C.thin});
  });
}

// Handleless slab front (elev.frontStyle = {gap, lip, groove, lipAbove}): equal fine reveals, matte grain laminate, no bar handles.
// Grip per front (fr.grip overrides): 'lip' when the front's bottom sits at/above lipAbove (wall units) — the door runs `lip`
// below the carcass and is pulled from underneath; otherwise 'groove' — top-edge finger groove (panel stops `groove` short of
// the zone top, back edge chamfered), drawn as a shadow band; 'push' = no grip (TIP-ON push-to-open, e.g. a door stacked
// above a lift-up flap). Closed lip doors carry no face label or swing marks.
// fr.kind 'lift' = lift-up flap hinged at its top edge (stay lift): faint chevron when closed; when open it is drawn raised
// above its zone (foreshortened underside). fr.kind 'fixed' = fixed false front (never opens, e.g. hiding a hood body).
function slabGrip(fr, oy) { return fr.grip || (oy + fr.from >= (FS.lipAbove ?? 140) ? 'lip' : 'groove'); }
function slabFront(g, u, fr, ox, oy, state, labels, detail, late = []) {
  const n = fr.count || 1, gp = FS.gap ?? .3, w = (u.w - gp * n) / n, grip = slabGrip(fr, oy);
  const lip = grip === 'lip' ? (fr.lip ?? FS.lip ?? 2) : 0, groove = grip === 'groove' ? (fr.groove ?? FS.groove ?? 2) : 0;
  const bot = oy + fr.from - lip + (lip ? 0 : gp / 2), top = oy + fr.to - gp / 2, ptop = top - groove + (groove ? gp / 2 : 0);
  const door = fr.kind !== 'drawer' && fr.kind !== 'pullout' && fr.kind !== 'fixed', dashed = state === 'open' && door;
  if (state === 'open' && fr.inside) extras(g, fr.inside.map(e => shift(e, ox, oy)), state);
  // Closed / drawer fronts: back the whole zone with the reveal shadow, so reveals read as even dark hairlines and nothing behind shows.
  if (!dashed) g.rect(ox, bot - (lip ? 0 : gp / 2), u.w, top + gp / 2 - bot + (lip ? 0 : gp / 2), {fill:'#9aa29c', stroke:'none'});
  for (let i = 0; i < n; i++) {
    const x = ox + gp / 2 + i * (w + gp);
    if (dashed) {
      g.rect(x, bot, w, top - bot, {fill:'none', stroke:C.faint, 'stroke-width':.25, 'stroke-dasharray':'1.4 1'});
      if (fr.kind === 'lift') late.push(() => liftRaised(g, x, w, top, (top - bot) * (fr.raise ?? .3), labels !== false));
      continue;
    }
    if (groove) g.rect(x - gp / 2, ptop, w + gp, top + gp / 2 - ptop, {fill:'#b9b2a3', stroke:'none'});
    g.rect(x, bot, w, ptop - bot, {fill:C.front, stroke:'#8d9891', 'stroke-width':.22});
    g.rect(x, bot, w, ptop - bot, {fill:'url(#elev-grain)', stroke:'none'});
    // Grip edge: chamfered top edge (groove) or the free bottom edge of an overhanging door (lip).
    if (groove) g.rect(x + .1, ptop - .7, w - .2, .6, {fill:'#e6e2d8', stroke:'none'});
    if (lip) { g.rect(x + .1, bot + .1, w - .2, .7, {fill:'#dedad0', stroke:'none'}); g.line(x, bot, x + w, bot, {stroke:C.dark, 'stroke-width':.3}); }
    if (fr.kind === 'lift') { const cx = x + w / 2, cy = (bot + ptop) / 2, k = Math.min(2.4, w * .06); g.path(`M${cx - k} ${g.Y(cy - k * .35)}L${cx} ${g.Y(cy + k * .4)}L${cx + k} ${g.Y(cy - k * .35)}`, {fill:'none', stroke:'#cdd3ce', 'stroke-width':.25, 'stroke-linecap':'round'}); }
    if (fr.kind === 'fixed' && state === 'open') fitLabel(g, x + w / 2, (bot + ptop) / 2, w, ptop - bot, T('固定'), g.f * .5, {fill:C.thin});
  }
  if (fr.label && !dashed && labels && (!lip || fr.kind === 'lift') && (FL || state === 'open')) fitLabel(g, ox + u.w / 2, (bot + ptop) / 2, u.w, ptop - bot, fr.label, g.f * (detail ? .78 : .74), {fill:C.thin});
}

// Open lift-up flap seen from the front: its underside, foreshortened, rising from the hinge line (y = hinge) by hh.
function liftRaised(g, x, w, hinge, hh, label) {
  g.rect(x, hinge, w, hh, {fill:'#f1efe8', stroke:C.line, 'stroke-width':.3});
  g.line(x, hinge + hh, x + w, hinge + hh, {stroke:C.dark, 'stroke-width':.35});
  if (label && hh > g.f * .9) fitLabel(g, x + w / 2, hinge + hh / 2, w, hh, T('上掀'), g.f * .55, {fill:C.thin});
}

// Opened door leaf seen at ~120°: a foreshortened quad outside the carcass showing its inner face.
// fr.swing = {k: projection ratio, mirror: {leaf, from, to, inHinge, inFree, label}}; fr.hingeMarks[i] = hinge heights.
function swingLeaf(g, fr, lf, li, x, y0, h, labels) {
  const k = fr.swing.k ?? .38, p = lf.w * k, s = h * .035, dir = lf.hinge === 'L' ? -1 : 1;
  const xh = lf.hinge === 'L' ? x : x + lf.w;
  const P = (u, v) => [xh + dir * p * u, y0 + s * u + v * (h - 2 * s * u)];
  const quad = (u0, u1, v0, v1) => { const pts = [P(u0, v0), P(u1, v0), P(u1, v1), P(u0, v1)]; return 'M' + pts.map(([px, py]) => `${+px.toFixed(2)} ${+g.Y(py).toFixed(2)}`).join('L') + 'Z'; };
  g.path(quad(0, 1, 0, 1), {fill:C.front, stroke:C.line, 'stroke-width':.35});
  for (const hm of fr.hingeMarks?.[li] || []) { const [cx, cy] = P(2.2 / lf.w, (hm - y0) / h); g.out.push(`<ellipse cx="${+cx.toFixed(2)}" cy="${+g.Y(cy).toFixed(2)}" rx="${+(1.75 * k).toFixed(2)}" ry="1.75" fill="#fff" stroke="${C.thin}" stroke-width=".25"/>`); }
  const m = fr.swing.mirror;
  if (m && m.leaf === li) {
    const u0 = (m.inHinge ?? 7) / lf.w, u1 = 1 - (m.inFree ?? 4) / lf.w, v0 = (m.from - y0) / h, v1 = (m.to - y0) / h;
    g.path(quad(u0, u1, v0, v1), {fill:'#d6e6ec', stroke:'#7d9aa5', 'stroke-width':.35});
    for (const [a, b] of [[.2, .38], [.3, .44]]) { const [ax, ay] = P(u0 + (u1 - u0) * .25, v0 + (v1 - v0) * a), [bx, by] = P(u0 + (u1 - u0) * .75, v0 + (v1 - v0) * b); g.path(`M${+ax.toFixed(2)} ${+g.Y(ay).toFixed(2)}L${+bx.toFixed(2)} ${+g.Y(by).toFixed(2)}`, {stroke:'#ffffff', 'stroke-width':.6, fill:'none'}); }
    if (labels) { const [lx, ly] = P((u0 + u1) / 2, (v0 + v1) / 2); g.vtext(lx + g.f * .26, ly, m.label || T('鏡面'), {fill:'#4f6d78', 'font-size':g.f * .72}); }
  }
}

// LED strip under a board (shelf underside); glows when the doors are open (door-contact switch).
function ledStrip(g, b, ix, iw, y0, state, detail) {
  const L = b.led, x0 = ix + 1.5, x1 = ix + iw - 1.5;
  if (state === 'open') g.path(`M${x0} ${g.Y(y0 - .8)}L${x1} ${g.Y(y0 - .8)}L${x1 + 2} ${g.Y(y0 - (L.glow ?? 26))}L${x0 - 2} ${g.Y(y0 - (L.glow ?? 26))}Z`, {fill:'#fbe7a1', opacity:.38, stroke:'none'});
  g.rect(x0, y0 - .8, x1 - x0, .8, {fill:state === 'open' ? '#e8b923' : '#c9b98a', stroke:'none', rx:.3});
  if (detail && state === 'open') g.text(ix + iw / 2, y0 - g.f * .95, L.label || T('感應燈'), {'text-anchor':'middle', fill:'#9a7413', 'font-size':g.f * .7});
}

function mirrorFace(g, x, y, w, h, sw) {
  g.rect(x, y, w, h, {fill:C.glass, stroke:C.line, 'stroke-width':sw});
  const k = Math.min(w, h) * .35;
  for (const d of [0, k * .45]) g.path(`M${x + w - k - d} ${g.Y(y + h - 1.5)}L${x + w - 1.5} ${g.Y(y + h - k - d)}`, {stroke:'#ffffff', 'stroke-width':.9, 'stroke-opacity':.9, fill:'none'});
}

// Hair dryer hung head-up (barrel axis left–right). e.x = centre, e.y = head top; cord runs to e.cord [x, y].
function dryer(g, e) {
  const hh = e.head ?? 7.7, hw = (e.headW ?? 9.8) / 2, total = e.h ?? 28.8, hb = e.y - total, cx = e.x;
  if (e.cord) {
    const [sx, sy] = e.cord;
    const low = Math.min(hb, sy) - (e.sag ?? 12);
    g.path(`M${cx} ${g.Y(hb)}C${cx} ${g.Y(low)} ${sx} ${g.Y(low)} ${sx} ${g.Y(sy)}`, {fill:'none', stroke:C.dark, 'stroke-width':.45});
  }
  if (e.profile) g.out.push(`<circle cx="${cx}" cy="${g.Y(e.y - hh / 2)}" r="${hh / 2}" fill="${C.steel}" stroke="${C.line}" stroke-width=".35"/>`);
  else g.rect(cx - hw, e.y - hh, hw * 2, hh, {fill:C.steel, stroke:C.line, 'stroke-width':.35, rx:hh / 2.4});
  g.rect(cx - 1.8, hb, 3.6, total - hh, {fill:C.steel, stroke:C.line, 'stroke-width':.35, rx:1.2});
  g.rect(cx - (e.profile ? 3.6 : hw + 1), e.y - hh - 1, e.profile ? 7.2 : hw * 2 + 2, 1, {fill:C.dark, stroke:'none', rx:.4});
}

// Wall socket face at centre (x, y): kind 'shaver' = 2-pin shaver supply unit; otherwise 13A switched, `gang` 1 or 2.
function socketMark(g, e) {
  const gang = e.gang ?? 1, h = 8.6, w = e.kind === 'shaver' ? 8.6 : gang === 2 ? 14.6 : 8.6, x = e.x - w / 2, y = e.y - h / 2;
  g.rect(x, y, w, h, {fill:'#fff', stroke:C.dim, 'stroke-width':.4, rx:.7});
  if (e.kind === 'shaver') {
    for (const dx of [-1.4, 1.4]) g.out.push(`<circle cx="${e.x + dx}" cy="${g.Y(e.y)}" r=".55" fill="${C.dark}"/>`);
    return;
  }
  for (let i = 0; i < gang; i++) {
    const cx = gang === 2 ? x + w * (i ? .72 : .28) : e.x;
    g.rect(cx - .45, e.y - 2.4, .9, 1.8, {fill:C.dark, stroke:'none'});
    for (const dx of [-1.9, 1.1]) g.rect(cx + dx, e.y + .4, .8, 1.6, {fill:C.dark, stroke:'none'});
    g.rect(cx - .7, y + h - 2.6, 1.4, 1.8, {fill:'#c96f4a', stroke:'none', rx:.3});
  }
}

// Arc finger-pull / cable notch cut into the top edge of a front (cx centre, top = edge height, w wide, h deep).
function notch(g, cx, top, w, h) {
  g.path(`M${cx - w / 2} ${g.Y(top)}A${w / 2} ${h} 0 0 0 ${cx + w / 2} ${g.Y(top)}Z`, {fill:C.cavity, stroke:C.line, 'stroke-width':.3});
}
// Offset an extra's coordinates (x, x0/x1, y, y0/y1, pts, lx/ly) by (dx, dy).
function shift(e, dx, dy) {
  const o = {...e};
  for (const k of ['x', 'x0', 'x1', 'lx']) if (o[k] != null) o[k] += dx;
  for (const k of ['y', 'y0', 'y1', 'ly']) if (o[k] != null) o[k] += dy;
  if (o.pts) o.pts = o.pts.map(([x, y]) => [x + dx, y + dy]);
  return o;
}
// Type G (BS 1363) socket plate seen from the front: n gangs plus an optional USB pair.
function socketPlate(g, x, y, w, h, n, usb) {
  g.rect(x, y, w, h, {fill:C.socket, stroke:C.line, 'stroke-width':.25, rx:.4});
  const slots = n + (usb ? 1 : 0), cw = w / slots, cy = y + h / 2;
  for (let i = 0; i < n; i++) {
    const cx = x + cw * (i + .5);
    g.rect(cx - .45, cy + .4, .9, 1.3, {fill:C.dark, stroke:'none'});
    g.rect(cx - 1.5, cy - 1.3, 1.1, .6, {fill:C.dark, stroke:'none'});
    g.rect(cx + .4, cy - 1.3, 1.1, .6, {fill:C.dark, stroke:'none'});
  }
  if (usb) for (const k of [-.8, .8]) g.rect(x + cw * (n + .5) - .7, cy + k - .3, 1.4, .6, {fill:C.dark, stroke:'none', rx:.2});
}

function placeItems(g, items, ix, iw, y0, detail, room, align, gapIn) {
  if (!items.length) return;
  const gap = gapIn ?? 3, total = items.reduce((s, it) => s + it.w, 0) + gap * (items.length - 1);
  let x = ix + (align === 'left' ? 1.5 : Math.max(1, (iw - total) / 2));
  for (const it of items) {
    if (it.tablet) {
      // Tablet on a stand, leaning back by it.tilt° (front view: screen foreshortened by cos(tilt), stand foot below).
      const lift = it.lift ?? 4, sh = it.h * Math.cos((it.tilt ?? 15) * Math.PI / 180), tot = Math.min(lift + sh, room - .5);
      const fy = y0, sy = y0 + Math.min(lift, tot - sh);
      g.rect(x + it.w / 2 - 4, fy, 8, lift, {fill:C.item, stroke:C.itemLine, 'stroke-width':.3, rx:.4});
      g.rect(x, sy, it.w, sh, {fill:'#3a4540', stroke:C.dark, 'stroke-width':.3, rx:1});
      g.rect(x + .9, sy + .9, it.w - 1.8, sh - 1.8, {fill:'#dfe7e3', stroke:'none', rx:.5});
      const fs = g.f * (detail ? .74 : .8);
      g.text(x + it.w / 2, sy + sh / 2 + fs * .5, it.name, {'text-anchor':'middle', fill:C.line, 'font-size':fs});
      if (it.sizeLabel) g.text(x + it.w / 2, sy + sh / 2 - fs * .55, it.sizeLabel, {'text-anchor':'middle', fill:C.thin, 'font-size':fs * .52});
      x += it.w + (gapIn ?? 3);continue;
    }
    const h = Math.min(it.h, room - .5);
    g.rect(x, y0, it.w, h, {fill:it.dashed ? 'none' : (it.box ? C.box : C.item), stroke:it.dashed ? C.faint : C.itemLine, 'stroke-width':.3, 'stroke-dasharray':it.dashed ? '1.4 1' : null, rx:it.box ? .6 : Math.min(1.6, it.w / 4)});
    const fs = g.f * (detail ? .74 : .8), name = (!detail && it.short) || it.name;
    if (name && h > fs * 2.4) {
      const fh = fs * (it.w < fs * 3 ? .8 : 1), fitsAcross = em(name) * fh <= it.w - 1;
      if ((it.w > fs * Math.min(name.length, 4) * .9 || it.w > fs * 2.6) && (fitsAcross || h <= it.w)) g.text(x + it.w / 2, y0 + h / 2 + fs * .35, name, {'text-anchor':'middle', fill:C.line, 'font-size':fitsAcross ? fh : Math.max(fh * .55, (it.w - 1) / em(name))});
      else g.vtext(x + it.w / 2 + fs * .32, y0 + h / 2, name, {fill:C.line, 'font-size':Math.min(fs * .8, Math.max(fs * .45, (h - 1.5) / em(name)))});
      if (detail && it.size !== false && h > fs * 4 && it.w > fs * 2.6) g.text(x + it.w / 2, y0 + h / 2 - fs * 1.05, it.sizeLabel ?? `${fmt(it.w)}×${fmt(it.h)}`, {'text-anchor':'middle', fill:C.thin, 'font-size':fs * .78});
    }
    x += it.w + gap;
  }
}

// Vertical dimension chain for a unit; text horizontal to the right of the line.
function chain(g, u, ox, oy, x, total = true) {
  const B = bands(u), tick = 1.2, s = {stroke:C.dim, 'stroke-width':.25};
  g.line(x, oy, x, oy + u.h, s);
  for (const b of B) {
    g.line(x - tick, oy + b.y0, x + tick, oy + b.y0, s);
    if (b.h >= 5) g.text(x + 1.6, oy + (b.y0 + b.y1) / 2 - g.f * .32, fmt(b.h), {fill:C.dim, 'font-size':g.f * .8});
  }
  g.line(x - tick, oy + u.h, x + tick, oy + u.h, s);
  if (!total) return;
  const x2 = x + g.f * 3.6;
  g.line(x2, oy, x2, oy + u.h, s); g.line(x2 - tick, oy, x2 + tick, oy, s); g.line(x2 - tick, oy + u.h, x2 + tick, oy + u.h, s);
  g.vtext(x2 + g.f * .9, oy + u.h / 2, fmt(u.h), {fill:C.dim, 'font-size':g.f * .85});
}
// Plain right-side height chain for one unit of a multi-unit view (view.rightChain = {ref, min?, note?}).
// Ticks at every band boundary; numbers only for bands ≥ min (default 2.5, so 1.8 boards stay unlabelled).
function rightChainWidth(g, u, rc) {
  const fs = g.f * .8, nums = u.bands.filter(b => b.h >= (rc.min ?? 2.5)).map(b => em(fmt(b.h)));
  const note = rc.note ? em(rc.note) * g.f * .6 : 0;
  return g.f * 1.1 + Math.max(1.6 + Math.max(0, ...nums) * fs, note) + g.f * .9;
}
function rightChain(g, u, ox, oy, x, rc) {
  const B = bands(u), tick = 1.2, s = {stroke:C.dim, 'stroke-width':.25}, fs = g.f * .8;
  g.line(x, oy, x, oy + u.h, s);
  for (const b of B) {
    g.line(x - tick, oy + b.y0, x + tick, oy + b.y0, s);
    if (b.h >= (rc.min ?? 2.5)) g.text(x + 1.6, oy + (b.y0 + b.y1) / 2 - fs * .36, fmt(b.h), {fill:C.dim, 'font-size':fs});
  }
  g.line(x - tick, oy + u.h, x + tick, oy + u.h, s);
  if (rc.note) g.text(x - tick, oy - g.f * 1.35, rc.note, {fill:C.dim, 'font-size':g.f * .6});
}
// Mirror of rightChain for a unit at the left end of a view (view.leftChain = {ref, min?}); numbers sit left of the line.
function leftChain(g, u, ox, oy, x, rc) {
  const B = bands(u), tick = 1.2, s = {stroke:C.dim, 'stroke-width':.25}, fs = g.f * .8;
  g.line(x, oy, x, oy + u.h, s);
  for (const b of B) {
    g.line(x - tick, oy + b.y0, x + tick, oy + b.y0, s);
    if (b.h >= (rc.min ?? 2.5)) g.text(x - 1.6, oy + (b.y0 + b.y1) / 2 - fs * .36, fmt(b.h), {'text-anchor':'end', fill:C.dim, 'font-size':fs});
  }
  g.line(x - tick, oy + u.h, x + tick, oy + u.h, s);
}
function hdim(g, x0, x1, y, label, emphasize, strong) {
  const s = {stroke:C.dim, 'stroke-width':(strong ? .6 : .25) * LW}, tk = 1.2 * Math.max(LW, .5);
  g.line(x0, y, x1, y, s); g.line(x0, y - tk, x0, y + tk, s); g.line(x1, y - tk, x1, y + tk, s);
  g.text((x0 + x1) / 2, y + .9, label, {'text-anchor':'middle', fill:C.dim, 'font-size':g.f * (emphasize ? .85 : .74), 'font-weight':strong ? 600 : null});
}
// Focused unit(s) of a run view: accent tint + outline, and dashed extension lines from the unit edge to its height chain at x.
function focusMarks(g, fu, x, edgeIn) {
  for (const r of fu) g.rect(r.x, r.y || 0, r.u.w, r.u.h, {fill:C.dim, 'fill-opacity':.1, stroke:C.dim, 'stroke-width':.7});
  const r = fu[0], oy = r.y || 0, edge = edgeIn ?? (x > r.x ? r.x + r.u.w : r.x);
  for (const b of bands(r.u).slice(1)) g.line(edge, oy + b.y0, x, oy + b.y0, {stroke:C.dim, 'stroke-width':.18, 'stroke-dasharray':'1.2 1', 'stroke-opacity':.7});
  g.line(edge, oy + r.u.h, x, oy + r.u.h, {stroke:C.dim, 'stroke-width':.18, 'stroke-dasharray':'1.2 1', 'stroke-opacity':.7});
}
function levels(g, view, x0, x1) {
  for (const lv of view.levels || []) {
    g.line(x0, lv.y, x1, lv.y, {stroke:C.level, 'stroke-width':.2, 'stroke-dasharray':'2 1.4'});
    g.text(x0, lv.y + .9, `▽ ${fmt(lv.y)} ${lv.label || ''}`, {fill:C.level, 'font-size':g.f * .72});
  }
}

function extras(g, list, state = ST) {
  for (let e of list || []) {
    if (e.when && e.when !== state) continue;
    // e.en: English-only overrides (e.g. lx/ly/anchor) where the longer English label would collide.
    if (e.en && typeof document !== 'undefined' && document.documentElement.lang === 'en') e = {...e, ...e.en};
    if (dryExtra(g, e) || toeExtra(g, e) || nwExtra(g, e) || helperExtra(g, e) || lcExtra(g, e)) continue;
    if (e.type === 'lid') { lidExtra(g, e, state); continue; }
    if (e.dxOpen && state === 'open') e = shift(e, e.dxOpen, 0);
    const fsz = g.f * (e.size || .7);
    if (e.type === 'wallpaper') {
      // Feature-wall finish (wallpaper over a timber/ply base); e.gaps adds 0.8 shadow gaps at both ends and the top.
      const y = e.y ?? 0;
      g.rect(e.x, y, e.w, e.h, {fill:C.paper, stroke:'none'});
      g.rect(e.x, y, e.w, e.h, {fill:'url(#elev-paper)', stroke:'none'});
      if (e.gaps) for (const r of [[e.x, y, .8, e.h], [e.x + e.w - .8, y, .8, e.h], [e.x, y + e.h - .8, e.w, .8]]) g.rect(...r, {fill:'#9aa199', stroke:'none'});
      if (e.label) g.text(e.lx ?? e.x + 4, e.ly ?? y + e.h - g.f * 1.6, e.label, {fill:C.thin, 'font-size':fsz, 'text-anchor':e.anchor || 'start'});
      continue;
    }
    if (e.type === 'wash') { g.rect(e.x, e.y, e.w, e.h, {fill:'url(#elev-warm)', stroke:'none', opacity:e.opacity ?? .5}); continue; }
    if (e.type === 'beam') { g.path(`M${e.pts.map(([x, y]) => `${x} ${g.Y(y)}`).join('L')}Z`, {fill:'url(#elev-warm)', stroke:'none', opacity:e.opacity ?? .55}); continue; }
    if (e.type === 'soffit') {
      g.rect(e.x, e.y, e.w, e.h, {fill:'#eef0eb', stroke:C.thin, 'stroke-width':.3});
      if (e.slot) g.rect(e.slot[0], e.y - .6, e.slot[1], 1.2, {fill:C.warm, stroke:C.line, 'stroke-width':.2});
      if (e.label) g.text(e.lx ?? e.x + e.w / 2, e.ly ?? e.y + e.h / 2 - fsz * .35, e.label, {'text-anchor':e.anchor || 'middle', fill:C.thin, 'font-size':fsz});
      continue;
    }
    if (e.type === 'tv') {
      if (e.side) g.rect(e.x, e.y, e.w, e.h, {fill:C.screen, stroke:C.line, 'stroke-width':.25});
      else {
        // e.cut: only the lower part of the TV is in view, so skip the top edge.
        g.rect(e.x, e.y, e.w, e.h, {fill:'#2c3330', stroke:e.cut ? 'none' : C.line, 'stroke-width':.35, rx:e.cut ? 0 : .3});
        g.rect(e.x + 1.6, e.y + 1.6, e.w - 3.2, e.h - (e.cut ? 1.6 : 3.2), {fill:C.screen, stroke:'none'});
      }
      if (e.label) g.text(e.lx ?? e.x + e.w / 2, e.ly ?? e.y + e.h / 2 + fsz * .2, e.label, {'text-anchor':e.anchor || 'middle', fill:e.side ? C.line : '#eef1ec', 'font-size':fsz});
      if (e.sub) g.text(e.lx ?? e.x + e.w / 2, (e.ly ?? e.y + e.h / 2 + fsz * .2) - fsz * 1.35, e.sub, {'text-anchor':e.anchor || 'middle', fill:e.side ? C.thin : '#c3cbc6', 'font-size':fsz * .82});
      continue;
    }
    if (e.type === 'socket' && e.w != null) {
      if (e.side) g.rect(e.x, e.y, e.w, e.h, {fill:C.socket, stroke:C.line, 'stroke-width':.25});
      else socketPlate(g, e.x, e.y, e.w, e.h, e.n || 2, e.usb);
      if (e.label) g.text(e.lx ?? e.x + e.w / 2, e.ly ?? e.y + e.h + fsz * .45, e.label, {'text-anchor':e.anchor || 'middle', fill:e.color || C.line, 'font-size':fsz});
      continue;
    }
    // Ventilation slots milled into a front (vertical, e.pitch apart, e.slot wide) inside the box x, y, w, h.
    if (e.type === 'vent') {
      const p = e.pitch ?? 2, sl = e.slot ?? .5, n = Math.floor((e.w - sl) / p) + 1, x0 = e.x + (e.w - sl - (n - 1) * p) / 2;
      for (let i = 0; i < n; i++) g.rect(x0 + i * p, e.y, sl, e.h, {fill:'#8d968f', stroke:'none', rx:sl / 2});
      continue;
    }
    // Airflow arrow along e.pts: e.warm = exhaust (orange), otherwise intake (blue); arrowhead at the last point.
    if (e.type === 'airflow') {
      const col = e.color || (e.warm ? '#c9682e' : '#3f7fb0'), P = e.pts, [ax, ay] = P[P.length - 2], [bx, by] = P[P.length - 1];
      g.path(`M${P.map(([x, y]) => `${x} ${g.Y(y)}`).join('L')}`, {fill:'none', stroke:col, 'stroke-width':.55 * LW, 'stroke-dasharray':`${+(1.6 * LW).toFixed(2)} ${+(.9 * LW).toFixed(2)}`, 'stroke-linejoin':'round'});
      const L = Math.hypot(bx - ax, by - ay) || 1, ux = (bx - ax) / L, uy = (by - ay) / L, k = e.head ?? 1.8 * LW;
      const p1 = [bx - ux * k - uy * k * .55, by - uy * k + ux * k * .55], p2 = [bx - ux * k + uy * k * .55, by - uy * k - ux * k * .55];
      g.path(`M${bx} ${g.Y(by)}L${p1[0]} ${g.Y(p1[1])}L${p2[0]} ${g.Y(p2[1])}Z`, {fill:col, stroke:'none'});
      if (e.label) g.text(e.lx ?? bx, e.ly ?? by + fsz * .4, e.label, {'text-anchor':e.anchor || 'middle', fill:col, 'font-size':fsz});
      continue;
    }
    // Dashed travel / swing path (e.g. a flipper door's brief arc) along e.pts; optional label at lx, ly.
    if (e.type === 'sweep') {
      g.path(`M${e.pts.map(([x, y]) => `${x} ${g.Y(y)}`).join('L')}`, {fill:'none', stroke:e.color || C.dim, 'stroke-width':.28, 'stroke-dasharray':'1 .8'});
      if (e.label) g.text(e.lx, e.ly, e.label, {'text-anchor':e.anchor || 'start', fill:e.color || C.dim, 'font-size':fsz});
      continue;
    }
    if (e.type === 'device' || e.type === 'cavity') {
      const cav = e.type === 'cavity';
      g.rect(e.x, e.y, e.w, e.h, {fill:e.fill || (cav ? C.cavity : e.dashed ? 'none' : C.item), stroke:cav ? C.thin : e.dashed ? C.faint : C.itemLine, 'stroke-width':.3, 'stroke-dasharray':e.dashed ? '1.4 1' : null, rx:cav ? 0 : .5});
      if (e.label) g.text(e.lx ?? e.x + e.w / 2, e.ly ?? e.y + e.h / 2 - fsz * .35, e.label, {'text-anchor':e.anchor || 'middle', fill:e.color || C.line, 'font-size':fsz});
      continue;
    }
    if (e.type === 'conduit' || e.type === 'cable') {
      const cd = e.type === 'conduit';
      g.path(`M${e.pts.map(([x, y]) => `${x} ${g.Y(y)}`).join('L')}`, {fill:'none', stroke:cd ? '#8a6f4e' : C.dark, 'stroke-width':cd ? .9 : .35, 'stroke-dasharray':cd ? '2 1.2' : null, 'stroke-linejoin':'round'});
      if (e.label) { const a = {fill:e.color || '#8a6f4e', 'font-size':fsz}; if (e.vertical) g.vtext(e.lx, e.ly, e.label, a); else g.text(e.lx, e.ly, e.label, {...a, 'text-anchor':e.anchor || 'start'}); }
      continue;
    }
    if (e.type === 'cablearm') {
      // Folding cable arm / drag chain from the fixed end (x0) to the moving drawer back (x1).
      const n = e.links || 4, dx = (e.x1 - e.x0) / n, pts = [];
      for (let i = 0; i <= n; i++) pts.push(`${e.x0 + dx * i} ${g.Y(e.y + (i % 2 ? e.h : 0))}`);
      g.path(`M${pts.join('L')}`, {fill:'none', stroke:'#7a6a55', 'stroke-width':.8, 'stroke-linejoin':'round'});
      if (e.label) g.text(e.lx ?? (e.x0 + e.x1) / 2, e.ly ?? e.y - fsz * 1.1, e.label, {'text-anchor':e.anchor || 'middle', fill:'#7a6a55', 'font-size':fsz});
      continue;
    }
    if (e.type === 'callout') {
      // Leader from the pointed feature (x, y) to a label at (lx, ly).
      // e.anchor 'end': label ends at lx (leader meets it from the right).
      const ae = e.anchor === 'end', dot = Math.min(1, g.f * .18);
      g.path(`M${e.x} ${g.Y(e.y)}L${ae ? e.lx + .8 : e.lx - .8} ${g.Y(e.ly + fsz * .3)}`, {fill:'none', stroke:C.dim, 'stroke-width':Math.min(.22, g.f * .05)});
      g.rect(e.x - dot / 2, e.y - dot / 2, dot, dot, {fill:C.dim, stroke:'none', rx:dot / 2});
      g.text(e.lx, e.ly, e.label, {fill:e.color || C.line, 'font-size':fsz, 'text-anchor':ae ? 'end' : null});
      continue;
    }
    if (e.type === 'lining') {
      g.rect(e.x, e.y ?? 0, e.w, e.h, {fill:'#efe6d6', stroke:C.thin, 'stroke-width':.25});
      if (e.label) g.vtext(e.x + e.w / 2 + fsz * .3, (e.y ?? 0) + e.h * (e.at ?? .5), e.label, {fill:C.thin, 'font-size':fsz});
      continue;
    }
    if (e.type === 'dryer') { dryer(g, e); if (e.label) g.text(e.lx ?? e.x, e.ly ?? e.y + 1.4, e.label, {'text-anchor':e.anchor || 'middle', fill:C.line, 'font-size':g.f * (e.size || .62)}); continue; }
    if (e.type === 'socket' && e.w == null) { socketMark(g, e); if (e.label) g.text(e.x + (e.dx ?? 0), e.y - (e.size ?? 8.6) / 2 - g.f * .95, e.label, {'text-anchor':e.anchor || 'middle', fill:C.dim, 'font-size':g.f * (e.fs || .6)}); continue; }
    if (e.type === 'vanity') {
      // Context only: vanity / basin / tap drawn dashed (not part of this design).
      const ds = {fill:'none', stroke:C.thin, 'stroke-width':.3, 'stroke-dasharray':'1.6 1.1'};
      g.rect(e.x, e.y - e.top, e.w, e.top, {...ds, fill:'#f4f5f1'});
      if (e.plinth) g.rect(e.x, 0, e.w, e.y - e.top, ds);
      if (e.basin) {
        const bx = e.basinX ?? e.x + (e.w - e.basin) / 2, bd = e.basinDepth ?? 12;
        g.path(`M${bx} ${g.Y(e.y)}Q${bx + 2} ${g.Y(e.y - bd)} ${bx + e.basin / 2} ${g.Y(e.y - bd)}Q${bx + e.basin - 2} ${g.Y(e.y - bd)} ${bx + e.basin} ${g.Y(e.y)}`, ds);
        const tx = e.tapX ?? bx + e.basin / 2, th = e.tap ?? 20, reach = e.tapReach ?? 0, ts = {fill:'#dfe2dd', stroke:C.line, 'stroke-width':.3};
        g.rect(tx - 1.1, e.y, 2.2, th, ts);
        if (reach) g.path(`M${tx} ${g.Y(e.y + th - 1)}h${reach}v2.6`, {fill:'none', stroke:C.line, 'stroke-width':.9});
        else g.rect(tx - 3.2, e.y + th - 2.2, 6.4, 2.2, {...ts, rx:.8});
        if (e.tapLabel) g.text(tx + Math.max(reach, 3.2) + 1.2, e.y + th - g.f * .5, e.tapLabel, {fill:C.thin, 'font-size':g.f * .56});
      }
      if (e.label) g.text(e.x + e.w / 2, (e.y - e.top) / 2, e.label, {'text-anchor':'middle', fill:C.thin, 'font-size':g.f * .62});
      if (e.sub) g.text(e.x + e.w / 2, (e.y - e.top) / 2 - g.f * 1.05, e.sub, {'text-anchor':'middle', fill:C.thin, 'font-size':g.f * .54});
      continue;
    }
    if (e.type === 'rect') {
      g.rect(e.x, e.y, e.w, e.h, {fill:e.fill || 'none', stroke:e.stroke || C.thin, 'stroke-width':e.sw ?? .3, 'stroke-dasharray':e.dashed ? '1.4 1' : null, rx:e.rx});
      if (e.label) g.text(e.x + e.w / 2, e.y + e.h / 2 - g.f * .3, e.label, {'text-anchor':'middle', fill:e.color || C.thin, 'font-size':g.f * (e.size || .62)});
      continue;
    }
    if (e.type === 'led') { g.rect(e.x, e.y - .6, e.w, .6, {fill:'#f2c46b', stroke:'none'}); g.rect(e.x, e.y - 4.6, e.w, 4, {fill:'#f6dc9b', 'fill-opacity':.35, stroke:'none'}); continue; }
    if (e.type === 'stand') {
      // Dyson stand profile (simplified): base plate + upright + cradle.
      g.rect(e.x - e.w / 2, e.y, e.w, 1.4, {fill:C.dark, stroke:'none', rx:.5});
      g.rect(e.x - .9, e.y + 1.4, 1.8, e.h - 3, {fill:'#8a948e', stroke:'none'});
      g.rect(e.x - e.w / 2 + 1, e.y + e.h - 1.6, e.w - 2, 1.6, {fill:'#8a948e', stroke:'none', rx:.6});
      if (e.label) g.text(e.x, e.y - g.f * .95, e.label, {'text-anchor':'middle', fill:C.thin, 'font-size':g.f * .54});
      continue;
    }
    if (e.type === 'window') {
      g.rect(e.x, e.y, e.w, e.h, {fill:C.glass, stroke:C.thin, 'stroke-width':.3, 'stroke-dasharray':'2 1.2'});
      g.line(e.x + e.w / 2, e.y, e.x + e.w / 2, e.y + e.h, {stroke:C.faint, 'stroke-width':.25});
      if (e.label) g.text(e.x + e.w / 2, e.y + e.h / 2, e.label, {'text-anchor':'middle', fill:C.thin, 'font-size':g.f * .78});
      if (e.sub) g.text(e.x + e.w / 2, e.y + e.h / 2 - g.f * 1.2, e.sub, {'text-anchor':'middle', fill:C.thin, 'font-size':g.f * .62});
    } else if (e.type === 'hood' && e.slim) {
      g.rect(e.x, e.y, e.w, e.h, {fill:'#dfe2dd', stroke:C.line, 'stroke-width':.35});
      g.rect(e.x + e.w * .3, e.y + e.h * .45, e.w * .4, .5, {fill:'#9aa39d', stroke:'none'});
      g.text(e.x + e.w / 2, e.y - g.f * 1.05, e.label || T('排油煙機'), {'text-anchor':'middle', fill:C.line, 'font-size':g.f * .72});
    } else if (e.type === 'hood') {
      g.path(`M${e.x} ${g.Y(e.y)}H${e.x + e.w}L${e.x + e.w - 4} ${g.Y(e.y + e.h)}H${e.x + 4}Z`, {fill:'#e2e4de', stroke:C.line, 'stroke-width':.35});
      g.text(e.x + e.w / 2, e.y + e.h / 2 - g.f * .3, e.label || T('排油煙機'), {'text-anchor':'middle', fill:C.line, 'font-size':g.f * .8});
    } else if (e.type === 'worktop') {
      g.rect(e.x, e.y, e.w, e.h, {fill:C.stone, stroke:C.line, 'stroke-width':.3});
      // Optional material label (e.g. 岩板檯面 · 面 90) placed above the worktop at labelX/labelY.
      if (e.label) g.text(e.labelX ?? e.x + e.w / 2, e.labelY ?? e.y + e.h + g.f * .5, e.label, {'text-anchor':'middle', fill:C.thin, 'font-size':g.f * (e.size || .62)});
    } else if (e.type === 'hob') {
      // e.glass = induction (flat glass top, no pan supports); otherwise a gas hob with three burner grates.
      g.rect(e.x, e.y, e.w, e.glass ? .8 : 1.2, {fill:C.dark, stroke:'none'});
      if (!e.glass) for (const k of [.22, .5, .78]) g.rect(e.x + e.w * k - 4, e.y + 1.2, 8, 1.6, {fill:C.dark, stroke:'none'});
      if (e.label) g.text(e.x + e.w / 2, e.y + 4.6, e.label, {'text-anchor':'middle', fill:C.line, 'font-size':g.f * .78});
    } else if (e.type === 'sink') {
      // e.under (R167): undermount — bowl hangs from the worktop underside (e.y − 3) and its flange (outer) sits under the stone, dashed.
      const bowl = !e.bowlWhen || e.bowlWhen === state, top = e.under ? e.y - (e.drop ?? 3) : e.y;
      if (bowl) g.rect(e.x, top - e.depth, e.w, e.depth, {fill:'none', stroke:C.thin, 'stroke-width':.3, 'stroke-dasharray':'1.4 1'});
      g.path(`M${e.x + e.w / 2} ${g.Y(e.y)}v-14h5v2`, {fill:'none', stroke:C.line, 'stroke-width':.6});
      if (e.label && bowl) g.text(e.x + e.w / 2, top - e.depth / 2 - g.f * .3, e.label, {'text-anchor':'middle', fill:C.thin, 'font-size':g.f * .78});
      // e.outer: sink body (rim) width — rim strip on the worktop (or flange under it) + its dimension above the tap; open state also dims the bowl.
      if (e.outer) {
        const ox = e.x + e.w / 2 - e.outer / 2, dy = e.y + (e.dimY ?? 6.5);
        if (e.under) g.rect(ox, top - .9, e.outer, .9, {fill:'#e4e6e2', stroke:C.line, 'stroke-width':.3, 'stroke-dasharray':'1.2 .8'});
        else g.rect(ox, e.y, e.outer, .9, {fill:'#f3f1ea', stroke:C.line, 'stroke-width':.3});
        for (const xx of [ox, ox + e.outer]) g.line(xx, e.y + .9, xx, dy + 1.2, {stroke:C.dim, 'stroke-width':.18, 'stroke-dasharray':'1.2 1'});
        { const sd = {stroke:C.dim, 'stroke-width':.6}; g.line(ox, dy, ox + e.outer, dy, sd); g.line(ox, dy - 1.2, ox, dy + 1.2, sd); g.line(ox + e.outer, dy - 1.2, ox + e.outer, dy + 1.2, sd);
          g.text(ox + e.outer / 2, dy + .9, `${T('水槽本體')} ${fmt(e.outer)}`, {'text-anchor':'middle', fill:C.dim, 'font-size':g.f * .85, 'font-weight':600, stroke:'#fff', 'stroke-width':g.f * .35, 'paint-order':'stroke'}); }
        if (bowl) hdim(g, e.x, e.x + e.w, e.y - e.depth - 3, `${T('盆')} ${fmt(e.w)}`);
      }
    } else if (e.type === 'optional' && e.leaves) {
      // Possible future cabinet: faint dashed slab leaves (same reveal / lip as the wall units), small label inside.
      const n = e.leaves, gp = FS?.gap ?? .3, lw = (e.w - gp * n) / n, lip = e.lip ?? 0;
      for (let i = 0; i < n; i++) g.rect(e.x + gp / 2 + i * (lw + gp), e.y - lip, lw, e.h + lip, {fill:C.front, 'fill-opacity':.55, stroke:C.thin, 'stroke-width':.25, 'stroke-dasharray':'1.4 1'});
      if (e.label) g.text(e.x + e.w / 2, e.y - lip + g.f * .7, e.label, {'text-anchor':'middle', fill:C.thin, 'font-size':g.f * (e.size || .55)});
    } else if (e.type === 'optional') {
      g.rect(e.x, e.y, e.w, e.h, {fill:'none', stroke:C.dim, 'stroke-width':.3, 'stroke-dasharray':'1.6 1.2'});
      if (e.label) g.text(e.x + e.w / 2, e.y + e.h / 2 - g.f * .3, e.label, {'text-anchor':'middle', fill:C.dim, 'font-size':g.f * .7});
    } else if (e.type === 'wall') {
      g.rect(e.x, e.y ?? 0, e.w, e.h, {fill:'url(#elev-wall)', stroke:C.line, 'stroke-width':.4});
      if (e.label) g.vtext(e.x + e.w / 2 + g.f * .3, (e.y ?? 0) + e.h / 2, e.label, {fill:C.thin, 'font-size':g.f * .74});
    } else if (e.type === 'note') {
      g.text(e.x, e.y, e.label, {'text-anchor':e.anchor || 'middle', fill:e.color || C.dim, 'font-size':g.f * (e.size || .72)});
    } else if (e.type === 'clear') {
      const s = {stroke:C.dim, 'stroke-width':.25 * LW}, tk = 1.2 * Math.max(LW, .5);
      if (e.vertical) {
        g.line(e.x, e.y0, e.x, e.y1, s); g.line(e.x - tk, e.y0, e.x + tk, e.y0, s); g.line(e.x - tk, e.y1, e.x + tk, e.y1, s);
        if (e.rotate) g.vtext(e.x + g.f * .95, (e.y0 + e.y1) / 2, e.label, {fill:C.dim, 'font-size':g.f * .7});
        else g.text(e.x + 1.4, (e.y0 + e.y1) / 2 - g.f * .3, e.label, {fill:C.dim, 'font-size':g.f * .7});
      }
      else hdim(g, e.x0, e.x1, e.y, e.label);
    }
  }
}

// Horizontal lift-up lid (bed platform, bench seat) hinged along its far edge; e.open false = stays shut in the 'open' state.
// Front (looking at the free edge): e.x, e.w, e.y (top surface), e.d (lid depth = swing radius), e.angle (deg, default 75),
// e.t (1.8). Closed = edge strip; open = dashed ghost + raised underside d·sin(angle) high, e.holes vent-hole columns, e.label.
// Section (e.section): hinge at the top corner (e.hx, e.y), lid runs e.d toward +x (e.dir -1 = toward -x); open = rotated
// board, swing arc of the free edge, closed ghost and an optional gas strut e.strut = {x, y, u, label} (fixed point → lid
// underside u from the hinge).
function lidExtra(g, e, state) {
  const t = e.t ?? 1.8, open = state === 'open' && e.open !== false, a = (e.angle ?? 75) * Math.PI / 180, sn = Math.sin(a), cs = Math.cos(a);
  const fs = g.f * (e.size || .62), face = {fill:C.front, stroke:C.line, 'stroke-width':.3}, ghost = {fill:'none', stroke:C.faint, 'stroke-width':.25, 'stroke-dasharray':'1.4 1'};
  if (!e.section) {
    g.rect(e.x, e.y - t, e.w, t, open ? ghost : face);
    if (!open) return;
    const hh = e.d * sn, n = e.holes || 0;
    g.rect(e.x, e.y, e.w, hh, {fill:'#f1efe8', stroke:C.line, 'stroke-width':.3});
    g.line(e.x, e.y + hh, e.x + e.w, e.y + hh, {stroke:C.dark, 'stroke-width':.4});
    for (let i = 0; i < n; i++) for (const k of [.2, .8]) g.out.push(`<circle cx="${+(e.x + e.w * (i + .5) / n).toFixed(2)}" cy="${+g.Y(e.y + hh * k).toFixed(2)}" r="1.5" fill="#dcd6c8" stroke="${C.thin}" stroke-width=".2"/>`);
    fitLabel(g, e.x + e.w / 2, e.y + hh / 2, e.w, hh * .5, e.label || T('上掀'), g.f * .62, {fill:C.thin});
    return;
  }
  const dir = e.dir ?? 1, hx = e.hx ?? 0, hy = e.y, L = e.d, x0 = dir > 0 ? hx : hx - L;
  const P = (u, v) => [hx + dir * (u * cs - v * sn), hy + u * sn + v * cs], xy = ([x, y]) => `${+x.toFixed(2)} ${+g.Y(y).toFixed(2)}`;
  g.rect(x0, hy - t, L, t, open ? ghost : face);
  if (!open) return;
  const arc = Array.from({length:17}, (_, i) => { const th = a * i / 16; return [hx + dir * L * Math.cos(th), hy + L * Math.sin(th)]; });
  g.path('M' + arc.map(xy).join('L'), {fill:'none', stroke:C.dim, 'stroke-width':.22, 'stroke-dasharray':'1 .8'});
  g.path('M' + [P(0, 0), P(L, 0), P(L, -t), P(0, -t)].map(xy).join('L') + 'Z', face);
  if (e.strut) {
    const s = e.strut, [ex, ey] = P(s.u, -t);
    g.line(s.x, s.y, ex, ey, {stroke:C.dark, 'stroke-width':.7, 'stroke-linecap':'round'});
    if (s.label) g.text((s.x + ex) / 2 + dir * 1.6, (s.y + ey) / 2, s.label, {'text-anchor':dir > 0 ? 'start' : 'end', fill:C.dim, 'font-size':fs});
  }
  if (e.label) { const [lx, ly] = P(L, 0); g.text(lx + dir * 1.6, ly - fs * .3, e.label, {'text-anchor':dir > 0 ? 'start' : 'end', fill:C.dim, 'font-size':fs}); }
}

// Dry-kitchen primitives: framed glass partition, countertop device, tap column, socket.
function dryExtra(g, e) {
  if (e.type === 'dk-glass') {
    const fw = e.frame ?? 1.6, fr = {fill:'#2b2f2d', stroke:'none'};
    g.rect(e.x, e.y, e.w, e.h, {fill:C.glass, 'fill-opacity':.7, stroke:'none'});
    for (const k of [.18, .26]) g.line(e.x + e.w * k, e.y + e.h * .35, e.x + e.w * (k + .14), e.y + e.h * .7, {stroke:'#ffffff', 'stroke-width':.8, 'stroke-opacity':.8});
    g.rect(e.x, e.y, e.w, fw, fr); if (!e.cutTop) g.rect(e.x, e.y + e.h - fw, e.w, fw, fr);
    g.rect(e.x, e.y, fw, e.h, fr); g.rect(e.x + e.w - fw, e.y, fw, e.h, fr);
    for (const mx of e.mullions || []) g.rect(mx - fw / 2, e.y, fw, e.h, fr);
    const cy = e.y + e.h * (e.labelAt ?? .5);
    if (e.label) g.text(e.x + e.w / 2, cy, e.label, {'text-anchor':'middle', fill:C.line, 'font-size':g.f * .8});
    if (e.sub) g.text(e.x + e.w / 2, cy - g.f * 1.25, e.sub, {'text-anchor':'middle', fill:C.thin, 'font-size':g.f * .64});
    return true;
  }
  if (e.type === 'dk-device') {
    const dash = e.dashed ? {'stroke-dasharray':'1.4 1'} : {};
    if (e.shape === 'pot') {
      g.rect(e.x, e.y, e.w, e.h, {fill:'none', stroke:C.itemLine, 'stroke-width':.3, rx:1.2, ...dash});
      for (const hx of [e.x - 3.5, e.x + e.w]) g.rect(hx, e.y + e.h - 3, 3.5, 1.2, {fill:'none', stroke:C.itemLine, 'stroke-width':.3, rx:.5, ...dash});
    } else {
      g.rect(e.x, e.y, e.w, e.h, {fill:e.dashed ? 'none' : C.item, stroke:C.itemLine, 'stroke-width':.35, rx:Math.min(1.6, e.w / 4), ...dash});
      if (e.shape === 'coffee') {
        g.rect(e.x + .6, e.y + .5, e.w - 1.2, 1.2, {fill:C.dark, stroke:'none', rx:.4});
        g.rect(e.x + .8, e.y + e.h - 1.8, e.w - 1.6, 1, {fill:'#9aa39d', stroke:'none', rx:.4});
      }
    }
    const fs = g.f * (e.size || .7);
    if (e.label && e.vertical) g.vtext(e.x + e.w / 2 + fs * .32, e.y + (e.labelY ?? e.h * .3), e.label, {fill:C.line, 'font-size':fs});
    else if (e.label) g.text(e.x + e.w / 2, e.y + (e.labelY ?? e.h / 2 - fs * .35), e.label, {'text-anchor':'middle', fill:e.dashed ? C.thin : C.line, 'font-size':fs});
    if (e.sizeLabel) g.text(e.x + e.w / 2, e.y + (e.labelY ?? e.h / 2) - fs * 1.4, e.sizeLabel, {'text-anchor':'middle', fill:C.thin, 'font-size':fs * .85});
    return true;
  }
  if (e.type === 'dk-tap') {
    // Slim tap column standing on the worktop; spout swings out at the top (reach toward +x).
    const head = Math.min(6, e.h * .2), reach = e.reach ?? 5;
    g.rect(e.x, e.y, e.w, e.h - head, {fill:'#fbfbf8', stroke:C.itemLine, 'stroke-width':.35, rx:1.2});
    g.rect(e.x - .3, e.y + e.h - head, e.w + .6, head, {fill:'#fbfbf8', stroke:C.itemLine, 'stroke-width':.35, rx:1.6});
    g.rect(e.x + e.w * .25, e.y + e.h - head * .55, e.w * .5, head * .3, {fill:'#9aa39d', stroke:'none', rx:.4});
    if (reach) {
      const oy = e.outlet ?? e.y + e.h - head - 1.5;
      g.rect(e.x + e.w, oy, reach, 1.6, {fill:'#fbfbf8', stroke:C.itemLine, 'stroke-width':.3, rx:.6});
      g.line(e.x + e.w + reach - 1, oy, e.x + e.w + reach - 1, oy - 4, {stroke:'#7fa8b8', 'stroke-width':.4, 'stroke-dasharray':'.8 .8'});
    }
    if (e.label) g.vtext(e.x + e.w / 2 + g.f * .22, e.y + (e.h - head) / 2, e.label, {fill:C.line, 'font-size':g.f * (e.size || .62)});
    return true;
  }
  if (e.type === 'dk-socket') {
    const w = 4.2, h = 2.8, x = e.x - w / 2;
    g.rect(x, e.y, w, h, {fill:'#fff', stroke:C.dim, 'stroke-width':.25, rx:.4, ...(e.dashed ? {'stroke-dasharray':'.8 .6'} : {})});
    for (const k of [.32, .68]) g.rect(x + w * k - .3, e.y + 1, .6, .9, {fill:C.dim, stroke:'none'});
    if (e.label) g.text(e.x + (e.anchor === 'end' ? -w / 2 - .8 : w / 2 + .8), e.y + .5, e.label, {'text-anchor':e.anchor || 'start', fill:C.dim, 'font-size':g.f * (e.size || .6)});
    return true;
  }
  return false;
}

// Kitchen north wall (nw-*): freestanding appliances in a niche, and shelf-pin hole rows.
// nw-appliance {kind:'washtower'|'fridge', x, y, w, h, side (section profile), dashed, label, sub}: schematic faces (示意).
// nw-holes {xs, y0, n, pitch, d, pin, r}: 32 mm system holes on a gable face (r = drawn radius); the hole at `pin` carries a pin.
function nwExtra(g, e) {
  if (e.type === 'nw-appliance') {
    const {x, w, h} = e, y = e.y ?? 0, ln = {stroke:C.itemLine, 'stroke-width':.3, fill:'none'};
    g.rect(x, y, w, h, e.dashed ? {fill:'none', stroke:C.dim, 'stroke-width':.35, 'stroke-dasharray':'1.6 1.1'} : {fill:'#fbfbf8', stroke:C.line, 'stroke-width':.4, rx:1});
    const fs = g.f * (e.size || .66);
    if (!e.side && e.kind === 'washtower') {
      const cx = x + w / 2, circ = (cy, r) => g.out.push(`<circle cx="${cx}" cy="${g.Y(cy)}" r="${r}" fill="#eef1ee" stroke="${C.itemLine}" stroke-width=".35"/>`);
      circ(y + h * .27, w * .32); circ(y + h * .72, w * .29);
      g.rect(x + 2, y + h * .5 - 3, w - 4, 6, {fill:C.dark, stroke:'none', rx:.8});
      g.line(x, y + h * .5 - 4.5, x + w, y + h * .5 - 4.5, ln); g.line(x, y + h * .5 + 4.5, x + w, y + h * .5 + 4.5, ln);
      g.text(cx, y + h * .5 - fs * .35, e.mid || '', {'text-anchor':'middle', fill:'#e6ebe8', 'font-size':fs * .8});
    } else if (!e.side && e.kind === 'fridge') {
      const cx = x + w / 2, a = y + h * .57, b = y + h * .45, c = y + h * .24;
      for (const yy of [a, b, c]) g.line(x, yy, x + w, yy, ln);
      g.line(cx, a, cx, y + h, ln); g.line(cx, b, cx, a, ln);
      g.rect(x, y, w, 3, {fill:'#d9ddd8', stroke:'none'});
      for (const hx of [cx - 3, cx + 2.2]) g.rect(hx, a + 18, .8, 26, {fill:C.thin, stroke:'none', rx:.4});
      for (const yy of [b - 2.5, c - 2.5]) g.rect(x + w * .3, yy, w * .4, .7, {fill:C.thin, stroke:'none', rx:.35});
    }
    const ly = e.ly ?? y + h * (e.kind === 'fridge' && !e.side ? .8 : .93);
    if (e.label) g.text(e.lx ?? x + w / 2, ly, e.label, {'text-anchor':'middle', fill:e.dashed ? C.dim : C.line, 'font-size':fs});
    if (e.sub) g.text(e.lx ?? x + w / 2, ly - fs * 1.3, e.sub, {'text-anchor':'middle', fill:e.dashed ? C.dim : C.thin, 'font-size':fs * .85});
    return true;
  }
  if (e.type === 'nw-holes') {
    const r = e.r ?? Math.max((e.d ?? .5) / 2, .42);
    for (const hx of e.xs) for (let i = 0; i < e.n; i++) {
      const hy = e.y0 + i * e.pitch, pin = e.pin != null && Math.abs(hy - e.pin) < .05;
      g.out.push(`<circle cx="${hx}" cy="${+g.Y(hy).toFixed(2)}" r="${pin ? r * 1.25 : r}" fill="${pin ? C.dark : '#fff'}" stroke="${pin ? 'none' : C.dim}" stroke-width=".18"/>`);
    }
    return true;
  }
  return false;
}

// Helper-room wall items (h-*), all schematic: h-fan {x, y centre, r, side} wall fan (front grille / side profile with bracket,
// e.dir = wall side ±1); h-lamp {x wall, y, reach, dir, glowTo} swing-arm reading lamp with light cone down to glowTo;
// h-switch {x, y centre, n keys}; h-hook {x, y}; h-mirror {x, y, w, h}; h-light {x, w, y ceiling} slim ceiling light.
function helperExtra(g, e) {
  const fs = g.f * (e.size || .58), lab = (x, y, a = {}) => e.label && g.text(x, y, e.label, {'text-anchor':'middle', fill:C.line, 'font-size':fs, ...a});
  const circ = (cx, cy, r, a) => g.out.push(`<circle cx="${+cx.toFixed(2)}" cy="${+g.Y(cy).toFixed(2)}" r="${r}" ${attrs(a)}/>`);
  if (e.type === 'h-fan') {
    const r = e.r ?? 20, s = {fill:'none', stroke:C.itemLine, 'stroke-width':.3};
    if (e.side) {
      const d = e.dir ?? 1, w0 = e.x, mx = w0 + d * 9, gx = w0 + d * 17;
      g.rect(Math.min(w0, w0 + d * 3), e.y - 4, 3, 8, {fill:C.steel, stroke:C.line, 'stroke-width':.3});
      g.rect(Math.min(w0 + d * 3, mx), e.y - 1, Math.abs(mx - w0 - d * 3), 2, {fill:'#9aa39d', stroke:'none'});
      g.rect(Math.min(mx, mx + d * 8), e.y - 5, 8, 10, {fill:'#fbfbf8', stroke:C.line, 'stroke-width':.3, rx:2});
      g.rect(Math.min(gx, gx + d * 6), e.y - r, 6, 2 * r, {fill:'none', stroke:C.itemLine, 'stroke-width':.3, rx:3});
      lab(w0 + d * 12, e.y + r + fs * .5);
      return true;
    }
    g.rect(e.x - 1.5, e.y + r - 2, 3, 8, {fill:'#9aa39d', stroke:'none'});
    g.rect(e.x - 5, e.y + r + 5, 10, 3, {fill:C.steel, stroke:C.line, 'stroke-width':.3, rx:.6});
    circ(e.x, e.y, r, {fill:'#fbfbf8', stroke:C.line, 'stroke-width':.4});
    for (const k of [.4, .7]) circ(e.x, e.y, +(r * k).toFixed(2), s);
    for (let i = 0; i < 3; i++) { const a = i * 2.094 + .5; g.path(`M${e.x} ${g.Y(e.y)}Q${+(e.x + r * .55 * Math.cos(a + .5)).toFixed(2)} ${+g.Y(e.y + r * .55 * Math.sin(a + .5)).toFixed(2)} ${+(e.x + r * .85 * Math.cos(a)).toFixed(2)} ${+g.Y(e.y + r * .85 * Math.sin(a)).toFixed(2)}`, {fill:'none', stroke:'#b7c4bb', 'stroke-width':2.4, 'stroke-linecap':'round'}); }
    circ(e.x, e.y, 2.4, {fill:C.dark, stroke:'none'});
    lab(e.x, e.y - r - fs * 1.3);
    return true;
  }
  if (e.type === 'h-lamp') {
    const d = e.dir ?? 1, R = e.reach ?? 14, hx = e.x + d * R, hy = e.y - 3;
    if (e.glowTo != null) g.path(`M${hx - 2} ${g.Y(hy - 2)}L${hx + 2} ${g.Y(hy - 2)}L${hx + 9} ${g.Y(e.glowTo)}L${hx - 9} ${g.Y(e.glowTo)}Z`, {fill:'#fbe7a1', opacity:.45, stroke:'none'});
    g.rect(d > 0 ? e.x : e.x - 2, e.y - 4.5, 2, 9, {fill:C.steel, stroke:C.line, 'stroke-width':.3, rx:.4});
    g.path(`M${e.x + d * 2} ${g.Y(e.y)}L${hx} ${g.Y(hy)}`, {stroke:C.dark, 'stroke-width':.6, fill:'none', 'stroke-linecap':'round'});
    g.path(`M${hx - 2.6} ${g.Y(hy - 2.4)}L${hx + 2.6} ${g.Y(hy - 2.4)}L${hx + 1.4} ${g.Y(hy + .6)}L${hx - 1.4} ${g.Y(hy + .6)}Z`, {fill:'#fbfbf8', stroke:C.line, 'stroke-width':.3});
    lab(hx, e.y + 4.5 + fs * .4);
    return true;
  }
  if (e.type === 'h-switch') {
    const w = 8.6, n = e.n ?? 1;
    g.rect(e.x - w / 2, e.y - w / 2, w, w, {fill:'#fff', stroke:'#6a4f97', 'stroke-width':.35, rx:.7});
    for (let i = 1; i < n; i++) g.line(e.x - w / 2 + w * i / n, e.y - w / 2 + .8, e.x - w / 2 + w * i / n, e.y + w / 2 - .8, {stroke:'#b9b0cc', 'stroke-width':.3});
    lab(e.x, e.y + w / 2 + fs * .45, {fill:'#6a4f97'});
    return true;
  }
  if (e.type === 'h-hook') {
    g.rect(e.x - 1.2, e.y - 1.5, 2.4, 3, {fill:C.steel, stroke:C.line, 'stroke-width':.25, rx:.4});
    g.path(`M${e.x} ${g.Y(e.y - 1.5)}V${g.Y(e.y - 5)}A1.8 1.8 0 0 0 ${e.x + 3.6} ${g.Y(e.y - 5)}V${g.Y(e.y - 3.6)}`, {fill:'none', stroke:C.dark, 'stroke-width':.5, 'stroke-linecap':'round'});
    lab(e.x, e.y + 1.5 + fs * .4);
    return true;
  }
  if (e.type === 'h-mirror') { mirrorFace(g, e.x, e.y, e.w, e.h, .35); lab(e.x + e.w / 2, e.y - fs * 1.3); return true; }
  if (e.type === 'h-light') {
    const h = e.h ?? 3;
    g.path(`M${e.x + 2} ${g.Y(e.y - h)}L${e.x + e.w - 2} ${g.Y(e.y - h)}L${e.x + e.w + 14} ${g.Y(e.y - h - 30)}L${e.x - 14} ${g.Y(e.y - h - 30)}Z`, {fill:'#fbe7a1', opacity:.35, stroke:'none'});
    g.rect(e.x, e.y - h, e.w, h, {fill:'#fbfbf8', stroke:C.line, 'stroke-width':.3, rx:1});
    lab(e.x + e.w / 2, e.y - h - fs * 1.4);
    return true;
  }
  return false;
}

// Living TV console (lc-*), R77. lc-end {x, y, w, h, side 'left'|'right'}: front view of a plan-rounded vertical end
// (radius = w), shaded toward the outer edge with the tangent line where the curve meets the front.
// lc-door {x, y, w, h, pull 'left'|'right', rear, ghost}: bypass sliding door face with a recessed vertical finger slot
// near the pull edge; rear = the door in the back track (2.5 behind, darker outer edge); ghost = dashed (hidden position).
// lc-top {x, y, w, h, r, fill}: plan outline with rounded FRONT corners only (plan y = 0 front, h toward the wall).
// lc-hole {x, y, r, label}: circle (finger hole / grommet) in plan or elevation.
function lcExtra(g, e) {
  // vchain {x, cuts [bottom … top], labels?, side 'left'|'right' (number side), total (true | label), gap, size, min}: vertical
  // dimension chain with ticks at every cut; total adds an overall dimension one step further out.
  if (e.type === 'vchain') {
    const s = {stroke:C.dim, 'stroke-width':.25 * LW}, tk = 1.2 * Math.max(LW, .5), fs = g.f * (e.size || .74), L = e.side === 'left';
    const draw = (x, c, lb) => {
      g.line(x, c[0], x, c[c.length - 1], s);
      for (const v of c) g.line(x - tk, v, x + tk, v, s);
      for (let i = 0; i < c.length - 1; i++) {
        const h = c[i + 1] - c[i], txt = lb?.[i] ?? fmt(h);
        if (txt && h >= (e.min ?? fs * .9)) g.text(L ? x - 1.2 : x + 1.2, (c[i] + c[i + 1]) / 2 - fs * .35, txt, {fill:C.dim, 'font-size':fs, 'text-anchor':L ? 'end' : 'start'});
      }
    };
    draw(e.x, e.cuts, e.labels);
    if (e.total) draw(e.x + (L ? -1 : 1) * (e.gap ?? g.f * 2.4), [e.cuts[0], e.cuts[e.cuts.length - 1]], [e.total === true ? fmt(e.cuts[e.cuts.length - 1] - e.cuts[0]) : e.total]);
    return true;
  }
  if (e.type === 'lc-end') {
    const n = 6, k = e.w / n, out = e.side === 'left';
    for (let i = 0; i < n; i++) {
      const t = out ? (n - i) / n : (i + 1) / n;
      g.rect(e.x + i * k, e.y, k + .02, e.h, {fill:'#8f9a92', 'fill-opacity':+(t * t * .26).toFixed(3), stroke:'none'});
    }
    const tx = out ? e.x + e.w : e.x;
    g.line(tx, e.y, tx, e.y + e.h, {stroke:C.faint, 'stroke-width':.18});
    return true;
  }
  if (e.type === 'lc-door') {
    const a = e.ghost ? {fill:'none', stroke:C.faint, 'stroke-width':.25, 'stroke-dasharray':'1.4 1'} : {fill:e.rear ? '#f3f1ea' : C.front, stroke:C.line, 'stroke-width':.3};
    g.rect(e.x, e.y, e.w, e.h, a);
    if (!e.ghost) {
      if (e.rear) g.rect(e.pull === 'left' ? e.x : e.x + e.w - .5, e.y, .5, e.h, {fill:'#c9ccc4', stroke:'none'});
      const sx = e.pull === 'left' ? e.x + 1.8 : e.x + e.w - 3, sh = e.slot ?? 12;
      g.rect(sx, e.y + (e.h - sh) / 2, 1.2, sh, {fill:'#9aa29c', stroke:'none', rx:.6});
    }
    if (e.label) g.text(e.lx ?? e.x + e.w / 2, e.ly ?? e.y + e.h / 2 - g.f * .3, e.label, {'text-anchor':'middle', fill:e.color || C.thin, 'font-size':g.f * (e.size || .6)});
    return true;
  }
  if (e.type === 'lc-top') {
    const {x, y, w, h} = e, r = e.r ?? 7.5;
    g.path(`M${x} ${g.Y(y + h)}L${x} ${g.Y(y + r)}A${r} ${r} 0 0 0 ${x + r} ${g.Y(y)}L${x + w - r} ${g.Y(y)}A${r} ${r} 0 0 0 ${x + w} ${g.Y(y + r)}L${x + w} ${g.Y(y + h)}Z`,
      {fill:e.fill || '#efe6d6', stroke:e.stroke || C.line, 'stroke-width':e.sw ?? .4, 'stroke-dasharray':e.dashed ? '1.4 1' : null});
    return true;
  }
  // lc-fan {x, y, s, dashed, kind}: square axial fan seen face-on (x, y = bottom-left, s = frame size). Default = Noctua
  // (beige frame, brown blades); kind 't8' = AIRPLATE white plate with a hex grille; dashed = behind a panel (outline only).
  if (e.type === 'lc-fan') {
    const s = e.s ?? 14, cx = e.x + s / 2, cy = e.y + s / 2, rr = s * .45, t8 = e.kind === 't8';
    const circ = (r, a) => g.out.push(`<circle cx="${+cx.toFixed(2)}" cy="${+g.Y(cy).toFixed(2)}" r="${+r.toFixed(2)}" ${attrs(a)}/>`);
    if (e.dashed) { g.rect(e.x, e.y, s, s, {fill:'none', stroke:'#7b4b3a', 'stroke-width':.2, 'stroke-dasharray':'1 .7', rx:s * .06}); circ(rr, {fill:'none', stroke:'#7b4b3a', 'stroke-width':.18, 'stroke-dasharray':'1 .7'}); return true; }
    g.rect(e.x, e.y, s, s, {fill:t8 ? '#f4f5f1' : '#d8c7a6', stroke:C.line, 'stroke-width':.25, rx:s * .06});
    circ(rr, {fill:t8 ? '#cfd3ce' : '#7b4b3a', stroke:C.line, 'stroke-width':.2});
    for (let i = 0; i < (t8 ? 0 : 7); i++) { const a = i * Math.PI * 2 / 7; g.path(`M${+cx.toFixed(2)} ${+g.Y(cy).toFixed(2)}Q${+(cx + rr * .7 * Math.cos(a + .6)).toFixed(2)} ${+g.Y(cy + rr * .7 * Math.sin(a + .6)).toFixed(2)} ${+(cx + rr * .95 * Math.cos(a)).toFixed(2)} ${+g.Y(cy + rr * .95 * Math.sin(a)).toFixed(2)}`, {fill:'none', stroke:'#a87a62', 'stroke-width':.35}); }
    circ(s * .13, {fill:t8 ? '#9aa39d' : '#c9b38f', stroke:'none'});
    for (const [dx, dy] of [[1, 1], [s - 1, 1], [1, s - 1], [s - 1, s - 1]]) circ(.35, {fill:C.dark, stroke:'none'});
    if (e.label) g.text(e.lx ?? cx, e.ly ?? e.y - g.f * .9, e.label, {'text-anchor':'middle', fill:C.line, 'font-size':g.f * (e.size || .55)});
    return true;
  }
  // lc-grille {x, y, s, cut}: AC Infinity AIRPLATE-style square plate (s) on a panel, circular hex-hole field ≈ the cut-out.
  if (e.type === 'lc-grille') {
    const s = e.s ?? 16, cx = e.x + s / 2, cy = e.y + s / 2, R = (e.cut ?? s * .8) * .48, p = s / 22;
    g.rect(e.x, e.y, s, s, {fill:'#f7f7f4', stroke:C.line, 'stroke-width':.22, rx:s * .04});
    for (let iy = -12; iy <= 12; iy++) for (let ix = -12; ix <= 12; ix++) {
      const hx = cx + (ix + (iy % 2 ? .5 : 0)) * p, hy = cy + iy * p * .87;
      if (Math.hypot(hx - cx, hy - cy) <= R) g.out.push(`<circle cx="${+hx.toFixed(2)}" cy="${+g.Y(hy).toFixed(2)}" r="${+(p * .36).toFixed(2)}" fill="#3a403c"/>`);
    }
    for (const [dx, dy] of [[.9, .9], [s - .9, .9], [.9, s - .9], [s - .9, s - .9]]) g.out.push(`<circle cx="${+(e.x + dx).toFixed(2)}" cy="${+g.Y(e.y + dy).toFixed(2)}" r=".3" fill="#9aa39d"/>`);
    return true;
  }
  // lc-poly {pts, fill, stroke, sw, dashed}: closed polygon (e.g. a chamfered door edge, a slat profile).
  if (e.type === 'lc-poly') {
    g.path(`M${e.pts.map(([x, y]) => `${x} ${g.Y(y)}`).join('L')}Z`, {fill:e.fill || 'none', stroke:e.stroke || C.line, 'stroke-width':e.sw ?? .25, 'stroke-dasharray':e.dashed ? '1.4 1' : null});
    return true;
  }
  // lc-flow {x, y, r, dir 'out' (⊙ toward the viewer) | 'in' (⊗ away), warm, label}: airflow across the drawing plane.
  if (e.type === 'lc-flow') {
    const col = e.warm ? '#c9682e' : '#3f7fb0', r = e.r ?? 1.6, cy = g.Y(e.y);
    g.out.push(`<circle cx="${e.x}" cy="${cy}" r="${r}" fill="#fff" fill-opacity=".85" stroke="${col}" stroke-width="${+(r * .16).toFixed(2)}"/>`);
    if (e.dir === 'in') { const k = r * .58; g.path(`M${e.x - k} ${cy - k}L${e.x + k} ${cy + k}M${e.x - k} ${cy + k}L${e.x + k} ${cy - k}`, {stroke:col, 'stroke-width':+(r * .16).toFixed(2), fill:'none'}); }
    else g.out.push(`<circle cx="${e.x}" cy="${cy}" r="${+(r * .3).toFixed(2)}" fill="${col}"/>`);
    if (e.label) g.text(e.lx ?? e.x + r + .8, e.ly ?? e.y - g.f * (e.size || .6) * .35, e.label, {'text-anchor':e.anchor || 'start', fill:e.color || col, 'font-size':g.f * (e.size || .6)});
    return true;
  }
  if (e.type === 'lc-hole') {
    g.out.push(`<circle cx="${e.x}" cy="${g.Y(e.y)}" r="${e.r}" ${attrs({fill:e.fill || '#fff', stroke:C.line, 'stroke-width':.25})}/>`);
    if (e.label) g.text(e.lx ?? e.x, e.ly ?? e.y + e.r + g.f * .5, e.label, {'text-anchor':e.anchor || 'middle', fill:e.color || C.dim, 'font-size':g.f * (e.size || .6)});
    return true;
  }
  return false;
}

// Toe-kick light (TV console): 45° corner LED profile in the angle between the carcass underside and a recessed plinth face.
// toe-light front: {x, w, y (carcass underside), p (profile size)} — lit diffuser bar + glow down to the floor.
// toe-light section: {section:true, x (plinth face), y, p, front (drawer front line), board} — base board, profile, beam.
// toe-detail: magnified inset {x, y (box bottom-left), k (scale), x0..x1 / y0..y1 (real window), front, recess, y (underside)
// via `under`, p, eye:[height, distance], labels:{title, recess, eye, led}} — profile angle, recess depth and seated sightline.
function toeBeam(ox, oy, a1, a2, xMax) {
  // Rays from the diffuser centre (ox, oy) at a1..a2 degrees below horizontal, ending on the floor (clipped at xMax).
  const hit = a => { const t = Math.tan(a * Math.PI / 180), x = ox + oy / t; return x <= xMax ? [[x, 0]] : [[xMax, oy - (xMax - ox) * t], [xMax, 0]]; };
  return [[ox, oy], ...hit(a1), ...hit(a2).slice(-1)];
}
function toeProfile(g, X, Y, x, y, p, sw) {
  // Right-angle aluminium body in the corner (x = plinth face, y = carcass underside); opal diffuser on the 45° face.
  g.path(`M${X(x)} ${Y(y)}L${X(x + p)} ${Y(y)}L${X(x)} ${Y(y - p)}Z`, {fill:'#c7cbc6', stroke:C.line, 'stroke-width':sw});
  g.path(`M${X(x + p)} ${Y(y)}L${X(x)} ${Y(y - p)}`, {fill:'none', stroke:'#f6c25e', 'stroke-width':sw * 3.2, 'stroke-linecap':'round'});
}
function toeExtra(g, e) {
  if (e.type === 'toe-light' && !e.section) {
    const p = e.p ?? 1.8;
    g.rect(e.x, 0, e.w, e.y - p, {fill:'url(#elev-warm)', stroke:'none', opacity:e.opacity ?? .8});
    g.rect(e.x - 3, 0, e.w + 6, .7, {fill:C.warm, stroke:'none', opacity:.85, rx:.35});
    // Profile is hidden behind the front line: drawn dashed.
    g.rect(e.x, e.y - p, e.w, p, {fill:'#fff3d2', 'fill-opacity':.6, stroke:'#b39a68', 'stroke-width':.2, 'stroke-dasharray':'1.2 .8'});
    if (e.label) g.text(e.lx ?? e.x + e.w / 2, e.ly ?? 1.6, e.label, {'text-anchor':e.anchor || 'middle', fill:e.color || C.dim, 'font-size':g.f * (e.size || .58)});
    return true;
  }
  if (e.type === 'toe-light') {
    const p = e.p ?? 1.8, cx = e.x + p / 2, cy = e.y - p / 2, X = v => v, Y = v => g.Y(v);
    g.rect(0, e.y, e.front - (e.board ?? 1.8), e.board ?? 1.8, {fill:C.board, stroke:C.thin, 'stroke-width':.2});
    const pts = toeBeam(cx, cy, e.a1 ?? 10, e.a2 ?? 80, e.reach ?? e.front + 30);
    g.path(`M${pts.map(([x, y]) => `${x} ${Y(y)}`).join('L')}Z`, {fill:'url(#elev-warm)', stroke:'none', opacity:.75});
    g.rect(pts.at(-1)[0], 0, (pts[1][0]) - pts.at(-1)[0], .6, {fill:C.warm, stroke:'none', opacity:.8});
    toeProfile(g, X, Y, e.x, e.y, p, .2);
    return true;
  }
  if (e.type === 'toe-detail') {
    const k = e.k ?? 3, x0 = e.x0, x1 = e.x1, y0 = e.y0 ?? -2.5, y1 = e.y1 ?? 13, fr = e.front, rc = e.recess, uy = e.under ?? 8, p = e.p ?? 1.8, bd = e.board ?? 1.8;
    const X = v => e.x + (v - x0) * k, Y = v => g.Y(e.y + (v - y0) * k), L = e.labels || {}, fs = g.f * (e.size || .56);
    const box = (ax, ay, bx, by, a) => g.path(`M${X(ax)} ${Y(ay)}H${X(bx)}V${Y(by)}H${X(ax)}Z`, a);
    box(x0, y0, x1, y1, {fill:'#fff', stroke:C.thin, 'stroke-width':.3});
    if (L.title) g.text(e.x, e.y + (y1 - y0) * k + fs * .6, L.title, {fill:C.line, 'font-size':fs * 1.1});
    g.path(`M${X(x0)} ${Y(0)}H${X(x1)}`, {stroke:C.line, 'stroke-width':.45});
    box(x0, 0, fr - rc, uy, {fill:e.plinthFill || C.plinth, stroke:C.thin, 'stroke-width':.2});
    box(x0, uy, fr - bd, uy + bd, {fill:C.board, stroke:C.thin, 'stroke-width':.2});
    box(fr - bd, uy + .2, fr, y1, {fill:C.front, stroke:C.line, 'stroke-width':.3});
    const pts = toeBeam(fr - rc + p / 2, uy - p / 2, e.a1 ?? 10, e.a2 ?? 80, x1);
    g.path(`M${pts.map(([x, y]) => `${X(x)} ${Y(y)}`).join('L')}Z`, {fill:'url(#elev-warm)', stroke:'none', opacity:.75});
    // Beam axis at 45° and the seated sightline grazing the front-bottom edge.
    const ax = fr - rc + p / 2, ay = uy - p / 2;
    g.path(`M${X(ax)} ${Y(ay)}L${X(ax + ay)} ${Y(0)}`, {stroke:C.dim, 'stroke-width':.22, 'stroke-dasharray':'.9 .7'});
    if (L.angle) g.text(X(ax + ay * .62) + fs * .35, ay * .38 * k + e.y - y0 * k - fs * .25, L.angle, {fill:C.dim, 'font-size':fs});
    toeProfile(g, X, Y, fr - rc, uy, p, .25);
    if (e.eye) {
      const sl = (e.eye[0] - uy) / e.eye[1], ya = x => uy + (x - fr) * sl, xa = Math.max(fr - rc, fr - uy / sl), xs = Math.min(x1, fr + (y1 - uy) / sl);
      g.path(`M${X(xs)} ${Y(ya(xs))}L${X(xa)} ${Y(ya(xa))}`, {stroke:'#5d7f9a', 'stroke-width':.3, 'stroke-dasharray':'1.6 .9'});
      // Label under the sightline, above the beam (right end of the window).
      if (L.eye) g.text(X(x1) - .8, e.y + (uy - .7 - y0) * k, L.eye, {'text-anchor':'end', fill:'#5d7f9a', 'font-size':fs});
    }
    if (L.led) g.text(X(fr - rc) - .8, e.y + (uy - 2.4 - y0) * k, L.led, {'text-anchor':'end', fill:C.line, 'font-size':fs, 'paint-order':'stroke', stroke:'#fff', 'stroke-width':fs * .25});
    // Recess dimension under the floor line; underside height on the right of the front line.
    const dy = e.y + (-1.2 - y0) * k, s = {stroke:C.dim, 'stroke-width':.22};
    g.line(X(fr - rc), dy, X(fr), dy, s); for (const v of [fr - rc, fr]) g.line(X(v), dy - .9, X(v), dy + .9, s);
    if (L.recess) g.text((X(fr - rc) + X(fr)) / 2, dy - fs * 1.15, L.recess, {'text-anchor':'middle', fill:C.dim, 'font-size':fs});
    const vx = X(fr) + 2.2; g.line(vx, e.y - y0 * k, vx, e.y + (uy - y0) * k, s);
    for (const v of [0, uy]) g.line(vx - .9, e.y + (v - y0) * k, vx + .9, e.y + (v - y0) * k, s);
    g.text(vx + .9, e.y + (uy / 2 - y0) * k - fs * .35, fmt(uy), {fill:C.dim, 'font-size':fs});
    return true;
  }
  return false;
}

function defs() {
  return `<defs><pattern id="elev-hatch" width="2" height="2" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0V2" stroke="#b7beb6" stroke-width=".5"/></pattern><pattern id="elev-wall" width="3" height="3" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0V3" stroke="#a8b1a9" stroke-width=".35"/></pattern><pattern id="elev-paper" width="9" height="7" patternUnits="userSpaceOnUse"><path d="M.6 1.2h2.2M5.2 3.1h2.6M2.1 5.4h1.7M7.3 6.2h1.2" stroke="#cfccc3" stroke-width=".22" stroke-linecap="round"/><circle cx="4.1" cy="1.4" r=".18" fill="#d3d0c8"/><circle cx="8.2" cy="4.6" r=".16" fill="#d3d0c8"/></pattern><pattern id="elev-grain" width="4.6" height="38" patternUnits="userSpaceOnUse"><path d="M.7 0C.9 9 .5 19 .8 38M2.1 0C2.3 12 1.9 25 2.2 38M3.6 0C3.4 8 3.8 22 3.5 38" stroke="#ece8df" stroke-width=".14" fill="none"/></pattern><linearGradient id="elev-warm" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f3c46b" stop-opacity=".9"/><stop offset="1" stop-color="#f3c46b" stop-opacity="0"/></linearGradient></defs>`;
}

function renderFront(elev, view, state) {
  const units = view.units.map(r => ({...r, u:elev.units[r.ref]}));
  const W = view.width ?? Math.max(...units.map(r => r.x + r.u.w)), H = view.height ?? elev.ceiling_cm;
  const detail = view.detail !== false && units.length === 1;
  const labels = view.labels ?? detail;
  const f = view.font ?? Math.max(5.4, W / 24);
  LW = view.lineScale ?? 1;
  const chainUnit = view.chain != null ? units[view.chain] : detail ? units[0] : null;
  // elev.focus = [unitRef…]: the selected object's unit(s) in a run view — tinted, with their own height chain
  // (replacing the view's right/left chain, on the nearer side), width emphasised in hcuts and a w × d × h caption.
  // Several focus units (e.g. a whole counter) act as one span: side, extension edge and caption use the span.
  const fu = units.filter(r => elev.focus?.includes(r.ref)), fr0 = fu[0];
  const fx0 = fr0 && Math.min(...fu.map(r => r.x)), fx1 = fr0 && Math.max(...fu.map(r => r.x + r.u.w));
  const fSide = fr0 && ((fx0 + fx1) / 2 < W / 2 ? 'left' : 'right');
  const rcSpec = fr0 ? (fSide === 'right' ? {ref:fr0.ref} : null) : view.rightChain;
  const lcSpec = fr0 ? (fSide === 'left' ? {ref:fr0.ref} : null) : view.leftChain;
  const rc = rcSpec && units.find(r => r.ref === rcSpec.ref);
  const m = {l: levelMargin(view, f), r: view.marginR != null ? f * view.marginR : chainUnit ? f * 8 : f * 2, t: f * (view.topCuts ? 4.2 : 2.4), b: f * (view.hcuts ? 5.4 : 3.6) + (fr0 ? f * 1.8 : 0)};
  const g = canvas(H, f);
  if (rc) m.r = Math.max(m.r, rightChainWidth(g, rc.u, rcSpec));
  const lc = lcSpec && units.find(r => r.ref === lcSpec.ref);
  if (lc) m.l += rightChainWidth(g, lc.u, lcSpec);
  levels(g, view, -m.l + f * .4, W);
  g.line(-m.l + f * .4, 0, W + m.r - f, 0, {stroke:C.line, 'stroke-width':.6});
  if (!view.noCeiling) {
    g.line(-m.l + f * .4, H, W + m.r - f, H, {stroke:C.thin, 'stroke-width':.3, 'stroke-dasharray':'3 1.6'});
    g.text(rc ? W : W + m.r - f, H + (rc ? f * .5 : .9), view.ceilingLabel || `${T('天花')} ${fmt(H)}`, {'text-anchor':'end', fill:C.thin, 'font-size':f * .72});
  }
  extras(g, view.under, state);
  FL = !(view.frontLabels === false && state !== 'open');
  // view.clip: units cut at the view edges (a run view showing part of a wider unit).
  if (view.clip) { const id = `elev-clip-${esc(view.id)}`; g.out.push(`<clipPath id="${id}"><rect x="0" y="${-f * 4}" width="${W}" height="${H + f * 8}"/></clipPath><g clip-path="url(#${id})">`); }
  for (const r of units) drawUnit(g, r.u, r.x, r.y || 0, state, detail, labels);
  if (view.clip) g.out.push('</g>');
  FL = true;
  extras(g, view.extras, state);
  if (chainUnit) chain(g, chainUnit.u, chainUnit.x, chainUnit.y || 0, Math.max(chainUnit.x + chainUnit.u.w, W) + f * 1.1, detail);
  if (fr0) focusMarks(g, fu, fSide === 'right' ? Math.max(fx1, W) + f * 1.1 : Math.min(fx0, 0) - f * 1.1, fSide === 'right' ? fx1 : fx0);
  if (rc) rightChain(g, rc.u, rc.x, rc.y || 0, Math.max(rc.x + rc.u.w, W) + f * 1.1, rcSpec);
  if (lc) leftChain(g, lc.u, lc.x, lc.y || 0, Math.min(lc.x, 0) - f * 1.1, lcSpec);
  if (detail) { const r = units[0]; hdim(g, r.x, r.x + r.u.w, -f * 1.6, `${fmt(r.u.w)}`, true); }
  for (const r of units) if (r.label) g.text(r.x + r.u.w / 2, -f * 1.6, r.label, {'text-anchor':'middle', fill:C.line, 'font-size':f * .8});
  if (view.hcuts) {
    const cuts = view.hcuts;
    const hit = (a, b) => fu.some(r => Math.abs(r.x - a) < .05 && Math.abs(r.x + r.u.w - b) < .05);
    // view.hcutsFit: drop a segment's label when it would not fit its span (e.g. 0.3 joints in a real cut chain).
    const fits = (w, txt) => !view.hcutsFit || em(txt) * f * .74 <= w + .5;
    for (let i = 0; i < cuts.length - 1; i++) { const w = cuts[i + 1] - cuts[i], txt = fmt(w); hdim(g, cuts[i], cuts[i + 1], -f * 1.6, fits(w, txt) ? txt : '', hit(cuts[i], cuts[i + 1]), hit(cuts[i], cuts[i + 1])); }
    hdim(g, cuts[0], cuts[cuts.length - 1], -f * 3.6, view.totalLabel || fmt(cuts[cuts.length - 1] - cuts[0]), true);
  }
  // view.topCuts: a second width chain above the ceiling line (door widths read at the top of a tall front).
  if (view.topCuts) { const c = view.topCuts; for (let i = 0; i < c.length - 1; i++) hdim(g, c[i], c[i + 1], H + f * 2.2, fmt(c[i + 1] - c[i]), true); }
  if (fr0) {
    const txt = `${T('寬')} ${fmt(fx1 - fx0)} · ${T('深')} ${fmt(Math.max(...fu.map(r => r.u.d)))} · ${T('高')} ${fmt(Math.max(...fu.map(r => r.u.h)))}`, half = em(txt) * f * .85 * .5;
    const cx = Math.min(Math.max((fx0 + fx1) / 2, half), W - half);
    g.text(cx, -f * (view.hcuts ? 5.6 : 3.6), txt, {'text-anchor':'middle', fill:C.dim, 'font-size':f * .85, 'font-weight':600});
  }
  return svg(frameBox(view, H) || [-m.l, -m.t, W + m.l + m.r, H + m.t + m.b], g.out, view.aria || elev.title);
}

// Side section (depth axis horizontal; wall at x=0, room to the right). Pull-outs extend when state=open.
// unit.pullout === 'whole' moves every band above the plinth (and the full-height front) together.
// view.depthLabel overrides the default depth dimension text (cabinet depth), e.g. for a bed platform.
// view.marginL (× font) overrides the left margin (default ≥ 6.2 font for level labels) — e.g. a concept section without levels.
function renderSection(elev, view, state) {
  const u = elev.units[view.ref], B = bands(u), D = u.d, t = u.board ?? 1.8, ext = view.extension ?? 55;
  const whole = u.pullout === 'whole', open = state === 'open';
  const H = view.height ?? elev.ceiling_cm, f = view.font ?? 5.4;
  const top = u.h - (B.find(b => b.kind === 'filler')?.h || 0);
  // Label room: at least view.labelRoom (default 16), widened so the longest tier / drawer label stays inside the drawing.
  const longest = Math.max(0, ...B.filter(b => b.kind === 'tier' || b.kind === 'drawers' || b.kind === 'cabinet' || b.kind === 'rack' || b.kind === 'toprack').map(b => em(b.short || b.label || '')));
  const W = D + ext + Math.max(view.labelRoom ?? 16, longest * f * .74 + 4);
  const m = {l: (view.marginL != null ? f * view.marginL : Math.max(f * 6.2, levelMargin(view, f))) + (view.wallAt ? 4 - view.wallAt : 0), r: view.chain ? f * 6 : f * 2, t: f * 2.4, b: f * 3.6};
  const g = canvas(H, f);
  levels(g, view, -m.l + f * .4, W);
  const wx = view.wallAt ?? 0; // structural wall face; a lining (feature-wall build-up) may sit between it and the cabinet back (x=0)
  g.rect(wx - 4, 0, 4, H, {fill:'url(#elev-wall)', stroke:C.line, 'stroke-width':.4});
  g.line(-m.l + f * .4, 0, W + m.r - f, 0, {stroke:C.line, 'stroke-width':.6});
  if (!view.noCeiling) g.line(-m.l + f * .4, H, W + m.r - f, H, {stroke:C.thin, 'stroke-width':.3, 'stroke-dasharray':'3 1.6'});
  g.rect(0, 0, D, top, {fill:C.interior, stroke:C.line, 'stroke-width':.45});
  extras(g, view.under, state);
  const back = 1, dxAll = whole && open ? ext : 0;
  const firstY = B.find(b => b.kind !== 'plinth')?.y0 ?? 0;
  if (whole) {
    g.rect(back + dxAll, firstY, 1.6, top - firstY - .5, {fill:C.board, stroke:C.thin, 'stroke-width':.2});
  }
  for (const b of B) {
    const y0 = b.y0;
    if (b.kind === 'plinth') { const rc = b.recess ?? 5; g.rect(0, y0, D - rc, b.h, {fill:b.fill || C.plinth, stroke:C.thin, 'stroke-width':.2}); g.rect(D - rc, y0, rc, b.h, {fill:'#fff', stroke:'none'}); }
    else if (b.kind === 'board') {
      // b.depth: board stops short of the front (e.g. behind a door); b.led: LED profile under the front edge, glowing when open.
      const bd = b.depth ?? D;
      g.rect(0, y0, bd, b.h, {fill:C.board, stroke:'none'});
      if (b.led) {
        if (open) g.path(`M${bd - 6} ${g.Y(y0 - .8)}L${bd - 2} ${g.Y(y0 - .8)}L${bd + 4} ${g.Y(y0 - (b.led.glow ?? 26))}L${bd - 14} ${g.Y(y0 - (b.led.glow ?? 26))}Z`, {fill:'#fbe7a1', opacity:.38, stroke:'none'});
        g.rect(bd - 6, y0 - .8, 4, .8, {fill:open ? '#e8b923' : '#c9b98a', stroke:'none', rx:.3});
      }
    }
    else if (b.kind === 'filler') g.rect(0, y0, D, b.h, {fill:'url(#elev-hatch)', stroke:C.thin, 'stroke-width':.2});
    else if (b.kind === 'hang') {
      // Hanging zone seen from the side: rail (b.railX, default mid-depth), hanger and the longest garment face-on (shoulders across the depth).
      const rx = b.railX ?? D / 2, ry = b.rail, gw = b.garments?.width ?? 44, gl = Math.max(...(b.garments?.lens || [90]));
      g.rect(rx - gw / 2, ry - 3.2 - gl, gw, gl - 1.6, {fill:C.garment, stroke:'#9db0a3', 'stroke-width':.25, rx:2.4, opacity:.85});
      g.path(`M${rx - gw / 2 + 1} ${g.Y(ry - 4.4)}L${rx} ${g.Y(ry - 1.4)}L${rx + gw / 2 - 1} ${g.Y(ry - 4.4)}Z`, {fill:'none', stroke:C.itemLine, 'stroke-width':.35, 'stroke-linejoin':'round'});
      g.path(`M${rx} ${g.Y(ry - 1.4)}V${g.Y(ry + .4)}A.9 .9 0 0 0 ${rx - 1.8} ${g.Y(ry + .4)}`, {fill:'none', stroke:C.itemLine, 'stroke-width':.3});
      g.out.push(`<circle cx="${rx}" cy="${g.Y(ry)}" r=".8" fill="#8f9a93"/>`);
      if (b.short) fitLabel(g, rx, ry - 3.2 - gl / 2, gw - 4, gl, b.short, f * .7, {fill:C.thin});
    } else if (b.kind === 'boxes') {
      // Storage boxes from the back (b.depth deep, default 55), one per tier.
      const it = (b.items || [])[0];
      if (it) { const bd = b.boxDepth ?? 55; g.rect(1.8, y0, bd, Math.min(it.h, b.h - .5), {fill:C.box, stroke:C.itemLine, 'stroke-width':.3, rx:.6}); fitLabel(g, 1.8 + bd / 2, y0 + it.h / 2, bd, it.h, it.name, f * .7, {fill:C.line}); }
    } else if (b.kind === 'rack') {
      // Pull-out trouser rack: frame (floor on runners, back post, side rail) with round rods across the width, spaced front-to-back;
      // garments folded over the rods. b.inset = front set back behind a door; b.boxFrom = frame back; b.rods = {n, pitch, d, first}.
      const dx = open ? (view.drawerExtension ?? ext - 5) : 0, ins = b.inset ?? 0, fx = D - ins - 1.8, bx = b.boxFrom ?? back;
      const R = b.rods || {}, n = R.n ?? 7, pitch = R.pitch ?? 7, rd = R.d ?? 1.6, rg = b.runner ?? 1.4;
      const rodC = y0 + b.h - 1 - rd / 2, floor = y0 + rg + 1.6, lens = b.garments?.lens || [50];
      g.rect(bx + dx, y0 + rg, fx - bx, 1.6, {fill:C.board, stroke:C.thin, 'stroke-width':.2});
      g.rect(bx + dx, y0 + rg, 1.6, rodC + rd / 2 - y0 - rg, {fill:C.board, stroke:C.thin, 'stroke-width':.2});
      g.rect(bx + dx, rodC - 1.5, fx - bx, 3, {fill:'none', stroke:C.faint, 'stroke-width':.25, 'stroke-dasharray':'1.4 1'});
      for (let i = 0; i < n; i++) {
        const cx = fx + dx - (R.first ?? 3) - rd / 2 - i * pitch, r = rd / 2 + .5, L = Math.min(lens[i % lens.length], rodC - floor - 1.5);
        g.path(`M${+(cx - r).toFixed(2)} ${+g.Y(rodC - L).toFixed(2)}V${+g.Y(rodC).toFixed(2)}A${r} ${r} 0 0 1 ${+(cx + r).toFixed(2)} ${+g.Y(rodC).toFixed(2)}V${+g.Y(rodC - L + 3).toFixed(2)}`, {fill:'none', stroke:'#a9bfb0', 'stroke-width':1, 'stroke-linecap':'round'});
        g.out.push(`<circle cx="${+cx.toFixed(2)}" cy="${+g.Y(rodC).toFixed(2)}" r="${rd / 2}" fill="${R.color || '#3a3d3b'}"/>`);
      }
      const gv = b.groove ?? 0;
      g.rect(fx + dx, y0 + .2, 1.8, b.h - .4 - gv, {fill:C.front, stroke:C.line, 'stroke-width':.35});
      g.text(D + dx + 1.6, y0 + b.h / 2 - f * .3, b.short || b.label, {fill:C.line, 'font-size':f * .74});
      if (open) hdim(g, D, D + dx, y0 - 5.6, `${T('滿拉')} ${fmt(dx)}`);
    } else if (b.kind === 'toprack') {
      // Top-mounted side-pull trouser rack in section: fixed runner under the board (b.rail.fixed = [x0, x1]), moving profile
      // (b.rail.from, len) with hooks pointing at the viewer (pitch along the depth) and garments folded over each hook.
      const R = b.rail || {}, top = y0 + b.h, dx = open ? (view.drawerExtension ?? ext - 5) : 0, rh = R.h ?? 13;
      const [f0, f1] = R.fixed || [2, 54], x0 = (R.from ?? 8) + dx, len = R.len ?? 46, hy = top - (R.hookAt ?? 12), floor = y0;
      const lens = b.garments?.sideLens || b.garments?.lens || [52], n = R.n ?? 9, pitch = R.pitch ?? 5;
      for (let i = 0; i < n; i++) {
        const cx = x0 + len - (R.first ?? 3) - i * pitch, r = .9, L = Math.min(lens[i % lens.length], hy - floor - 2);
        g.path(`M${+(cx - r).toFixed(2)} ${+g.Y(hy - L).toFixed(2)}V${+g.Y(hy).toFixed(2)}A${r} ${r} 0 0 1 ${+(cx + r).toFixed(2)} ${+g.Y(hy).toFixed(2)}V${+g.Y(hy - L + 3).toFixed(2)}`, {fill:'none', stroke:'#a9bfb0', 'stroke-width':1, 'stroke-linecap':'round'});
        g.out.push(`<circle cx="${+cx.toFixed(2)}" cy="${+g.Y(hy).toFixed(2)}" r=".6" fill="#5b625e"/>`);
      }
      g.rect(x0, hy + .6, len, top - 3.2 - hy - .6, {fill:'#e2e4df', stroke:'#5b625e', 'stroke-width':.3, rx:.4});
      g.rect(f0, top - 3.2, f1 - f0, 3.2, {fill:'#5b625e', stroke:'none'});
      g.rect(x0 + len - 1.2, hy - .6, 1.2, rh - 2.4, {fill:'#5b625e', stroke:'none', rx:.3});
      const lx = Math.max(D, x0 + len) + 1.6;
      g.text(lx, y0 + b.h / 2 - f * .3, b.short || b.label, {fill:C.line, 'font-size':f * .74});
      if (open) hdim(g, D, x0 + len, y0 - 5.6, `${T('滿拉')} ${fmt(dx)}`);
    }
    else if (b.kind === 'tier') {
      const tray = D - back - 3, dx = whole ? dxAll : open ? ext : 0, x = back + dx;
      g.rect(x, y0, tray, 1.6, {fill:C.board, stroke:C.thin, 'stroke-width':.2});
      g.rect(x + tray - 1.2, y0, 1.2, b.lip ?? 4, {fill:C.board, stroke:C.thin, 'stroke-width':.2});
      if (whole) g.rect(x + 2, y0, 1.2, b.lip ?? 4, {fill:C.board, stroke:C.thin, 'stroke-width':.2});
      const solid = open || whole;
      const sty = {fill:solid ? C.item : 'none', stroke:C.itemLine, 'stroke-width':.3, 'stroke-dasharray':solid ? null : '1.4 1'};
      const real = (b.items || []).filter(it => !it.dashed);
      if (view.allItems) {
        let ix = x + tray - 2.5;
        for (const it of real) for (let k = 0; k < (it.repeat || 1); k++) { const d = it.d ?? 8; ix -= d + .8; if (ix < x + 3) break; g.rect(ix, y0 + 1.6, d, Math.min(it.h, b.h - 2), {...sty, rx:Math.min(1.4, d / 3)}); }
      } else if (real.length) {
        // Unknown depth (d null) is drawn dashed at a nominal 35 so it never reads as a measured size.
        const it = real.reduce((a, c) => (c.d ?? 0) > (a.d ?? 0) ? c : a), d = it.d ?? 35;
        g.rect(x + tray - 2.5 - d, y0 + 1.6, d, Math.min(it.h, b.h - 2), {...sty, ...(it.d == null ? {'stroke-dasharray':'1.4 1'} : {}), rx:1.4});
      }
      if (!whole) g.rect(D - 6, y0 + 1.6, 1, 1.2, {fill:C.line, stroke:'none'});
      const lx = (open || whole && open) ? x + tray + 1.2 : D + 1.6;
      if (!whole || open) g.text(lx + (whole ? 2 : 0), y0 + b.h / 2 - f * .3, b.short || b.label, {fill:C.line, 'font-size':f * .74});
      if (!whole && open && b === B.filter(z => z.kind === 'tier').at(-1)) hdim(g, D, D + ext, y0 + b.h + 3.2, `${T('滿拉')} ${fmt(ext)}`);
    } else if (b.kind === 'drawers') {
      // b.boxFrom/boxTo/boxLift/boxH: explicit drawer-box geometry (e.g. a service void behind a short box).
      // b.inset: inner drawer behind a door — front set back by inset; b.groove: top finger groove on classic fronts.
      const dx = open ? (view.drawerExtension ?? ext - 5) : 0, bx = b.boxFrom ?? back, bt = b.boxTo ?? D - 4, ins = b.inset ?? 0;
      g.rect(bx + dx, y0 + (b.boxLift ?? 2), bt - bx, b.boxH ?? b.h - 6, {fill:b.boxH ? '#f3efe6' : 'none', stroke:C.thin, 'stroke-width':.3});
      // b.inner {h, label}: a shallow drawer nested at the top of this drawer box (drawer-in-drawer), moves with it.
      if (b.inner) { const ih = b.inner.h, iy = y0 + (b.boxLift ?? 2) + (b.boxH ?? b.h - 6) - ih - 1; g.rect(bx + dx + 3, iy, bt - bx - 7, ih, {fill:'#fac775', 'fill-opacity':.55, stroke:'#854f0b', 'stroke-width':.35}); if (b.inner.label) g.text(bx + dx + 5, iy + ih / 2 - f * .3, b.inner.label, {fill:'#633806', 'font-size':f * .66}); }
      g.rect(D - ins - 1.8 + dx, y0 + .2, 1.8, b.h - .4 - (FS ? FS.groove ?? 2 : b.groove ?? 0), {fill:C.front, stroke:C.line, 'stroke-width':.35});
      if (!b.noLabel) g.text(D + dx + 1.6, y0 + b.h / 2 - f * .3, b.short || b.label, {fill:C.line, 'font-size':f * .74});
    } else if (b.kind === 'cabinet') {
      // shelves containing 0 = the cabinet's own bottom panel, so the door starts at the band (no overlap below).
      // Slab front style: wall-unit doors (zone bottom ≥ lipAbove) hang `lip` below the carcass as the finger pull.
      // b.grip 'push' (TIP-ON door stacked above a flap): no lip. b.lift = {angle, label}: lift-up flap hinged at the band top.
      const lo = ((b.shelves || []).includes(0) ? 0 : 1.6) + (FS && y0 >= (FS.lipAbove ?? 140) && b.grip !== 'push' ? FS.lip ?? 2 : 0);
      for (const s of b.shelves || []) g.rect(0, y0 + s, D - 2.5, t, {fill:C.board, stroke:'none'});
      if (open && b.lift) liftSection(g, D, y0 + b.h, b.h + lo, b.lift, f);
      else if (open) g.rect(D, y0 - lo, Math.min(ext, u.w / 2), b.h + lo, {fill:'none', stroke:C.thin, 'stroke-width':.3, 'stroke-dasharray':'1.4 1'});
      else g.rect(D - 1.8, y0 - lo, 1.8, b.h + lo, {fill:C.front, stroke:C.line, 'stroke-width':.35});
      g.text(D + 1.6, y0 + b.h / 2 - f * .3, b.short || b.label, {fill:C.line, 'font-size':f * .74});
    }
  }
  if (whole) {
    g.rect(D - 1.8 + dxAll, firstY + .2, 1.8, top - firstY - .4 - (FS ? FS.groove ?? 2 : 0), {fill:C.front, stroke:C.line, 'stroke-width':.4});
    if (open) hdim(g, D, D + ext, top + 3.4, `${T('拉出')} ${fmt(ext)}`);
    else g.text(D + 1.6, firstY + (top - firstY) / 2, u.caption || '', {fill:C.line, 'font-size':f * .74});
  }
  if (!u.noBack) g.rect(0, 0, back, top, {fill:C.board, stroke:'none'});
  extras(g, view.extras, state);
  if (view.chain) chain(g, u, 0, 0, W + f * .6, false);
  // view.depthCuts [0 … D]: depth chain (e.g. rear cable space / drawer / front) above the overall depth.
  const dc = view.depthCuts;
  if (dc) for (let i = 0; i < dc.length - 1; i++) { const w = dc[i + 1] - dc[i]; hdim(g, dc[i], dc[i + 1], -f * 1.6, em(fmt(w)) * f * .74 > w + .5 ? '' : fmt(w)); }
  hdim(g, 0, D, -f * (dc ? 3.4 : 1.6), view.depthLabel || `${fmt(D)}（${T('櫃深')}）`, true);
  if (dc) m.b += f * 1.8;
  return svg(frameBox(view, H) || [-m.l, -m.t, W + m.l + m.r, H + m.t + m.b], g.out, view.aria || elev.title);
}

// Top view (plan) of a hob over its cabinet run (view.kind 'plan-top'). x = cm from the left edge of the run, y = cm from the
// worktop front edge (0, bottom) to the back wall (view.depth, top). view.run [{x, w, label, main}] = cabinets under the worktop
// (main = under-hob cabinet, drawn with its side boards view.board); view.hood {x, w, d} = hood above (dashed);
// view.hob {x, y, w, d, label, cut {x, y, w, d, label}, zones [{shape 'circle' {x, y, r} | 'rect' {x, y, w, h}}],
// bridges [{x, y, w, h}], control {x, y, w, h} | [{x, y, w, h}…] (R164: one strip per slider)} — zone/control coordinates are relative to the hob's front-left corner.
// Dimensions: hob width + side margins to the main cabinet, cabinet cuts, cut-out depth chain (front / cut-out / back) and
// hob depth on the right, cut-out + hood widths above the wall; view.interior adds the main cabinet's clear width.
function renderPlanTop(elev, view) {
  if (!view.hob) return renderPlanGeneric(elev, view);
  const D = view.depth ?? 60, run = view.run, W = Math.max(...run.map(r => r.x + r.w)), f = view.font ?? 5.2, t = view.board ?? 1.8;
  const h = view.hob, c = h.cut, main = run.find(r => r.main), hood = view.hood;
  const m = {l: f * 1.2, r: f * 10.6, t: f * 7.6, b: f * (view.interior ? 7.2 : 5.6)};
  const g = canvas(D, f), sdim = {stroke:C.dim, 'stroke-width':.25};
  const vdim = (x, y0, y1, label, strong) => {
    const s = {stroke:C.dim, 'stroke-width':strong ? .5 : .25};
    g.line(x, y0, x, y1, s); g.line(x - 1.2, y0, x + 1.2, y0, s); g.line(x - 1.2, y1, x + 1.2, y1, s);
    g.text(x + 1.4, (y0 + y1) / 2 - f * .3, label, {fill:C.dim, 'font-size':f * .74, 'font-weight':strong ? 600 : null});
  };
  // Worktop, back wall
  g.rect(-m.l * .6, 0, W + m.l * .6 + 3, D, {fill:C.stone, 'fill-opacity':.45, stroke:'none'});
  g.line(-m.l * .6, 0, W + 3, 0, {stroke:C.line, 'stroke-width':.5});
  g.rect(-m.l * .6, D, W + m.l * .6 + 3, 3.2, {fill:'url(#elev-wall)', stroke:'none'});
  g.line(-m.l * .6, D, W + 3, D, {stroke:C.line, 'stroke-width':.6});
  g.text(-m.l * .6 + 1, D + 3.2 + f * .35, T('後牆'), {fill:C.thin, 'font-size':f * .62});
  // Cabinets below the worktop (faint dashed; main cabinet with its side boards)
  for (const r of run) {
    g.rect(r.x, 0, r.w, D, {fill:'none', stroke:r.main ? C.thin : C.faint, 'stroke-width':r.main ? .3 : .22, 'stroke-dasharray':'1.6 1'});
    if (r.main) for (const x of [r.x, r.x + r.w - t]) g.rect(x, 0, t, D, {fill:C.board, 'fill-opacity':.45, stroke:'none'});
    else if (r.label) fitLabel(g, r.x + r.w / 2, D * .2, r.w, D * .3, r.label, f * .62, {fill:C.thin});
  }
  // Hob: glass, zones, bridge outlines, control strip, cut-out (dashed)
  g.rect(h.x, h.y, h.w, h.d, {fill:'#2e3532', stroke:C.line, 'stroke-width':.4, rx:1.2});
  const zs = {fill:'none', stroke:'#b7c1bc', 'stroke-width':.35};
  for (const b of h.bridges || []) g.rect(h.x + b.x, h.y + b.y, b.w, b.h, {fill:'none', stroke:'#8d9993', 'stroke-width':.25, 'stroke-dasharray':'1.2 .9', rx:1});
  for (const z of h.zones || []) {
    if (z.shape === 'circle') { g.out.push(`<circle cx="${h.x + z.x}" cy="${g.Y(h.y + z.y)}" r="${z.r}" ${attrs(zs)}/>`); g.out.push(`<circle cx="${h.x + z.x}" cy="${g.Y(h.y + z.y)}" r="${+(z.r * .62).toFixed(2)}" ${attrs({...zs, 'stroke-width':.2, 'stroke-opacity':.6})}/>`); }
    else g.rect(h.x + z.x, h.y + z.y, z.w, z.h, {...zs, rx:1.4});
  }
  for (const k of [].concat(h.control || [])) { g.rect(h.x + k.x, h.y + k.y, k.w, k.h, {fill:'#46504c', stroke:'#8d9993', 'stroke-width':.2, rx:.8}); for (let i = 1; i < 6; i++) g.rect(h.x + k.x + k.w * i / 6 - .5, h.y + k.y + k.h / 2 - .5, 1, 1, {fill:'#d9dfdb'}); }
  g.rect(c.x, c.y, c.w, c.d, {fill:'none', stroke:C.warm, 'stroke-width':.4, 'stroke-dasharray':'1.6 1'});
  // Hood above the hob (dashed, against the wall), drawn over everything below it
  if (hood) g.rect(hood.x, D - hood.d, hood.w, hood.d, {fill:'none', stroke:'#a9c2b5', 'stroke-width':.35, 'stroke-dasharray':'2.4 1.4'});
  // Bottom: hob width with side margins to the main cabinet; cabinet cuts; optional cabinet clear width
  const y1 = -f * 1.6, y2 = -f * 3.4, y3 = -f * 5.2;
  const cuts1 = [main.x, h.x, h.x + h.w, main.x + main.w];
  for (let i = 0; i < 3; i++) {
    const w = cuts1[i + 1] - cuts1[i], tight = i !== 1 && em(fmt(w)) * f * .74 > w - 1;
    hdim(g, cuts1[i], cuts1[i + 1], y1, tight ? '' : fmt(w), i === 1, i === 1);
    // Narrow side margin: number sits outside the dimension, away from the hob
    if (tight) g.text(i === 0 ? cuts1[0] - 1 : cuts1[3] + 1, y1 + .9, fmt(w), {'text-anchor':i === 0 ? 'end' : 'start', fill:C.dim, 'font-size':f * .74});
  }
  for (const r of run) hdim(g, r.x, r.x + r.w, y2, r.main ? `${r.label || ''} ${fmt(r.w)}`.trim() : fmt(r.w), r.main);
  if (view.interior) hdim(g, main.x + t, main.x + main.w - t, y3, view.interior);
  for (const x of [h.x, h.x + h.w]) g.line(x, h.y, x, y1 - 1.2, {...sdim, 'stroke-width':.15, 'stroke-dasharray':'1 .8'});
  // Right: cut-out depth chain, hob depth, worktop depth
  const xr = W + f * .9;
  vdim(xr, 0, c.y, fmt(c.y)); vdim(xr, c.y, c.y + c.d, fmt(c.d)); vdim(xr, c.y + c.d, D, fmt(D - c.y - c.d));
  vdim(xr + f * 3.4, h.y, h.y + h.d, fmt(h.d), true);
  vdim(xr + f * 6.4, 0, D, fmt(D));
  g.text(xr + f * 6.4 + 1.4, D / 2 - f * 1.3, T('檯面'), {fill:C.thin, 'font-size':f * .62});
  // Top (above the wall): cut-out width, hood width, hob label
  const yt1 = D + 3.2 + f * 1.4, yt2 = yt1 + f * 1.9;
  hdim(g, c.x, c.x + c.w, yt1, c.label || `${T('開孔')} ${fmt(c.w)} × ${fmt(c.d)}`);
  if (hood) hdim(g, hood.x, hood.x + hood.w, yt2, `${T('排油煙機')} ${fmt(hood.w)}`);
  if (h.label) g.text(W / 2, yt2 + f * 1.7, h.label, {'text-anchor':'middle', fill:C.line, 'font-size':f * .86, 'font-weight':600});
  return svg([-m.l, -m.t, W + m.l + m.r, D + m.t + m.b], g.out, view.aria || elev.title);
}

// Generic top view (view.kind 'plan-top' without view.hob): x along the run, y = cm from the front (0, bottom) to the
// back wall (view.depth, top). Draws view.under / view.extras in plan coordinates, the wall band above, view.hcuts
// (front side, with view.totalLabel) and a right-hand depth chain view.vcuts [0 … depth].
function renderPlanGeneric(elev, view) {
  const D = view.depth ?? 45, W = view.width, f = view.font ?? 5.2;
  // view.openDrop: cm something pulled toward the room in the 'open' state (e.g. a drawer) — front dimensions move down by it.
  const drop = view.stateNames && ST === 'open' ? view.openDrop ?? 0 : 0;
  const m = {l: f * (view.marginL ?? 1.4), r: f * (view.marginR ?? 5), t: f * (view.marginT ?? 3.2), b: f * (view.hcuts ? 5.6 : 2) + drop};
  const g = canvas(D, f);
  g.rect(-m.l * .6, D, W + m.l * .6 + m.r * .5, 3.2, {fill:'url(#elev-wall)', stroke:'none'});
  g.line(-m.l * .6, D, W + m.r * .5, D, {stroke:C.line, 'stroke-width':.6});
  if (view.wallLabel) g.text(W / 2, D + 3.2 + f * .4, view.wallLabel, {'text-anchor':'middle', fill:C.thin, 'font-size':f * .62});
  const st = view.stateNames ? ST : 'closed'; // a plan view with stateNames follows the state toggle (e.g. lid on / off)
  extras(g, view.under, st);
  extras(g, view.extras, st);
  if (view.hcuts) {
    const c = view.hcuts;
    for (let i = 0; i < c.length - 1; i++) { const w = c[i + 1] - c[i]; hdim(g, c[i], c[i + 1], -f * 1.6 - drop, em(fmt(w)) * f * .74 > w + .5 ? '' : fmt(w)); }
    hdim(g, c[0], c[c.length - 1], -f * 3.6 - drop, view.totalLabel || fmt(c[c.length - 1] - c[0]), true, true);
  }
  if (view.vcuts) {
    const x = W + f * .9, s = {stroke:C.dim, 'stroke-width':.25};
    for (let i = 0; i < view.vcuts.length - 1; i++) {
      const y0 = view.vcuts[i], y1 = view.vcuts[i + 1];
      g.line(x, y0, x, y1, s); g.line(x - 1.2, y0, x + 1.2, y0, s); g.line(x - 1.2, y1, x + 1.2, y1, s);
      g.text(x + 1.4, (y0 + y1) / 2 - f * .3, fmt(y1 - y0), {fill:C.dim, 'font-size':f * .7});
    }
  }
  return svg([-m.l, -m.t, W + m.l + m.r, D + m.t + m.b], g.out, view.aria || elev.title);
}

// Lift-up flap in section, opened by `angle` about its top hinge (hx, hy): rotated front, dashed edge path, closed ghost.
function liftSection(g, hx, hy, L, lift, f) {
  const a = (lift.angle ?? 86) * Math.PI / 180, sn = Math.sin(a), cs = Math.cos(a), t = 1.8;
  const P = (dx, dy) => [hx + dx * cs - dy * sn, hy + dx * sn + dy * cs];
  const pts = [P(0, 0), P(0, -L), P(-t, -L), P(-t, 0)].map(([x, y]) => `${+x.toFixed(2)} ${+g.Y(y).toFixed(2)}`);
  g.rect(hx - t, hy - L, t, L, {fill:'none', stroke:C.faint, 'stroke-width':.25, 'stroke-dasharray':'1.4 1'});
  g.path(`M${hx} ${g.Y(hy - L)}A${L} ${L} 0 0 0 ${+(hx + L * sn).toFixed(2)} ${+g.Y(hy - L * cs).toFixed(2)}`, {fill:'none', stroke:C.dim, 'stroke-width':.22, 'stroke-dasharray':'1 .8'});
  g.path(`M${pts.join('L')}Z`, {fill:C.front, stroke:C.line, 'stroke-width':.35});
  if (lift.label) g.text(hx + L * sn + 1.2, hy - L * cs + f * .9, lift.label, {fill:C.dim, 'font-size':f * .62});
}

// view.frame [x0, y0, x1, y1] (cm, floor-up): fixed viewBox, so several views (e.g. sections + end view) share one scale and floor line.
function frameBox(view, H) { const fr = view.frame; return fr ? [fr[0], H - fr[3], fr[2] - fr[0], fr[3] - fr[1]] : null; }
function svg(vb, out, label) {
  return `<svg class="elev-svg" viewBox="${vb.map(v => +v.toFixed(2)).join(' ')}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${esc(label)}" font-family="var(--sans), sans-serif">${defs()}${out.join('')}</svg>`;
}

// view.kind 'svg' (R102): a hand-drawn static view from data (e.g. an isometric) — view.viewBox [x, y, w, h] in plain SVG
// coordinates (y down); view.items [{el 'path'|'rect'|'circle'|'text', when?, label (text only), …SVG attributes}].
function renderSvgView(elev, view, state) {
  const out = [];
  for (const it of view.items || []) {
    if (it.when && it.when !== state) continue;
    const {el, when, label, ...a} = it;
    out.push(el === 'text' ? `<text ${attrs(a)}>${esc(label)}</text>` : `<${el} ${attrs(a)}/>`);
  }
  return svg(view.viewBox, out, view.aria || elev.title || '');
}

function render(elev, viewId, state, translate) {
  T = typeof translate === 'function' ? translate : (s => s);
  LW = 1;
  ST = state;
  // frontStyle: 'slab' (preset) or {style:'slab', gap, lip, groove, lipAbove} overrides; set on the including elevation.
  const fsIn = elev.frontStyle;
  FS = fsIn ? {...FRONT_STYLES.slab, ...(typeof fsIn === 'string' ? FRONT_STYLES[fsIn] : fsIn)} : null;
  const view = elev.views.find(v => v.id === viewId) || elev.views[0];
  return view.kind === 'svg' ? renderSvgView(elev, view, state) : view.kind === 'section' ? renderSection(elev, view, state) : view.kind === 'plan-top' ? renderPlanTop(elev, view) : renderFront(elev, view, state);
}

window.SKGElevation = {render, bands, checkUnit};
})();
