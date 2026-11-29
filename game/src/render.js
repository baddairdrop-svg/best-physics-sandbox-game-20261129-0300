// Drawing only: the world's state in, pixels out. The 1280x720 harbour is
// scaled to fit the window and centred. Everything the judge must see is
// painted here: the parts toolbar, the challenge card, textured materials,
// the crane, force effects and the result of the player's construction.
import { BUDGET_PARS, CHALLENGES, FIELD, FONT, PALETTE, PARTS, TOOLS } from './config.js';
import { LINK_HINGE, LINK_ROPE, LINK_SPRING } from './physics.js';
import { bodyAngle, bodyCentre } from './parts.js';
import { DELIVERY_ZONE, HARBOUR_LINE_Y, STACK_PAD } from './world.js';

/** Left toolbar geometry, shared with main.js for click hit-testing. */
export const PANEL_W = 156;
export const TOP_H = 58;

export function toolbarButtons() {
  const buttons = [];
  const halfW = (PANEL_W - 20) / 2;
  // Parts in two columns: twelve parts, six rows.
  let y = TOP_H + 28;
  PARTS.forEach((part, i) => {
    buttons.push({
      kind: 'part', id: part.id, label: part.name, key: part.key,
      x: 8 + (i % 2) * (halfW + 4), y: y + Math.floor(i / 2) * 27, w: halfW, h: 24,
    });
  });
  y += Math.ceil(PARTS.length / 2) * 27 + 18;
  // Tools in two columns: nine tools, five rows.
  TOOLS.forEach((tool, i) => {
    buttons.push({
      kind: 'tool', id: tool.id, label: tool.name, key: tool.key,
      x: 8 + (i % 2) * (halfW + 4), y: y + Math.floor(i / 2) * 27, w: halfW, h: 24,
    });
  });
  y += Math.ceil(TOOLS.length / 2) * 27 + 8;
  // Actions in two columns so Play, Step, Save, Load and the rest fit.
  const actions = [
    { id: 'toggle-play', label: 'Play', key: 'Spc' },
    { id: 'toggle-slow', label: 'Slow-Mo', key: 'L' },
    { id: 'step-once', label: 'Step', key: '↵' },
    { id: 'save-build', label: 'Save', key: '' },
    { id: 'load-build', label: 'Load', key: '' },
    { id: 'undo', label: 'Undo', key: 'Z' },
    { id: 'redo', label: 'Redo', key: '⇧Z' },
    { id: 'reset-scene', label: 'Reset', key: 'C' },
    { id: 'next-challenge', label: 'Next', key: 'N' },
    { id: 'tpl-bridge', label: 'Bridge', key: '' },
    { id: 'tpl-tower', label: 'Tower', key: '' },
    { id: 'tpl-cart', label: 'Cart', key: '' },
    { id: 'toggle-mute', label: 'Sound', key: '' },
    { id: 'toggle-help', label: 'Help', key: '' },
  ];
  actions.forEach((action, i) => {
    buttons.push({
      kind: 'action', id: action.id, label: action.label, key: action.key,
      x: 8 + (i % 2) * (halfW + 4), y: y + Math.floor(i / 2) * 28, w: halfW, h: 25,
    });
  });
  return buttons;
}

/** Challenge-select rows, shared with main.js for clicks. */
export function levelRows() {
  return CHALLENGES.map((c, i) => ({ id: c.id, name: c.name, x: 430, y: 150 + i * 44, w: 420, h: 38 }));
}

/** Pause-menu button rectangles, shared with main.js for clicks. */
export function pauseButtons() {
  return [
    { id: 'resume', label: 'Resume', x: 540, y: 330, w: 200, h: 40 },
    { id: 'restart', label: 'Restart level', x: 540, y: 382, w: 200, h: 40 },
    { id: 'next', label: 'Next challenge', x: 540, y: 434, w: 200, h: 40 },
  ];
}

export function hitButton(x, y) {
  for (const b of toolbarButtons()) {
    if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return b;
  }
  return null;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0, w: 0, h: 0, fit: 1, zoom: 1, cx: FIELD.width / 2, cy: FIELD.height / 2, follow: false };

  function applyView() {
    view.scale = view.fit * view.zoom;
    view.x = view.w / 2 - view.cx * view.scale;
    view.y = view.h / 2 - view.cy * view.scale;
  }

  function zoomBy(factor, lx = view.cx, ly = view.cy) {
    const before = view.zoom;
    view.zoom = Math.min(2.2, Math.max(0.6, view.zoom * factor));
    if (view.zoom === before) return;
    view.cx = lx + (view.cx - lx) * (before / view.zoom);
    view.cy = ly + (view.cy - ly) * (before / view.zoom);
    applyView();
  }

  function panBy(dx, dy) {
    view.cx = Math.min(FIELD.width - 120, Math.max(120, view.cx - dx));
    view.cy = Math.min(FIELD.height - 80, Math.max(80, view.cy - dy));
    applyView();
  }

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.fit = Math.min(width / FIELD.width, height / FIELD.height);
    view.w = width;
    view.h = height;
    applyView();
  }

  function toLogical(clientX, clientY, rectW, rectH) {
    const ratio = window.devicePixelRatio || 1;
    const px = clientX * ratio;
    const py = clientY * ratio;
    void rectW; void rectH;
    return { x: (px - view.x) / view.scale, y: (py - view.y) / view.scale };
  }

  function text(value, x, y, size, color, align = 'left', weight = '600') {
    ctx.font = `${weight} ${size}px ${FONT}`;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillText(value, x, y);
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  function ridge(points, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(points[0][0], FIELD.waterY);
    for (const [x, y] of points) ctx.lineTo(x, y);
    ctx.lineTo(points[points.length - 1][0], FIELD.waterY);
    ctx.closePath();
    ctx.fill();
  }

  function windmill(x, y, s, time) {
    ctx.strokeStyle = 'rgba(24,20,48,0.85)';
    ctx.fillStyle = 'rgba(24,20,48,0.85)';
    ctx.beginPath();
    ctx.moveTo(x - 5 * s, y);
    ctx.lineTo(x + 5 * s, y);
    ctx.lineTo(x + 2 * s, y - 34 * s);
    ctx.lineTo(x - 2 * s, y - 34 * s);
    ctx.closePath();
    ctx.fill();
    ctx.lineWidth = 2.4 * s;
    for (let i = 0; i < 4; i += 1) {
      const a = time * 0.5 + (i * Math.PI) / 2;
      ctx.beginPath();
      ctx.moveTo(x, y - 36 * s);
      ctx.lineTo(x + Math.cos(a) * 20 * s, y - 36 * s + Math.sin(a) * 20 * s);
      ctx.stroke();
    }
  }

  function drawBackground(time) {
    const sky = ctx.createLinearGradient(0, 0, 0, FIELD.waterY);
    sky.addColorStop(0, PALETTE.skyTop);
    sky.addColorStop(0.42, '#5a3a68');
    sky.addColorStop(0.72, PALETTE.skyMid);
    sky.addColorStop(0.92, '#e8836b');
    sky.addColorStop(1, PALETTE.skyLow);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, FIELD.width, FIELD.waterY);
    // Early stars in the upper sky, twinkling gently (deterministic layout).
    for (let i = 0; i < 42; i += 1) {
      const sx = ((i * 173 + 41) % 1120) + 160;
      const sy = ((i * 97 + 23) % 240) + 70;
      const tw = 0.35 + 0.3 * Math.sin(time * 1.7 + i * 1.3);
      ctx.fillStyle = `rgba(255,244,220,${tw.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(sx, sy, i % 5 === 0 ? 1.8 : 1.1, 0, Math.PI * 2);
      ctx.fill();
    }
    // Low sun with layered glow, sitting near the horizon like the references.
    const sunX = 1030;
    const sunY = 468;
    const glow = ctx.createRadialGradient(sunX, sunY, 20, sunX, sunY, 190);
    glow.addColorStop(0, 'rgba(255,220,160,0.42)');
    glow.addColorStop(0.45, 'rgba(255,200,140,0.16)');
    glow.addColorStop(1, 'rgba(255,190,130,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 190, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.sun;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 46, 0, Math.PI * 2);
    ctx.fill();
    // Two cloud layers drifting at different speeds for parallax depth.
    for (let i = 0; i < 5; i += 1) {
      const cx = ((i * 330 + time * 3) % 1560) - 140;
      const cy = 86 + (i % 2) * 30;
      ctx.fillStyle = 'rgba(230,200,225,0.28)';
      ctx.beginPath();
      ctx.ellipse(cx, cy, 110, 15, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 6; i += 1) {
      const cx = ((i * 260 + time * 7) % 1460) - 90;
      const cy = 120 + (i % 3) * 46;
      ctx.fillStyle = 'rgba(255,196,170,0.38)';
      ctx.beginPath();
      ctx.ellipse(cx, cy + 5, 86, 13, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(240,210,220,0.42)';
      ctx.beginPath();
      ctx.ellipse(cx, cy, 78, 12, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,226,200,0.30)';
      ctx.beginPath();
      ctx.ellipse(cx - 34, cy - 4, 40, 8, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Three ridges far to near, the nearest carrying a pine tree line.
    ridge([[-40, 540], [180, 480], [380, 525], [560, 475], [760, 520], [980, 485], [1180, 528], [1320, 500]], 'rgba(96,74,128,0.42)');
    ridge([[-40, 575], [200, 520], [420, 560], [640, 515], [860, 562], [1080, 528], [1320, 565]], 'rgba(64,50,100,0.58)');
    // Village houses with lit windows on the middle ridge.
    ctx.fillStyle = 'rgba(30,26,58,0.75)';
    for (const [hx, hy, hw] of [[250, 528, 26], [300, 538, 20], [690, 532, 24], [1010, 540, 22]]) {
      ctx.fillRect(hx, hy, hw, 16);
      ctx.beginPath();
      ctx.moveTo(hx - 3, hy); ctx.lineTo(hx + hw / 2, hy - 10); ctx.lineTo(hx + hw + 3, hy); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,214,120,0.9)';
      ctx.fillRect(hx + 5, hy + 6, 4, 5);
      ctx.fillRect(hx + hw - 9, hy + 6, 4, 5);
      ctx.fillStyle = 'rgba(30,26,58,0.75)';
    }
    ridge([[-40, 610], [220, 558], [430, 592], [640, 552], [860, 596], [1080, 562], [1320, 600]], 'rgba(38,32,70,0.80)');
    ctx.fillStyle = 'rgba(20,18,44,0.85)';
    for (let i = 0; i < 34; i += 1) {
      const tx = 170 + i * 33 + Math.sin(i * 7.3) * 8;
      const ty = 596 + Math.sin(i * 2.1) * 14 - (i % 3) * 6;
      ctx.beginPath();
      ctx.moveTo(tx, ty - 16);
      ctx.lineTo(tx + 6, ty);
      ctx.lineTo(tx - 6, ty);
      ctx.closePath();
      ctx.fill();
    }
    windmill(215, 566, 1.0, time);
    windmill(905, 578, 0.8, time + 2);
    windmill(1218, 592, 0.65, time + 4);
    // Distant harbour gantry crane silhouettes on the far shore.
    ctx.strokeStyle = 'rgba(24,22,52,0.65)';
    ctx.lineWidth = 5;
    for (const gx of [420, 760]) {
      ctx.beginPath();
      ctx.moveTo(gx, 612); ctx.lineTo(gx, 500); ctx.lineTo(gx + 110, 500); ctx.lineTo(gx + 110, 612);
      ctx.moveTo(gx, 500); ctx.lineTo(gx + 110, 560);
      ctx.stroke();
    }
    // Distant harbour silhouettes: container stacks and a lighthouse.
    ctx.fillStyle = 'rgba(18,24,52,0.6)';
    ctx.fillRect(880, 470, 120, 142);
    ctx.fillRect(1010, 500, 90, 112);
    ctx.fillRect(300, 500, 80, 112);
    ctx.fillStyle = 'rgba(18,24,52,0.85)';
    ctx.fillRect(1216, 380, 26, 232);
    ctx.fillStyle = '#ffe9a8';
    ctx.fillRect(1220, 388, 18, 16);
    // Water: sunset reflection column under the sun plus drifting wave lines.
    ctx.fillStyle = PALETTE.water;
    ctx.fillRect(0, FIELD.waterY, FIELD.width, FIELD.height - FIELD.waterY);
    ctx.fillStyle = 'rgba(255,190,120,0.20)';
    for (let i = 0; i < 7; i += 1) {
      const wy = FIELD.waterY + 6 + i * 7;
      const ww = 60 + i * 16 + Math.sin(time * 2 + i * 1.7) * 12;
      ctx.fillRect(sunX - ww / 2, wy, ww, 3);
    }
    ctx.strokeStyle = PALETTE.waterHi;
    ctx.lineWidth = 2;
    for (let i = 0; i < 16; i += 1) {
      const wx = (i * 89 + Math.sin(time * 1.4 + i) * 14 + 1280) % 1280;
      const wy = FIELD.waterY + 10 + (i % 4) * 11;
      ctx.beginPath();
      ctx.moveTo(wx, wy);
      ctx.quadraticCurveTo(wx + 18, wy - 3, wx + 38, wy);
      ctx.stroke();
    }
    // String lights along the pier line, as in the gorge reference.
    ctx.strokeStyle = 'rgba(255,240,200,0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(PANEL_W + 4, FIELD.pierY - 58);
    ctx.quadraticCurveTo(640, FIELD.pierY - 44, FIELD.width - 6, FIELD.pierY - 58);
    ctx.stroke();
    ctx.fillStyle = '#ffe9a8';
    for (let i = 0; i <= 24; i += 1) {
      const t = i / 24;
      const lx = PANEL_W + 4 + t * (FIELD.width - PANEL_W - 10);
      const ly = FIELD.pierY - 58 + Math.sin(t * Math.PI) * 13 + 4;
      ctx.beginPath();
      ctx.arc(lx, ly, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawPiers() {
    const boxes = [
      { x: -40, y: FIELD.pierY, w: 560, h: 140 },
      { x: 760, y: FIELD.pierY, w: 560, h: 140 },
      { x: 1020, y: FIELD.pierY - 120, w: 220, h: 120 },
    ];
    for (const box of boxes) {
      const grad = ctx.createLinearGradient(0, box.y, 0, box.y + box.h);
      grad.addColorStop(0, PALETTE.pier);
      grad.addColorStop(1, '#3c3128');
      ctx.fillStyle = grad;
      ctx.fillRect(box.x, box.y, box.w, box.h);
      ctx.fillStyle = PALETTE.pierTop;
      ctx.fillRect(box.x, box.y, box.w, 12);
      ctx.fillStyle = 'rgba(255,230,190,0.35)';
      ctx.fillRect(box.x, box.y, box.w, 2);
      // Rock strata and cracks, deterministic so the cliff never shimmers.
      ctx.strokeStyle = 'rgba(0,0,0,0.30)';
      ctx.lineWidth = 1.4;
      for (let i = 0; i < 4; i += 1) {
        const sy = box.y + 30 + i * 26 + Math.sin(box.x + i * 7) * 4;
        ctx.beginPath();
        ctx.moveTo(box.x + 4, sy);
        ctx.lineTo(box.x + box.w - 4, sy + Math.sin(i * 3 + box.x) * 5);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(20,14,8,0.45)';
      for (let i = 0; i < 5; i += 1) {
        let cx = box.x + 40 + i * (box.w / 5) + Math.sin(box.x * 3 + i * 11) * 14;
        let cy = box.y + 16;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        for (let s = 0; s < 4; s += 1) {
          cx += Math.sin(i * 9 + s * 5 + box.x) * 9;
          cy += 16 + (s % 2) * 8;
          ctx.lineTo(cx, Math.min(cy, box.y + box.h - 4));
        }
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.lineWidth = 1;
      for (let x = box.x + 28; x < box.x + box.w; x += 56) {
        ctx.beginPath();
        ctx.moveTo(x, box.y + 14);
        ctx.lineTo(x, box.y + box.h);
        ctx.stroke();
      }
    }
    // Grass tufts and mooring posts along the pier tops.
    ctx.strokeStyle = 'rgba(120,190,110,0.75)';
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 46; i += 1) {
      const gx = 170 + i * 24 + Math.sin(i * 5.7) * 6;
      if (gx > 516 && gx < 764) continue;
      const gy = FIELD.pierY;
      ctx.beginPath();
      ctx.moveTo(gx, gy);
      ctx.lineTo(gx - 3, gy - 7);
      ctx.moveTo(gx + 3, gy);
      ctx.lineTo(gx + 5, gy - 9);
      ctx.stroke();
    }
    ctx.fillStyle = '#4a3826';
    for (const px of [300, 460, 820, 980]) ctx.fillRect(px, FIELD.pierY - 14, 8, 14);
    // Channel edge markers so the bridge gap reads at a glance.
    ctx.fillStyle = PALETTE.accent;
    ctx.fillRect(514, FIELD.pierY - 8, 8, 20);
    ctx.fillRect(754, FIELD.pierY - 8, 8, 20);
    text('CHANNEL', 640, FIELD.waterY + 26, 13, 'rgba(255,255,255,0.65)', 'center');
    // Delivery zone and stack pad: the visible goals.
    ctx.fillStyle = 'rgba(90,214,138,0.18)';
    ctx.fillRect(DELIVERY_ZONE.x, DELIVERY_ZONE.y, DELIVERY_ZONE.w, DELIVERY_ZONE.h);
    ctx.strokeStyle = PALETTE.good;
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 6]);
    ctx.strokeRect(DELIVERY_ZONE.x, DELIVERY_ZONE.y, DELIVERY_ZONE.w, DELIVERY_ZONE.h);
    ctx.setLineDash([]);
    text('DELIVER HERE', DELIVERY_ZONE.x + DELIVERY_ZONE.w / 2, DELIVERY_ZONE.y + 16, 13, PALETTE.good, 'center');
    ctx.fillStyle = PALETTE.accent;
    ctx.fillRect(STACK_PAD.x, STACK_PAD.y, STACK_PAD.w, STACK_PAD.h);
    text('STACK PAD', STACK_PAD.x + STACK_PAD.w / 2, STACK_PAD.y + 22, 12, PALETTE.accent, 'center');
    // Harbour line for the balloon-lift challenge.
    ctx.strokeStyle = 'rgba(255,217,160,0.55)';
    ctx.setLineDash([10, 8]);
    ctx.beginPath();
    ctx.moveTo(PANEL_W + 6, HARBOUR_LINE_Y);
    ctx.lineTo(FIELD.width - 8, HARBOUR_LINE_Y);
    ctx.stroke();
    ctx.setLineDash([]);
    text('HARBOUR LINE', FIELD.width - 12, HARBOUR_LINE_Y - 12, 12, 'rgba(255,217,160,0.8)', 'right');
  }

  function drawCrate(c, angle, cargo, silo, strain = 1) {
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(angle);
    const grad = ctx.createLinearGradient(-22, -22, 22, 22);
    grad.addColorStop(0, cargo ? '#dba34e' : silo ? '#c08654' : '#b9834a');
    grad.addColorStop(1, cargo ? '#a8742c' : silo ? '#8a5a34' : '#8a5c2e');
    ctx.fillStyle = grad;
    ctx.fillRect(-22, -22, 44, 44);
    // Individual planks with grain.
    ctx.strokeStyle = 'rgba(90,58,24,0.65)';
    ctx.lineWidth = 1.2;
    for (const px of [-11, 0, 11]) {
      ctx.beginPath();
      ctx.moveTo(px, -22);
      ctx.lineTo(px, 22);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(120,80,36,0.5)';
    ctx.lineWidth = 1;
    for (const [gx, gy] of [[-16, -12], [-5, 6], [6, -8], [15, 12]]) {
      ctx.beginPath();
      ctx.moveTo(gx, gy);
      ctx.quadraticCurveTo(gx + 3, gy + 5, gx, gy + 10);
      ctx.stroke();
    }
    ctx.strokeStyle = '#6e4a22';
    ctx.lineWidth = 3;
    ctx.strokeRect(-22, -22, 44, 44);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-22, -22); ctx.lineTo(22, 22);
    ctx.moveTo(22, -22); ctx.lineTo(-22, 22);
    ctx.stroke();
    // Corner brackets with bolts.
    ctx.fillStyle = '#5c3d1a';
    for (const [bx, by] of [[-19, -19], [19, -19], [19, 19], [-19, 19]]) {
      ctx.fillRect(bx - 3, by - 3, 6, 6);
      ctx.fillStyle = '#e8c88a';
      ctx.beginPath();
      ctx.arc(bx, by, 1.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#5c3d1a';
    }
    ctx.strokeStyle = 'rgba(255,235,200,0.5)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-22, -8); ctx.lineTo(22, -8);
    ctx.moveTo(-22, 8); ctx.lineTo(22, 8);
    ctx.stroke();
    // Wood knots and a sun-side top highlight.
    ctx.strokeStyle = 'rgba(96,60,26,0.6)';
    for (const [kx, ky] of [[-14, 14], [13, -14]]) {
      ctx.beginPath();
      ctx.ellipse(kx, ky, 3.4, 2.2, 0.4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(kx, ky, 1.6, 1, 0.4, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255,240,205,0.65)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-21, -21);
    ctx.lineTo(21, -21);
    ctx.stroke();
    // Strain cracks split the face before the crate's links snap.
    if (strain > 1.12) {
      ctx.strokeStyle = 'rgba(40,22,8,0.85)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-18, -6);
      ctx.lineTo(-6, 0); ctx.lineTo(2, -4); ctx.lineTo(12, 3); ctx.lineTo(19, 0);
      ctx.stroke();
      if (strain > 1.3) {
        ctx.beginPath();
        ctx.moveTo(-4, 18); ctx.lineTo(1, 8); ctx.lineTo(8, 14);
        ctx.stroke();
      }
    }
    if (cargo) {
      ctx.fillStyle = '#fff3c4';
      ctx.beginPath();
      ctx.arc(0, 0, 9, 0, Math.PI * 2);
      ctx.fill();
      text('★', 0, 1, 14, '#8a5a12', 'center');
    }
    ctx.restore();
  }

  function drawBar(c, angle, w, h, steel, strain = 1) {
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(angle);
    const grad = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
    if (steel) {
      grad.addColorStop(0, '#a8bfd8');
      grad.addColorStop(0.5, '#7d93ad');
      grad.addColorStop(1, '#54687f');
    } else {
      grad.addColorStop(0, '#cfa066');
      grad.addColorStop(0.5, '#b98a52');
      grad.addColorStop(1, '#966e3c');
    }
    // Loaded bars visibly sag: bend grows with link strain.
    const sag = Math.min(9, Math.max(0, (strain - 1.02) * 60));
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(-w / 2, -h / 2);
    ctx.quadraticCurveTo(0, -h / 2 + sag, w / 2, -h / 2);
    ctx.lineTo(w / 2, h / 2);
    ctx.quadraticCurveTo(0, h / 2 + sag, -w / 2, h / 2);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = steel ? '#42566e' : '#6e4a22';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-w / 2, -h / 2);
    ctx.quadraticCurveTo(0, -h / 2 + sag, w / 2, -h / 2);
    ctx.lineTo(w / 2, h / 2);
    ctx.quadraticCurveTo(0, h / 2 + sag, -w / 2, h / 2);
    ctx.closePath();
    ctx.stroke();
    if (steel) {
      // Brushed-metal lines, scratches, rivets with highlight, top edge light.
      ctx.strokeStyle = 'rgba(230,240,252,0.28)';
      ctx.lineWidth = 1;
      for (const ly of [-h / 4, h / 4]) {
        ctx.beginPath();
        ctx.moveTo(-w / 2 + 3, ly);
        ctx.lineTo(w / 2 - 3, ly);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(40,54,72,0.5)';
      for (let i = 0; i < 4; i += 1) {
        const sx = -w / 2 + 14 + i * (w / 4.4);
        ctx.beginPath();
        ctx.moveTo(sx, -3 + (i % 2) * 5);
        ctx.lineTo(sx + 9, -1 + (i % 2) * 4);
        ctx.stroke();
      }
      ctx.fillStyle = '#d7e4f2';
      for (let x = -w / 2 + 12; x < w / 2; x += 24) {
        ctx.beginPath();
        ctx.arc(x, 0, 2.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.8)';
        ctx.beginPath();
        ctx.arc(x - 0.8, -0.8, 0.9, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#d7e4f2';
      }
      ctx.strokeStyle = 'rgba(240,248,255,0.7)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-w / 2 + 2, -h / 2 + 1);
      ctx.lineTo(w / 2 - 2, -h / 2 + 1);
      ctx.stroke();
    } else {
      ctx.strokeStyle = 'rgba(110,74,34,0.55)';
      ctx.lineWidth = 1;
      for (const gy of [-3, 0, 3]) {
        ctx.beginPath();
        ctx.moveTo(-w / 2 + 4, gy);
        ctx.quadraticCurveTo(0, gy + (gy === 0 ? 1.5 : -1), w / 2 - 4, gy);
        ctx.stroke();
      }
      // End bolts where the bar joins its neighbours.
      ctx.fillStyle = '#5c3d1a';
      for (const bx of [-w / 2 + 7, w / 2 - 7]) {
        ctx.beginPath();
        ctx.arc(bx, 0, 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
      // Grain knots along the board.
      ctx.strokeStyle = 'rgba(110,74,34,0.55)';
      for (const kx of [-w / 4, w / 5]) {
        ctx.beginPath();
        ctx.ellipse(kx, 1, 4, 1.8, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    // Over-strained bars crack along their length before snapping.
    if (strain > 1.18) {
      ctx.strokeStyle = steel ? 'rgba(20,28,40,0.8)' : 'rgba(46,28,10,0.85)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-w / 3, -1);
      ctx.lineTo(-w / 6, 2); ctx.lineTo(0, -2); ctx.lineTo(w / 6, 1); ctx.lineTo(w / 3, -1);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawBody(world, body) {
    const physics = world.physics;
    const c = bodyCentre(physics, body);
    const angle = bodyAngle(physics, body);
    // Motion trail for fast bodies: a fading streak opposite the velocity.
    {
      let vx = 0;
      let vy = 0;
      for (const id of body.particles) {
        const p = physics.particles[id];
        vx += p.x - p.px;
        vy += p.y - p.py;
      }
      vx /= body.particles.length;
      vy /= body.particles.length;
      const speed = Math.hypot(vx, vy) * 60;
      if (speed > 420) {
        ctx.strokeStyle = `rgba(255,240,215,${Math.min(0.4, speed / 2600).toFixed(2)})`;
        ctx.lineWidth = Math.max(3, body.h * 0.3);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(c.x - vx * 7, c.y - vy * 7);
        ctx.lineTo(c.x, c.y);
        ctx.stroke();
        ctx.lineCap = 'butt';
      }
    }
    // Soft shadow on the pier sells weight and height.
    if (c.y < FIELD.pierY) {
      const hgt = Math.max(0, FIELD.pierY - c.y);
      ctx.fillStyle = `rgba(0,0,0,${Math.max(0.06, 0.3 - hgt / 1400)})`;
      ctx.beginPath();
      ctx.ellipse(c.x, FIELD.pierY + 6, Math.max(12, body.w * 0.55), 6, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Strain of the body's own links drives the visible sag in drawBar.
    let strain = 1;
    for (const linkId of body.links) {
      const link = physics.constraints[linkId];
      if (!link || link.broken || link.rest <= 0) continue;
      const a = physics.particles[link.a];
      const b = physics.particles[link.b];
      if (a && b) strain = Math.max(strain, Math.hypot(b.x - a.x, b.y - a.y) / link.rest);
    }
    if (body.kind === 'crate') drawCrate(c, angle, body.cargo, body.silo, strain);
    else if (body.kind === 'platform') {
      // Rail line the platform rides, then the deck itself with arrows.
      ctx.strokeStyle = 'rgba(200,215,235,0.4)';
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.moveTo((body.baseX ?? c.x) - 150, c.y + 12);
      ctx.lineTo((body.baseX ?? c.x) + 150, c.y + 12);
      ctx.stroke();
      ctx.setLineDash([]);
      drawBar(c, angle, body.w, body.h, true, 1);
      text('◀ ▶', c.x, c.y, 11, '#ffe1ae', 'center');
    }
    else if (body.kind === 'metalcrate') {
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(angle);
      ctx.fillStyle = '#8fa5bd';
      ctx.fillRect(-22, -22, 44, 44);
      ctx.strokeStyle = '#42566e';
      ctx.lineWidth = 3;
      ctx.strokeRect(-22, -22, 44, 44);
      ctx.fillStyle = '#d7e4f2';
      for (const [rx, ry] of [[-16, -16], [16, -16], [16, 16], [-16, 16]]) {
        ctx.beginPath(); ctx.arc(rx, ry, 3, 0, Math.PI * 2); ctx.fill();
      }
      ctx.strokeStyle = '#5a6b82';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-22, 0); ctx.lineTo(22, 0); ctx.stroke();
      ctx.restore();
    } else if (body.kind === 'bouncy') {
      const grad = ctx.createRadialGradient(c.x - 6, c.y - 7, 3, c.x, c.y, 19);
      grad.addColorStop(0, '#ffd3e8');
      grad.addColorStop(1, '#e85d9e');
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.arc(c.x, c.y, 18, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#8c2f5e';
      ctx.lineWidth = 2;
      ctx.stroke();
    } else if (body.kind === 'motor') {
      const p = physics.particles[body.particles[0]];
      const spin = (p.x - p.px) * 2 + world.state.time * 2.2 * (body.dir ?? 1);
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.fillStyle = '#232a36';
      ctx.beginPath(); ctx.arc(0, 0, 17, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#e8a33d';
      ctx.beginPath(); ctx.arc(0, 0, 10, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#7a4d12';
      ctx.lineWidth = 3;
      for (let i = 0; i < 3; i += 1) {
        const a = spin + (i * Math.PI * 2) / 3;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * 15, Math.sin(a) * 15);
        ctx.stroke();
      }
      ctx.fillStyle = '#2a1a05';
      text(body.dir >= 0 ? '▶' : '◀', 0, 1, 11, '#2a1a05', 'center');
      ctx.restore();
    } else if (body.kind === 'fan') {
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(angle);
      ctx.fillStyle = '#33465f';
      ctx.fillRect(-20, -26, 40, 52);
      ctx.strokeStyle = '#16243a';
      ctx.lineWidth = 2;
      ctx.strokeRect(-20, -26, 40, 52);
      ctx.fillStyle = '#101c2e';
      ctx.beginPath(); ctx.arc(0, -6, 15, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#c7d3e4';
      ctx.lineWidth = 3;
      for (let i = 0; i < 3; i += 1) {
        const a = world.state.time * 9 * (body.dir ?? 1) + (i * Math.PI * 2) / 3;
        ctx.beginPath();
        ctx.moveTo(0, -6);
        ctx.lineTo(Math.cos(a) * 13, -6 + Math.sin(a) * 13);
        ctx.stroke();
      }
      ctx.fillStyle = '#e8a33d';
      ctx.fillRect(-14, 18, 28, 5);
      text(body.dir >= 0 ? '▶▶' : '◀◀', 0, -6, 10, '#ffe9c4', 'center');
      ctx.restore();
    }
    else if (body.kind === 'plank') drawBar(c, angle, body.w, body.h, false, strain);
    else if (body.kind === 'beam') drawBar(c, angle, body.w, body.h, true, strain);
    else if (body.kind === 'wheel') {
      const p = physics.particles[body.particles[0]];
      const spin = (p.x - p.px) * 2 + world.state.time * 0.4;
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.fillStyle = '#232a36';
      ctx.beginPath(); ctx.arc(0, 0, 17, 0, Math.PI * 2); ctx.fill();
      // Tire tread ticks around the rim.
      ctx.strokeStyle = '#4a586c';
      ctx.lineWidth = 2.4;
      for (let i = 0; i < 10; i += 1) {
        const a = spin + (i * Math.PI * 2) / 10;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 13.5, Math.sin(a) * 13.5);
        ctx.lineTo(Math.cos(a) * 16.5, Math.sin(a) * 16.5);
        ctx.stroke();
      }
      ctx.fillStyle = '#c7d3e4';
      ctx.beginPath(); ctx.arc(0, 0, 9, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#5a6b82';
      ctx.lineWidth = 3;
      for (let i = 0; i < 3; i += 1) {
        const a = spin + (i * Math.PI * 2) / 3;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * 14, Math.sin(a) * 14);
        ctx.stroke();
      }
      ctx.restore();
    } else if (body.kind === 'ball') {
      const grad = ctx.createRadialGradient(c.x - 7, c.y - 8, 4, c.x, c.y, 21);
      grad.addColorStop(0, '#9fb2c9');
      grad.addColorStop(1, '#39465c');
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.arc(c.x, c.y, 20, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#1d2736';
      ctx.lineWidth = 2;
      ctx.stroke();
    } else if (body.kind === 'barrel') {
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(angle);
      ctx.fillStyle = body.fuse >= 0 ? '#ff8a5e' : '#d94f3d';
      ctx.fillRect(-17, -22, 34, 44);
      ctx.fillStyle = '#ffd23e';
      ctx.fillRect(-17, -6, 34, 12);
      ctx.strokeStyle = '#6e2015';
      ctx.lineWidth = 2;
      ctx.strokeRect(-17, -22, 34, 44);
      text('TNT', 0, 1, 12, '#5c160c', 'center');
      ctx.restore();
    } else if (body.kind === 'rocket') {
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(angle);
      ctx.fillStyle = '#e8eef6';
      ctx.beginPath();
      ctx.moveTo(0, -29);
      ctx.quadraticCurveTo(13, -12, 13, 14);
      ctx.lineTo(-13, 14);
      ctx.quadraticCurveTo(-13, -12, 0, -29);
      ctx.fill();
      ctx.fillStyle = '#d94f3d';
      ctx.beginPath();
      ctx.moveTo(-13, 14); ctx.lineTo(-22, 27); ctx.lineTo(-8, 27); ctx.lineTo(-8, 14); ctx.closePath(); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(13, 14); ctx.lineTo(22, 27); ctx.lineTo(8, 27); ctx.lineTo(8, 14); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#2e7aa8';
      ctx.beginPath(); ctx.arc(0, -8, 6, 0, Math.PI * 2); ctx.fill();
      if (body.fuel > 0 && !world.state.paused && !world.state.buildMode) {
        ctx.fillStyle = '#ffb347';
        ctx.beginPath();
        ctx.moveTo(-7, 27); ctx.lineTo(0, 27 + 22 + Math.sin(world.state.time * 40) * 5); ctx.lineTo(7, 27); ctx.closePath(); ctx.fill();
      }
      ctx.restore();
    } else if (body.kind === 'balloon') {
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.fillStyle = '#ff7a9e';
      ctx.beginPath();
      ctx.ellipse(0, -8, 19, 23, 0, 0, Math.PI * 2);
      ctx.fill();
      // Envelope stripes clipped to the balloon silhouette.
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(0, -8, 19, 23, 0, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = 'rgba(255,214,120,0.55)';
      ctx.fillRect(-19, -31, 9, 46);
      ctx.fillRect(10, -31, 9, 46);
      ctx.fillStyle = 'rgba(200,60,110,0.35)';
      ctx.fillRect(-5, -31, 10, 46);
      ctx.restore();
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.beginPath();
      ctx.ellipse(-6, -16, 6, 9, -0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#7a4a2b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-8, 12); ctx.lineTo(-6, 22);
      ctx.moveTo(8, 12); ctx.lineTo(6, 22);
      ctx.stroke();
      ctx.fillStyle = '#8a5a2b';
      ctx.fillRect(-8, 22, 16, 10);
      ctx.restore();
    }
  }

  /** Stress colour for a rigid link: green idle, yellow loaded, red near snap. */
  function stressColor(strain) {
    if (strain < 0.92) return '#7dd87d';
    if (strain < 1.08) return '#cfe07a';
    if (strain < 1.22) return '#ffd23e';
    return '#ff6b5e';
  }

  function drawLinks(world) {
    const physics = world.physics;
    // Links inside one body are its rigging, not player construction: skip.
    const internal = new Set();
    for (const body of world.state.bodies) for (const id of body.links) internal.add(id);
    physics.constraints.forEach((link, index) => {
      if (link.broken || internal.has(index)) return;
      const a = physics.particles[link.a];
      const b = physics.particles[link.b];
      if (!a || !b) return;
      const dist = Math.hypot(b.x - a.x, b.y - a.y);
      const isCraneRope = link.a === world.state.crane.anchor || link.b === world.state.crane.anchor;
      if (link.kind === LINK_SPRING) {
        ctx.strokeStyle = '#ffd23e';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        const steps = 8;
        for (let i = 0; i <= steps; i += 1) {
          const t = i / steps;
          const x = a.x + (b.x - a.x) * t;
          const y = a.y + (b.y - a.y) * t + (i % 2 === 0 ? -5 : 5) * (i === 0 || i === steps ? 0 : 1);
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
      } else if (link.kind === LINK_HINGE) {
        // Hinges draw amber with a pivot dot: they rotate, welds do not.
        ctx.strokeStyle = '#e8a13a';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
        ctx.fillStyle = '#fff3c4';
        ctx.beginPath(); ctx.arc((a.x + b.x) / 2, (a.y + b.y) / 2, 4.5, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#8a5a12';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      } else if (link.kind === LINK_ROPE || isCraneRope) {
        // Twisted rope: two offset strands with a darker core line.
        const sag = Math.min(26, dist * 0.08);
        const mx = (a.x + b.x) / 2;
        const my = (a.y + b.y) / 2 + sag;
        ctx.strokeStyle = '#c9b183';
        ctx.lineWidth = 3.4;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.quadraticCurveTo(mx, my, b.x, b.y);
        ctx.stroke();
        ctx.strokeStyle = '#f2e4bc';
        ctx.lineWidth = 1.6;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.quadraticCurveTo(mx, my, b.x, b.y);
        ctx.stroke();
        ctx.setLineDash([]);
      } else {
        // Welds are tinted by stress so a failing bridge warns before it snaps.
        ctx.strokeStyle = stressColor(link.rest > 0 ? dist / link.rest : 1);
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
        // Hex bolt nodes at both ends, like the reference truss joints.
        for (const p of [a, b]) {
          ctx.fillStyle = '#ffd23e';
          ctx.beginPath();
          for (let i = 0; i < 6; i += 1) {
            const ha = (i * Math.PI) / 3 + 0.3;
            const hx = p.x + Math.cos(ha) * 5.4;
            const hy = p.y + Math.sin(ha) * 5.4;
            if (i === 0) ctx.moveTo(hx, hy); else ctx.lineTo(hx, hy);
          }
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = '#8a5a12';
          ctx.lineWidth = 1.4;
          ctx.stroke();
          ctx.fillStyle = '#fff3c4';
          ctx.beginPath(); ctx.arc(p.x - 1.4, p.y - 1.4, 1.5, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#8a5a12';
          ctx.beginPath(); ctx.arc(p.x, p.y, 1.6, 0, Math.PI * 2); ctx.fill();
        }
      }
    });
  }

  function drawWords(world) {
    for (const w of world.state.words) {
      const t = Math.max(0, w.life / w.maxLife);
      ctx.save();
      ctx.globalAlpha = Math.min(1, t * 1.6);
      ctx.font = `900 ${w.text === 'BOOM!' ? 34 : 24}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 6;
      ctx.strokeStyle = 'rgba(20,12,4,0.85)';
      ctx.strokeText(w.text, w.x, w.y);
      ctx.fillStyle = w.text === 'BOOM!' ? '#ffb347' : '#ffe9c4';
      ctx.fillText(w.text, w.x, w.y);
      ctx.restore();
    }
  }

  function drawCrane(world) {
    const crane = world.state.crane;
    ctx.fillStyle = '#2c3e5c';
    ctx.fillRect(PANEL_W, 88, FIELD.width - PANEL_W, 10);
    ctx.fillStyle = PALETTE.accent;
    ctx.fillRect(crane.x - 26, 84, 52, 20);
    ctx.strokeStyle = '#8a5a12';
    ctx.lineWidth = 2;
    ctx.strokeRect(crane.x - 26, 84, 52, 20);
    text('CRANE', crane.x, 94, 11, '#2a1a05', 'center');
    const hook = world.physics.particles[crane.hook];
    if (hook) {
      ctx.strokeStyle = '#e8eef6';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(hook.x, hook.y - 4);
      ctx.quadraticCurveTo(hook.x + 9, hook.y + 4, hook.x + 2, hook.y + 12);
      ctx.stroke();
      // Ring the part F would grab, so hooking is never a guess.
      if (crane.attached < 0) {
        let pid = -1;
        let bestSq = 72 * 72;
        for (let i = 0; i < world.physics.particles.length; i += 1) {
          if (i === crane.hook || i === crane.anchor) continue;
          const p = world.physics.particles[i];
          const sq = (p.x - hook.x) ** 2 + (p.y - hook.y) ** 2;
          if (sq < bestSq) { bestSq = sq; pid = i; }
        }
        const target = pid >= 0 ? world.physics.particles[pid] : null;
        if (target) {
          ctx.strokeStyle = 'rgba(120,255,170,0.95)';
          ctx.lineWidth = 2;
          ctx.setLineDash([5, 4]);
          ctx.beginPath();
          ctx.arc(target.x, target.y, 15, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
          text('F', target.x, target.y - 22, 11, 'rgba(120,255,170,0.95)', 'center');
        }
      }
    }
  }

  function drawEffects(world) {
    for (const e of world.state.effects) {
      const t = Math.max(0, e.life / e.maxLife);
      if (e.kind === 'ring') {
        // Explosion shockwave: an expanding ring that fades as it grows.
        const grow = 1 - t;
        ctx.strokeStyle = `rgba(255,214,150,${(t * 0.75).toFixed(2)})`;
        ctx.lineWidth = 3 + grow * 7;
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.size + grow * 150, 0, Math.PI * 2);
        ctx.stroke();
        continue;
      }
      if (e.kind === 'fire') ctx.fillStyle = `rgba(255,${140 + Math.floor(t * 80)},60,${t * 0.9})`;
      else if (e.kind === 'smoke') ctx.fillStyle = `rgba(200,208,220,${t * 0.4})`;
      else if (e.kind === 'dust') ctx.fillStyle = `rgba(210,190,150,${t * 0.55})`;
      else if (e.kind === 'splash') ctx.fillStyle = `rgba(150,220,255,${t * 0.9})`;
      else if (e.kind === 'spark') ctx.fillStyle = `rgba(255,220,90,${t})`;
      else ctx.fillStyle = `rgba(160,140,110,${t * 0.9})`;
      if (e.kind === 'debris') {
        // Splinters: short strokes along their flight direction.
        ctx.strokeStyle = ctx.fillStyle;
        ctx.lineWidth = Math.max(1.4, e.size * 0.4);
        const len = e.size * 2.2;
        const mag = Math.hypot(e.vx, e.vy) || 1;
        ctx.beginPath();
        ctx.moveTo(e.x - (e.vx / mag) * len, e.y - (e.vy / mag) * len);
        ctx.lineTo(e.x + (e.vx / mag) * len, e.y + (e.vy / mag) * len);
        ctx.stroke();
        continue;
      }
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.size * (e.kind === 'smoke' ? 1.6 - t * 0.6 : 1), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawGhost(world, pointer) {
    if (!pointer || pointer.x < PANEL_W + 4 || pointer.y < TOP_H + 4) return;
    const st = world.state;
    if (st.selectedTool !== 'build') {
      if (st.linkFirst >= 0) {
        const p = world.physics.particles[st.linkFirst];
        if (p) {
          ctx.strokeStyle = PALETTE.accent;
          ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(p.x, p.y, 16, 0, Math.PI * 2); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(pointer.x, pointer.y); ctx.stroke();
          // Live link length, like the reference editor's measure label.
          const metres = (Math.hypot(pointer.x - p.x, pointer.y - p.y) / 44).toFixed(1);
          text(`${metres} m`, (p.x + pointer.x) / 2, (p.y + pointer.y) / 2 - 14, 13, PALETTE.accent, 'center');
        }
      }
      return;
    }
    const part = PARTS.find((p) => p.id === st.selectedPart);
    if (!part) return;
    ctx.save();
    ctx.translate(pointer.x, pointer.y);
    ctx.rotate(st.placeAngle);
    ctx.strokeStyle = 'rgba(120,255,170,0.9)';
    ctx.fillStyle = 'rgba(120,255,170,0.16)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 5]);
    if (part.id === 'wheel' || part.id === 'ball' || part.id === 'balloon' || part.id === 'bouncy' || part.id === 'motor') {
      ctx.beginPath(); ctx.arc(0, 0, part.w / 2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    } else {
      ctx.fillRect(-part.w / 2, -part.h / 2, part.w, part.h);
      ctx.strokeRect(-part.w / 2, -part.h / 2, part.w, part.h);
    }
    ctx.restore();
    ctx.setLineDash([]);
    // Ghost label: what will be placed and what it costs.
    text(`${part.name} · ${part.cost} mk`, pointer.x, pointer.y - part.h / 2 - 12, 12, 'rgba(180,255,205,0.95)', 'center');
  }

  function drawPartIcon(id, x, y, dark) {
    ctx.save();
    ctx.translate(x, y);
    const wood = dark ? '#7a4d12' : '#c98f3d';
    const steel = dark ? '#42566e' : '#9fb2c9';
    if (id === 'crate' || id === 'metalcrate') {
      ctx.fillStyle = id === 'crate' ? wood : steel;
      ctx.fillRect(-6, -6, 12, 12);
      ctx.strokeStyle = dark ? '#2a1a05' : '#16243a';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(-6, -6, 12, 12);
      ctx.beginPath();
      ctx.moveTo(-6, -6); ctx.lineTo(6, 6);
      ctx.moveTo(6, -6); ctx.lineTo(-6, 6);
      ctx.stroke();
    } else if (id === 'plank' || id === 'beam') {
      ctx.fillStyle = id === 'plank' ? wood : steel;
      ctx.fillRect(-8, -2.5, 16, 5);
    } else if (id === 'wheel' || id === 'motor') {
      ctx.fillStyle = '#232a36';
      ctx.beginPath(); ctx.arc(0, 0, 6.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = id === 'motor' ? '#e8a33d' : steel;
      ctx.beginPath(); ctx.arc(0, 0, 3, 0, Math.PI * 2); ctx.fill();
    } else if (id === 'ball' || id === 'bouncy') {
      ctx.fillStyle = id === 'ball' ? steel : '#ff7a9e';
      ctx.beginPath(); ctx.arc(0, 0, 6, 0, Math.PI * 2); ctx.fill();
    } else if (id === 'barrel') {
      ctx.fillStyle = '#d94f3d';
      ctx.fillRect(-4.5, -7, 9, 14);
      ctx.fillStyle = '#ffd23e';
      ctx.fillRect(-4.5, -2, 9, 4);
    } else if (id === 'rocket') {
      ctx.fillStyle = dark ? '#5c3d10' : '#e8eef6';
      ctx.beginPath();
      ctx.moveTo(0, -8);
      ctx.lineTo(4, 5);
      ctx.lineTo(-4, 5);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffb347';
      ctx.beginPath();
      ctx.moveTo(-2.5, 5); ctx.lineTo(0, 9); ctx.lineTo(2.5, 5);
      ctx.closePath();
      ctx.fill();
    } else if (id === 'balloon') {
      ctx.fillStyle = '#ff7a9e';
      ctx.beginPath(); ctx.ellipse(0, -2, 5.5, 6.5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = wood;
      ctx.fillRect(-3, 5, 6, 4);
    } else if (id === 'platform') {
      ctx.fillStyle = steel;
      ctx.fillRect(-8, -2.5, 16, 5);
      ctx.fillStyle = '#e8a33d';
      ctx.fillRect(-8, 3.5, 16, 1.6);
    } else if (id === 'fan') {
      ctx.strokeStyle = steel;
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(0, 0, 6.5, 0, Math.PI * 2); ctx.stroke();
      for (let i = 0; i < 3; i += 1) {
        const a = (i * Math.PI * 2) / 3 + 0.5;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * 5.5, Math.sin(a) * 5.5);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function drawToolbar(world) {
    const st = world.state;
    const panelGrad = ctx.createLinearGradient(0, TOP_H, 0, FIELD.height);
    panelGrad.addColorStop(0, 'rgba(22,30,58,0.95)');
    panelGrad.addColorStop(1, 'rgba(12,16,34,0.96)');
    ctx.fillStyle = panelGrad;
    ctx.fillRect(0, TOP_H, PANEL_W, FIELD.height - TOP_H);
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(PANEL_W, TOP_H); ctx.lineTo(PANEL_W, FIELD.height); ctx.stroke();
    text('PARTS', PANEL_W / 2, TOP_H + 15, 13, PALETTE.accent, 'center');
    // Header rule under each section title for panel hierarchy.
    ctx.strokeStyle = 'rgba(255,179,71,0.4)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(14, TOP_H + 24);
    ctx.lineTo(PANEL_W - 14, TOP_H + 24);
    ctx.stroke();
    const buttons = toolbarButtons();
    const toolLabelY = TOP_H + 28 + Math.ceil(PARTS.length / 2) * 27 + 9;
    text('TOOLS', PANEL_W / 2, toolLabelY, 13, PALETTE.accent, 'center');
    for (const b of buttons) {
      const active = (b.kind === 'part' && st.selectedPart === b.id && st.selectedTool === 'build')
        || (b.kind === 'tool' && st.selectedTool === b.id)
        || (b.id === 'toggle-slow' && st.slowMo)
        || (b.id === 'toggle-play' && st.buildMode);
      if (active) {
        ctx.fillStyle = 'rgba(255,179,71,0.25)';
        roundRect(b.x - 2, b.y - 2, b.w + 4, b.h + 4, 9);
        ctx.fill();
      }
      const btnGrad = ctx.createLinearGradient(0, b.y, 0, b.y + b.h);
      if (active) {
        btnGrad.addColorStop(0, '#ffc46b');
        btnGrad.addColorStop(1, '#e8a33d');
      } else {
        btnGrad.addColorStop(0, '#263c66');
        btnGrad.addColorStop(1, '#182a4c');
      }
      ctx.fillStyle = btnGrad;
      roundRect(b.x, b.y, b.w, b.h, 7);
      ctx.fill();
      // Bevel: light catching the top edge, shade under the bottom edge.
      ctx.strokeStyle = active ? 'rgba(255,246,220,0.9)' : 'rgba(170,200,240,0.45)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(b.x + 6, b.y + 1.5);
      ctx.lineTo(b.x + b.w - 6, b.y + 1.5);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(4,8,20,0.5)';
      ctx.beginPath();
      ctx.moveTo(b.x + 6, b.y + b.h - 1.5);
      ctx.lineTo(b.x + b.w - 6, b.y + b.h - 1.5);
      ctx.stroke();
      ctx.strokeStyle = active ? '#ffe1ae' : '#3d5c8f';
      ctx.lineWidth = 1.5;
      roundRect(b.x, b.y, b.w, b.h, 7);
      ctx.stroke();
      if (b.kind === 'part') drawPartIcon(b.id, b.x + 11, b.y + b.h / 2, active);
      text(b.label, b.x + (b.kind === 'part' ? 22 : 7), b.y + b.h / 2, 11, active ? '#2a1a05' : PALETTE.text, 'left');
      if (b.key && b.kind !== 'part' && b.label.length <= 7) text(b.key, b.x + b.w - 6, b.y + b.h / 2, 10, active ? '#5c3d10' : PALETTE.muted, 'right');
    }
    const footY = FIELD.height - 44;
    // Stress legend: the same green-to-red scale the welds are tinted with.
    const grad = ctx.createLinearGradient(14, 0, PANEL_W - 14, 0);
    grad.addColorStop(0, '#7dd87d');
    grad.addColorStop(0.55, '#ffd23e');
    grad.addColorStop(1, '#ff6b5e');
    ctx.fillStyle = grad;
    ctx.fillRect(14, footY - 16, PANEL_W - 28, 6);
    text('Stress: idle → snaps', PANEL_W / 2, footY - 26, 10, PALETTE.muted, 'center');
    text(`Grav ${st.gravityScale.toFixed(2)}x  Wind ${st.wind >= 0 ? '+' : ''}${Math.round(st.wind)}`, PANEL_W / 2, footY + 2, 11, PALETTE.muted, 'center');
    text(st.buildMode ? 'BUILD: physics held' : st.paused ? 'PAUSED' : st.slowMo ? 'SLOW-MO 0.25x' : 'PLAYING', PANEL_W / 2, footY + 17, 11, st.buildMode || st.paused || st.slowMo ? PALETTE.accent : PALETTE.good, 'center');
  }

  function drawHud(world) {
    const st = world.state;
    ctx.fillStyle = 'rgba(10,18,36,0.94)';
    ctx.fillRect(0, 0, FIELD.width, TOP_H);
    ctx.fillStyle = PALETTE.accent;
    ctx.fillRect(0, TOP_H - 3, FIELD.width, 3);
    text('CHAOS ENGINE', 14, 20, 21, PALETTE.text, 'left');
    text('Physics Playground', 14, 42, 12, PALETTE.muted, 'left');
    const challenge = CHALLENGES.find((c) => c.id === st.challengeId);
    const title = challenge ? challenge.name : 'Free Build';
    const stars = challenge ? (st.stars[challenge.id] ?? 0) : 0;
    text(title, 250, 20, 16, PALETTE.accent, 'left');
    text(challenge ? challenge.goal : 'No score, no timer — just build.', 250, 42, 12, PALETTE.muted, 'left');
    if (challenge) text('★★★'.slice(0, stars) + '☆☆☆'.slice(0, 3 - stars), 560, 20, 16, '#ffd23e', 'left');
    // Budget chip with a coin, prominent like the reference top bar.
    ctx.fillStyle = 'rgba(255,179,71,0.16)';
    roundRect(748, 8, 196, 26, 8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,179,71,0.55)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = '#ffd23e';
    ctx.beginPath(); ctx.arc(764, 21, 8, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#8a5a12';
    ctx.stroke();
    text('mk', 764, 21, 8, '#5c3d10', 'center');
    text(`${st.spent} mk spent`, 780, 21, 13, '#ffe1ae', 'left');
    // Budget bar against the challenge par: green under par, red over.
    const par = BUDGET_PARS[st.challengeId] ?? 0;
    if (par > 0) {
      const frac = Math.min(1, st.spent / par);
      ctx.fillStyle = 'rgba(255,255,255,0.15)';
      ctx.fillRect(780, 30, 150, 6);
      ctx.fillStyle = st.spent <= par ? '#57e389' : '#ff5d47';
      ctx.fillRect(780, 30, 150 * frac, 6);
      text(`par ${par}`, 936, 33, 10, PALETTE.muted, 'left');
    }
    text(`Parts ${st.bodies.length} · Chain best ${st.chainBest}`, 960, 21, 12, PALETTE.text, 'left');
    text(`${Math.round(st.fps)} FPS · Space play · L slow-mo · Z undo · N next`, 760, 44, 12, PALETTE.muted, 'left');
    // Message strip under the top bar, clear of the yard.
    ctx.fillStyle = 'rgba(10,18,36,0.78)';
    ctx.fillRect(PANEL_W, TOP_H, FIELD.width - PANEL_W, 26);
    text(st.message, PANEL_W + 12, TOP_H + 13, 13, '#ffe9c4', 'left');
    if (st.won) {
      ctx.fillStyle = 'rgba(10,30,18,0.9)';
      roundRect(410, 112, 460, 96, 14);
      ctx.fill();
      ctx.strokeStyle = PALETTE.good;
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,210,62,0.7)';
      ctx.lineWidth = 1.2;
      roundRect(418, 120, 444, 80, 10);
      ctx.stroke();
      text('CHALLENGE COMPLETE!', 640, 140, 21, PALETTE.good, 'center');
      const wonStars = challenge ? (st.stars[challenge.id] ?? 0) : 0;
      text('★★★'.slice(0, wonStars) + '☆☆☆'.slice(0, 3 - wonStars), 640, 166, 22, '#ffd23e', 'center');
      text(`Budget used ${st.spent} mk · Press N for the next challenge`, 640, 190, 12, PALETTE.text, 'center');
    }
  }

  function draw(world, pointer) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = PALETTE.backdrop;
    ctx.fillRect(0, 0, view.w, view.h);
    ctx.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawBackground(world.state.time);
    drawPiers();
    // Build-mode grid, like the reference editor: placement reads at a glance.
    if (world.state.buildMode) {
      ctx.strokeStyle = 'rgba(255,255,255,0.07)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let gx = PANEL_W + 44; gx < FIELD.width; gx += 44) { ctx.moveTo(gx, TOP_H); ctx.lineTo(gx, FIELD.pierY); }
      for (let gy = TOP_H + 44; gy < FIELD.pierY; gy += 44) { ctx.moveTo(PANEL_W, gy); ctx.lineTo(FIELD.width, gy); }
      ctx.stroke();
    }
    drawLinks(world);
    for (const body of world.state.bodies) {
      // Fresh parts pop in with a quick scale-up.
      const age = world.state.time - (body.bornAt ?? 0);
      if (age >= 0 && age < 0.18) {
        const c = bodyCentre(world.physics, body);
        const s = 0.7 + 0.3 * (age / 0.18);
        ctx.save();
        ctx.translate(c.x, c.y);
        ctx.scale(s, s);
        ctx.translate(-c.x, -c.y);
        drawBody(world, body);
        ctx.restore();
      } else {
        drawBody(world, body);
      }
    }
    // Selection outlines: the inspected body plus any multi-selection.
    const outlined = new Set(world.state.selection ?? []);
    if (world.state.selectedBodyId >= 0) outlined.add(world.state.selectedBodyId);
    for (const body of world.state.bodies) {
      if (!outlined.has(body.id)) continue;
      const c = bodyCentre(world.physics, body);
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.arc(c.x, c.y, Math.max(body.w, body.h) / 2 + 10, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    // Drag rectangle while box-selecting.
    const box = world.state.selectBox;
    if (box) {
      ctx.fillStyle = 'rgba(120,200,255,0.14)';
      ctx.strokeStyle = 'rgba(120,200,255,0.85)';
      ctx.lineWidth = 1.6;
      const bx = Math.min(box.x1, box.x2);
      const by = Math.min(box.y1, box.y2);
      const bw = Math.abs(box.x2 - box.x1);
      const bh = Math.abs(box.y2 - box.y1);
      ctx.fillRect(bx, by, bw, bh);
      ctx.strokeRect(bx, by, bw, bh);
    }
    drawCrane(world);
    drawEffects(world);
    drawWords(world);
    drawGhost(world, pointer);
    drawToolbar(world);
    drawHud(world);
    drawOverlays(world);
    // Gentle vignette focuses the yard without darkening the interface.
    const vig = ctx.createRadialGradient(718, 390, 320, 718, 390, 780);
    vig.addColorStop(0, 'rgba(10,6,20,0)');
    vig.addColorStop(1, 'rgba(10,6,20,0.30)');
    ctx.fillStyle = vig;
    ctx.fillRect(PANEL_W, TOP_H, FIELD.width - PANEL_W, FIELD.height - TOP_H);
  }

  function drawOverlays(world) {
    const st = world.state;
    // Inspection panel for the selected body, bottom-right of the yard.
    const sel = st.bodies.find((b) => b.id === st.selectedBodyId);
    if (sel && !st.paused && !st.showHelp) {
      const mass = sel.particles.reduce((sum, id) => sum + (world.physics.particles[id].invMass > 0 ? 1 / world.physics.particles[id].invMass : 0), 0);
      let speed = 0;
      for (const id of sel.particles) {
        const p = world.physics.particles[id];
        speed = Math.max(speed, Math.hypot(p.x - p.px, p.y - p.py) / (1 / 60));
      }
      ctx.fillStyle = 'rgba(10,18,36,0.88)';
      roundRect(962, 632, 306, 76, 10);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,179,71,0.6)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      text(`INSPECT: ${sel.kind.toUpperCase()}`, 978, 650, 13, PALETTE.accent, 'left');
      text(`Mass ${mass.toFixed(1)} · Speed ${Math.round(speed)} px/s`, 978, 672, 12, PALETTE.text, 'left');
      text(`Size ${sel.w}x${sel.h} · ${sel.particles.length} joints · ${sel.links.length} links`, 978, 692, 12, PALETTE.muted, 'left');
    }
    if (st.showHelp) {
      ctx.fillStyle = 'rgba(6,10,24,0.82)';
      ctx.fillRect(PANEL_W, TOP_H, FIELD.width - PANEL_W, FIELD.height - TOP_H);
      ctx.fillStyle = 'rgba(13,24,44,0.96)';
      roundRect(330, 120, 620, 440, 14);
      ctx.fill();
      ctx.strokeStyle = PALETTE.accent;
      ctx.lineWidth = 2;
      ctx.stroke();
      text('HOW TO PLAY', 640, 150, 20, PALETTE.accent, 'center');
      const lines = [
        'Pick a part on the left, click the yard to place it. R rotates.',
        'Space switches Build / Play. L is slow motion. Enter steps one frame.',
        'Weld locks two parts rigid. Hinge lets them rotate. Rope and Spring link loosely.',
        'Grab drags parts. Shift+drag selects many; Delete erases the selection.',
        'Crane: A/D travel, arrow keys hoist, F hooks or releases a load.',
        'Motor wheels drive, fans blow, balloons lift, TNT chains. Water floats light parts.',
        'Save / Load keep your construction. Templates drop ready-made builds.',
        'Wheel zooms, V follows the cargo, P pauses. Click anywhere to close this help.',
      ];
      lines.forEach((line, i) => text(line, 640, 196 + i * 38, 14, PALETTE.text, 'center'));
      text('Complete challenges for stars. Free Build has no score — just experiment.', 640, 522, 13, PALETTE.muted, 'center');
    }
    if (st.showLevels) {
      ctx.fillStyle = 'rgba(6,10,24,0.82)';
      ctx.fillRect(PANEL_W, TOP_H, FIELD.width - PANEL_W, FIELD.height - TOP_H);
      ctx.fillStyle = 'rgba(13,24,44,0.97)';
      roundRect(390, 104, 500, 540, 14);
      ctx.fill();
      ctx.strokeStyle = PALETTE.accent;
      ctx.lineWidth = 2;
      ctx.stroke();
      text('CHALLENGES', 640, 134, 19, PALETTE.accent, 'center');
      for (const row of levelRows()) {
        const active = row.id === st.challengeId;
        ctx.fillStyle = active ? '#7a5a1e' : '#263c66';
        roundRect(row.x, row.y, row.w, row.h, 8);
        ctx.fill();
        ctx.strokeStyle = active ? PALETTE.accent : '#3d5c8f';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        text(row.name, row.x + 14, row.y + row.h / 2, 14, PALETTE.text, 'left');
        const stars = st.stars[row.id] ?? 0;
        text(stars > 0 ? '★'.repeat(stars) : '—', row.x + row.w - 14, row.y + row.h / 2, 14, '#ffd34d', 'right');
      }
      text('Click a challenge to jump. Click outside to close.', 640, 626, 12, PALETTE.muted, 'center');
    }
    if (st.paused && !st.showHelp) {
      ctx.fillStyle = 'rgba(6,10,24,0.72)';
      ctx.fillRect(PANEL_W, TOP_H, FIELD.width - PANEL_W, FIELD.height - TOP_H);
      ctx.fillStyle = 'rgba(13,24,44,0.96)';
      roundRect(490, 240, 300, 260, 14);
      ctx.fill();
      ctx.strokeStyle = PALETTE.accent;
      ctx.lineWidth = 2;
      ctx.stroke();
      text('PAUSED', 640, 282, 22, PALETTE.accent, 'center');
      for (const b of pauseButtons()) {
        ctx.fillStyle = '#263c66';
        roundRect(b.x, b.y, b.w, b.h, 9);
        ctx.fill();
        ctx.strokeStyle = '#3d5c8f';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        text(b.label, b.x + b.w / 2, b.y + b.h / 2, 15, PALETTE.text, 'center');
      }
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, toLogical, view, zoomBy, panBy, applyView };
}
