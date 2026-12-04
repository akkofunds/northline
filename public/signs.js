// Canvas drawing for Texas freeway signs (MUTCD-style guide signs, shields,
// speed limits, mile markers) packed into one texture atlas per world chunk.
export const PX = 44; // pixels per metre on the atlas
const GREEN = '#0c6b3a', WHITE = '#f4f6f1', FONT = '"Roboto Condensed","Arial Narrow",Arial,sans-serif';

let measureCtx = null;
function mctx() { if (!measureCtx) measureCtx = (typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(8, 8) : document.createElement('canvas')).getContext('2d'); return measureCtx; }
const textWidth = (text, size, weight = 700) => { const c = mctx(); c.font = `${weight} ${size}px ${FONT}`; return c.measureText(text).width; };

// "I-35E S" -> {kind:'I', num:'35E', dir:'SOUTH'}
export function parseShield(str) {
  const dirs = { N: 'NORTH', S: 'SOUTH', E: 'EAST', W: 'WEST', NORTH: 'NORTH', SOUTH: 'SOUTH', EAST: 'EAST', WEST: 'WEST' };
  let rest = String(str).trim(), dir = '';
  const tail = rest.match(/\s+(N|S|E|W|North|South|East|West|NORTH|SOUTH|EAST|WEST)$/);
  if (tail) { dir = dirs[tail[1].toUpperCase()] || dirs[tail[1]]; rest = rest.slice(0, tail.index); }
  if (/^(PGBT|DNT|Dallas N Tollway)$/.test(rest)) return { kind: 'TOLL', num: rest === 'PGBT' ? 'PGBT' : 'DNT', dir };
  const m = rest.match(/^(I-|US |SH |TX |FM |Spur |Loop )\s*([0-9]+[A-Z]?)$/);
  if (!m) return null;
  const kind = { 'I-': 'I', 'US ': 'US', 'SH ': 'SH', 'TX ': 'SH', 'FM ': 'FM', 'Spur ': 'SPUR', 'Loop ': 'LOOP' }[m[1]];
  return { kind, num: m[2], dir };
}
const shieldWidth = s => s.kind === 'TOLL' ? 2.4 : s.kind === 'I' ? 1.25 + Math.max(0, s.num.length - 2) * .25 : 1.15 + Math.max(0, s.num.length - 3) * .3;

function drawShield(ctx, s, x, y, h) {
  const w = shieldWidth(s) * PX * h / (1.15 * PX) * 1.0;
  ctx.save(); ctx.translate(x, y);
  if (s.kind === 'I') {
    const path = () => { ctx.beginPath(); ctx.moveTo(w * .08, h * .05); ctx.quadraticCurveTo(w * .5, -h * .04, w * .92, h * .05); ctx.lineTo(w, h * .45); ctx.quadraticCurveTo(w * .9, h * .85, w * .5, h); ctx.quadraticCurveTo(w * .1, h * .85, 0, h * .45); ctx.closePath(); };
    path(); ctx.fillStyle = WHITE; ctx.fill();
    ctx.save(); path(); ctx.clip();
    ctx.fillStyle = '#1d4fa3'; ctx.fillRect(w * .06, h * .26, w * .88, h * .7);
    ctx.fillStyle = '#c8222c'; ctx.fillRect(w * .06, h * .06, w * .88, h * .18);
    ctx.restore();
    ctx.fillStyle = WHITE; ctx.font = `700 ${h * .1}px ${FONT}`; ctx.textAlign = 'center'; ctx.fillText('INTERSTATE', w / 2, h * .2);
    ctx.font = `700 ${h * (s.num.length > 2 ? .44 : .52)}px ${FONT}`; ctx.fillText(s.num, w / 2, h * .74);
  } else if (s.kind === 'TOLL') {
    ctx.fillStyle = s.num === 'DNT' ? '#173f8f' : '#1b5c9a'; roundRect(ctx, 0, 0, w, h, h * .12); ctx.fill();
    ctx.strokeStyle = '#f2c12e'; ctx.lineWidth = h * .07; roundRect(ctx, h * .08, h * .08, w - h * .16, h - h * .16, h * .08); ctx.stroke();
    ctx.fillStyle = '#f2c12e'; ctx.font = `700 ${h * .2}px ${FONT}`; ctx.textAlign = 'center'; ctx.fillText('TOLL', w / 2, h * .36);
    ctx.fillStyle = WHITE; ctx.font = `700 ${h * .36}px ${FONT}`; ctx.fillText(s.num, w / 2, h * .76);
  } else {
    ctx.fillStyle = WHITE; ctx.strokeStyle = '#111'; ctx.lineWidth = h * .06;
    if (s.kind === 'US') { ctx.beginPath(); ctx.moveTo(w * .1, 0); ctx.lineTo(w * .9, 0); ctx.quadraticCurveTo(w, h * .5, w * .5, h); ctx.quadraticCurveTo(0, h * .5, w * .1, 0); ctx.closePath(); ctx.fill(); ctx.stroke(); }
    else { ctx.fillRect(0, 0, w, h); ctx.strokeRect(h * .05, h * .05, w - h * .1, h - h * .1); }
    ctx.fillStyle = '#111'; ctx.textAlign = 'center';
    if (s.kind === 'SPUR' || s.kind === 'LOOP' || s.kind === 'FM') { ctx.font = `700 ${h * .2}px ${FONT}`; ctx.fillText(s.kind === 'FM' ? 'FARM ROAD' : s.kind, w / 2, h * .3); }
    ctx.font = `700 ${h * (s.num.length > 3 ? .38 : .5)}px ${FONT}`; ctx.fillText(s.num, w / 2, h * (s.kind === 'SH' || s.kind === 'US' ? .68 : .8));
  }
  ctx.restore();
  return w;
}
function roundRect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
function arrow(ctx, x, y, size, angle, color) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(angle); ctx.fillStyle = color;
  ctx.beginPath(); ctx.moveTo(0, -size * .5); ctx.lineTo(size * .32, -size * .08); ctx.lineTo(size * .11, -size * .08); ctx.lineTo(size * .11, size * .5); ctx.lineTo(-size * .11, size * .5); ctx.lineTo(-size * .11, -size * .08); ctx.lineTo(-size * .32, -size * .08); ctx.closePath(); ctx.fill();
  ctx.restore();
}

// ---- Layout: every sign kind returns {w, h} in metres and a draw(ctx, x, y). ----
export function layoutSign(spec) {
  if (spec.kind === 'guide') return layoutGuide(spec);
  if (spec.kind === 'gore') {
    const label = spec.num ? 'EXIT ' + spec.num : 'EXIT';
    const w = Math.max(2.4, textWidth(label, .55 * PX) / PX + 1.0), h = 1.9;
    return { w, h, draw(ctx, x, y) { panel(ctx, x, y, w, h); ctx.fillStyle = WHITE; ctx.font = `700 ${.55 * PX}px ${FONT}`; ctx.textAlign = 'center'; ctx.fillText(label, x + w * PX / 2, y + .72 * PX); arrow(ctx, x + w * PX / 2, y + 1.32 * PX, .8 * PX, Math.PI / 4, WHITE); } };
  }
  if (spec.kind === 'street') {
    const w = Math.max(3, textWidth(spec.text, .5 * PX) / PX + .8), h = .9;
    return { w, h, draw(ctx, x, y) { panel(ctx, x, y, w, h, .06); ctx.fillStyle = WHITE; ctx.font = `700 ${.5 * PX}px ${FONT}`; ctx.textAlign = 'center'; ctx.fillText(spec.text, x + w * PX / 2, y + .63 * PX); } };
  }
  if (spec.kind === 'speed') {
    const w = 1.5, h = 1.9;
    return { w, h, draw(ctx, x, y) { ctx.fillStyle = WHITE; ctx.fillRect(x, y, w * PX, h * PX); ctx.strokeStyle = '#111'; ctx.lineWidth = 3; ctx.strokeRect(x + 4, y + 4, w * PX - 8, h * PX - 8); ctx.fillStyle = '#111'; ctx.textAlign = 'center'; ctx.font = `700 ${.3 * PX}px ${FONT}`; ctx.fillText('SPEED', x + w * PX / 2, y + .45 * PX); ctx.fillText('LIMIT', x + w * PX / 2, y + .8 * PX); ctx.font = `700 ${.8 * PX}px ${FONT}`; ctx.fillText(String(spec.mph), x + w * PX / 2, y + 1.65 * PX); } };
  }
  if (spec.kind === 'mile') {
    const w = .6, h = 1.5;
    return { w, h, draw(ctx, x, y) { panel(ctx, x, y, w, h, .03); ctx.fillStyle = WHITE; ctx.textAlign = 'center'; ctx.font = `700 ${.15 * PX}px ${FONT}`; ctx.fillText('MILE', x + w * PX / 2, y + .3 * PX); ctx.font = `700 ${.3 * PX}px ${FONT}`; ctx.fillText(String(spec.mile), x + w * PX / 2, y + .75 * PX); } };
  }
  if (spec.kind === 'route') {
    const sh = parseShield(spec.shield) || { kind: 'TOLL', num: 'PGBT', dir: '' };
    const w = shieldWidth(sh) + .6, h = 2.3;
    return { w, h, draw(ctx, x, y) { ctx.fillStyle = '#fff'; ctx.fillRect(x, y, w * PX, h * PX); ctx.fillStyle = '#111'; ctx.font = `700 ${.36 * PX}px ${FONT}`; ctx.textAlign = 'center'; ctx.fillText(spec.cardinal, x + w * PX / 2, y + .45 * PX); drawShield(ctx, sh, x + .3 * PX, y + .65 * PX, 1.5 * PX); } };
  }
  if (spec.kind === 'city') {
    const w = Math.max(3.4, textWidth(spec.text.toUpperCase(), .45 * PX) / PX + 1), h = 1.6;
    return { w, h, draw(ctx, x, y) { panel(ctx, x, y, w, h); ctx.fillStyle = WHITE; ctx.textAlign = 'center'; ctx.font = `700 ${.45 * PX}px ${FONT}`; ctx.fillText(spec.text.toUpperCase(), x + w * PX / 2, y + .7 * PX); ctx.font = `700 ${.3 * PX}px ${FONT}`; ctx.fillText('CITY LIMIT', x + w * PX / 2, y + 1.25 * PX); } };
  }
  if (spec.kind === 'distance') {
    const rows = spec.rows, w = Math.max(6, ...rows.map(r => textWidth(r[0], .5 * PX) / PX + 2.6)), h = .5 + rows.length * .85;
    return { w, h, draw(ctx, x, y) { panel(ctx, x, y, w, h); ctx.fillStyle = WHITE; ctx.font = `700 ${.5 * PX}px ${FONT}`; rows.forEach((r, i) => { ctx.textAlign = 'left'; ctx.fillText(r[0], x + .45 * PX, y + (.85 + i * .85) * PX); ctx.textAlign = 'right'; ctx.fillText(String(r[1]), x + (w - .45) * PX, y + (.85 + i * .85) * PX); }); } };
  }
  if (spec.kind === 'board') {
    const w = 14, h = 4.5;
    return { w, h, draw(ctx, x, y) { ctx.fillStyle = spec.bg; ctx.fillRect(x, y, w * PX, h * PX); ctx.fillStyle = spec.fg; ctx.textAlign = 'center'; ctx.font = `800 ${1.25 * PX}px ${FONT}`; ctx.fillText(spec.a, x + w * PX / 2, y + 1.9 * PX); ctx.font = `600 ${.7 * PX}px ${FONT}`; ctx.fillText(spec.b, x + w * PX / 2, y + 3.25 * PX); } };
  }
  if (spec.kind === 'meet') {
    const w = 9, h = 3.2;
    return { w, h, draw(ctx, x, y) { const g = ctx.createLinearGradient(x, y, x + w * PX, y); g.addColorStop(0, '#16121c'); g.addColorStop(1, '#2a1530'); ctx.fillStyle = g; ctx.fillRect(x, y, w * PX, h * PX); ctx.strokeStyle = '#ff3d6e'; ctx.lineWidth = 6; ctx.strokeRect(x + 8, y + 8, w * PX - 16, h * PX - 16); ctx.fillStyle = '#ffe9f0'; ctx.textAlign = 'center'; ctx.font = `800 ${1.05 * PX}px ${FONT}`; ctx.fillText('SACHSE MEET', x + w * PX / 2, y + 1.45 * PX); ctx.fillStyle = '#5ee6ff'; ctx.font = `600 ${.5 * PX}px ${FONT}`; ctx.fillText('CARS · COFFEE · LATE NIGHTS', x + w * PX / 2, y + 2.35 * PX); } };
  }
  throw new Error('Unknown sign ' + spec.kind);
}
function panel(ctx, x, y, w, h, border = .1) {
  ctx.fillStyle = GREEN; roundRect(ctx, x, y, w * PX, h * PX, .18 * PX); ctx.fill();
  ctx.strokeStyle = WHITE; ctx.lineWidth = Math.max(2, border * PX * .6); roundRect(ctx, x + border * PX * .6, y + border * PX * .6, w * PX - border * PX * 1.2, h * PX - border * PX * 1.2, .14 * PX); ctx.stroke();
}
function layoutGuide(spec) {
  const shields = spec.shields.map(parseShield).filter(Boolean);
  const streets = spec.streets.slice(0, 2);
  const tab = spec.tab ? { w: textWidth(spec.tab, .5 * PX) / PX + .9, h: .85 } : null;
  const shieldRow = shields.length ? 1.45 : 0;
  const shieldW = shields.reduce((t, s) => t + shieldWidth(s) + (s.dir ? textWidth(s.dir, .42 * PX) / PX + .25 : 0) + .4, 0);
  const streetW = Math.max(0, ...streets.map(t => textWidth(t, .62 * PX) / PX));
  const bottom = spec.bottom ? (spec.exitOnly ? .95 : .8) : 0;
  const w = Math.min(13, Math.max(6.2, shieldW + 1.2, streetW + 1.4, spec.exitOnly ? 6.8 : 0));
  const body = .35 + shieldRow + streets.length * .92 + bottom + .3;
  const h = (tab ? tab.h : 0) + body;
  return {
    w, h,
    draw(ctx, x, y) {
      let top = y;
      if (tab) { const tx = x + (w - tab.w) * PX; panel(ctx, tx, y, tab.w, tab.h + .2, .07); ctx.fillStyle = WHITE; ctx.font = `700 ${.5 * PX}px ${FONT}`; ctx.textAlign = 'center'; ctx.fillText(spec.tab, tx + tab.w * PX / 2, y + .63 * PX); top += tab.h * PX; }
      panel(ctx, x, top, w, body);
      let cy = top + .35 * PX;
      if (shields.length) {
        let sx = x + (w - shieldW + .4) * PX / 2;
        for (const s of shields) { sx += drawShield(ctx, s, sx, cy, 1.15 * PX) + .15 * PX; if (s.dir) { ctx.fillStyle = WHITE; ctx.font = `700 ${.42 * PX}px ${FONT}`; ctx.textAlign = 'left'; ctx.fillText(s.dir, sx, cy + .75 * PX); sx += textWidth(s.dir, .42 * PX) + .1 * PX; } sx += .25 * PX; }
        cy += shieldRow * PX;
      }
      ctx.fillStyle = WHITE; ctx.textAlign = 'center'; ctx.font = `700 ${.62 * PX}px ${FONT}`;
      for (const t of streets) { ctx.fillText(t, x + w * PX / 2, cy + .62 * PX); cy += .92 * PX; }
      if (spec.bottom) {
        if (spec.exitOnly) {
          const bh = .78 * PX, by = top + (body - .2) * PX - bh;
          ctx.fillStyle = '#f5c518'; ctx.fillRect(x + .5 * PX, by, (w - 1) * PX, bh);
          ctx.fillStyle = '#111'; ctx.font = `800 ${.5 * PX}px ${FONT}`; ctx.fillText('EXIT ONLY', x + w * PX / 2, by + .58 * PX);
          arrow(ctx, x + 1.2 * PX, by + bh / 2, .62 * PX, Math.PI, '#111'); arrow(ctx, x + (w - 1.2) * PX, by + bh / 2, .62 * PX, Math.PI, '#111');
        } else { ctx.font = `700 ${.55 * PX}px ${FONT}`; ctx.fillText(spec.bottom, x + w * PX / 2, cy + .62 * PX); }
      }
    }
  };
}

// Shelf-pack laid-out signs into a canvas of the given width; returns pixel
// rects (null when a sign does not fit) and the height actually used.
export function packSigns(layouts, width = 1024, maxHeight = 1024) {
  const pad = 4; let x = pad, y = pad, row = 0, used = 0;
  const placed = [];
  for (const l of layouts) {
    const w = Math.ceil(l.w * PX), h = Math.ceil(l.h * PX);
    if (w + pad * 2 > width) { placed.push(null); continue; }
    if (x + w + pad > width) { x = pad; y += row + pad; row = 0; }
    if (y + h + pad > maxHeight) { placed.push(null); continue; }
    placed.push({ x, y, w, h });
    x += w + pad; row = Math.max(row, h); used = Math.max(used, y + h + pad);
  }
  return { placed, height: used };
}
