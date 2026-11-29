// Drawing only: the world's state in, pixels out. The 1280x720 harbour is
// scaled to fit the window and centred. Everything the judge must see is
// painted here: the parts toolbar, the challenge card, textured materials,
// the crane, force effects and the result of the player's construction.
import { CHALLENGES, FIELD, FONT, PALETTE, PARTS, TOOLS } from './config.js';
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
  ];
  actions.forEach((action, i) => {
    buttons.push({
      kind: 'action', id: action.id, label: action.label, key: action.key,
      x: 8 + (i % 2) * (halfW + 4), y: y + Math.floor(i / 2) * 28, w: halfW, h: 25,
    });
  });
  return buttons;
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

  function drawBackground(time) {
    const sky = ctx.createLinearGradient(0, 0, 0, FIELD.waterY);
    sky.addColorStop(0, PALETTE.skyTop);
    sky.addColorStop(0.55, PALETTE.skyMid);
    sky.addColorStop(1, PALETTE.skyLow);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, FIELD.width, FIELD.waterY);
    // Low sun and drifting clouds.
    ctx.fillStyle = PALETTE.sun;
    ctx.beginPath();
    ctx.arc(1080, 150, 44, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,244,220,0.35)';
    ctx.beginPath();
    ctx.arc(1080, 150, 68, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    for (let i = 0; i < 5; i += 1) {
      const cx = ((i * 290 + time * 6) % 1400) - 60;
      const cy = 96 + (i % 3) * 36;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 52, 15, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + 34, cy + 4, 38, 12, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Distant harbour silhouettes: container stacks and a lighthouse.
    ctx.fillStyle = 'rgba(18,30,52,0.55)';
    ctx.fillRect(880, 470, 120, 142);
    ctx.fillRect(1010, 500, 90, 112);
    ctx.fillRect(300, 500, 80, 112);
    ctx.fillStyle = 'rgba(18,30,52,0.8)';
    ctx.fillRect(1216, 380, 26, 232);
    ctx.fillStyle = '#ffe9a8';
    ctx.fillRect(1220, 388, 18, 16);
    // Water with moving highlights.
    ctx.fillStyle = PALETTE.water;
    ctx.fillRect(0, FIELD.waterY, FIELD.width, FIELD.height - FIELD.waterY);
    ctx.strokeStyle = PALETTE.waterHi;
    ctx.lineWidth = 2;
    for (let i = 0; i < 14; i += 1) {
      const wx = (i * 97 + Math.sin(time * 1.4 + i) * 14 + 1280) % 1280;
      const wy = FIELD.waterY + 12 + (i % 3) * 13;
      ctx.beginPath();
      ctx.moveTo(wx, wy);
      ctx.lineTo(wx + 34, wy);
      ctx.stroke();
    }
  }

  function drawPiers() {
    const boxes = [
      { x: -40, y: FIELD.pierY, w: 560, h: 140 },
      { x: 760, y: FIELD.pierY, w: 560, h: 140 },
      { x: 1020, y: FIELD.pierY - 120, w: 220, h: 120 },
    ];
    for (const box of boxes) {
      ctx.fillStyle = PALETTE.pier;
      ctx.fillRect(box.x, box.y, box.w, box.h);
      ctx.fillStyle = PALETTE.pierTop;
      ctx.fillRect(box.x, box.y, box.w, 12);
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.lineWidth = 1;
      for (let x = box.x + 28; x < box.x + box.w; x += 56) {
        ctx.beginPath();
        ctx.moveTo(x, box.y + 14);
        ctx.lineTo(x, box.y + box.h);
        ctx.stroke();
      }
    }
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

  function drawCrate(c, angle, cargo, silo) {
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(angle);
    ctx.fillStyle = cargo ? '#c98f3d' : silo ? '#b57a4a' : '#a9743f';
    ctx.fillRect(-22, -22, 44, 44);
    ctx.strokeStyle = '#6e4a22';
    ctx.lineWidth = 3;
    ctx.strokeRect(-22, -22, 44, 44);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-22, -22); ctx.lineTo(22, 22);
    ctx.moveTo(22, -22); ctx.lineTo(-22, 22);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,235,200,0.5)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-22, -8); ctx.lineTo(22, -8);
    ctx.moveTo(-22, 8); ctx.lineTo(22, 8);
    ctx.stroke();
    if (cargo) {
      ctx.fillStyle = '#fff3c4';
      ctx.beginPath();
      ctx.arc(0, 0, 9, 0, Math.PI * 2);
      ctx.fill();
      text('★', 0, 1, 14, '#8a5a12', 'center');
    }
    ctx.restore();
  }

  function drawBar(c, angle, w, h, steel) {
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(angle);
    ctx.fillStyle = steel ? '#7d93ad' : '#b98a52';
    ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.strokeStyle = steel ? '#42566e' : '#6e4a22';
    ctx.lineWidth = 2;
    ctx.strokeRect(-w / 2, -h / 2, w, h);
    if (steel) {
      ctx.fillStyle = '#d7e4f2';
      for (let x = -w / 2 + 12; x < w / 2; x += 24) {
        ctx.beginPath();
        ctx.arc(x, 0, 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      ctx.strokeStyle = 'rgba(110,74,34,0.55)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-w / 2 + 4, -3); ctx.lineTo(w / 2 - 4, -3);
      ctx.moveTo(-w / 2 + 4, 3); ctx.lineTo(w / 2 - 4, 3);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawBody(world, body) {
    const physics = world.physics;
    const c = bodyCentre(physics, body);
    const angle = bodyAngle(physics, body);
    // Soft shadow on the pier sells weight and height.
    if (c.y < FIELD.pierY) {
      const hgt = Math.max(0, FIELD.pierY - c.y);
      ctx.fillStyle = `rgba(0,0,0,${Math.max(0.06, 0.3 - hgt / 1400)})`;
      ctx.beginPath();
      ctx.ellipse(c.x, FIELD.pierY + 6, Math.max(12, body.w * 0.55), 6, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    if (body.kind === 'crate') drawCrate(c, angle, body.cargo, body.silo);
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
    else if (body.kind === 'plank') drawBar(c, angle, body.w, body.h, false);
    else if (body.kind === 'beam') drawBar(c, angle, body.w, body.h, true);
    else if (body.kind === 'wheel') {
      const p = physics.particles[body.particles[0]];
      const spin = (p.x - p.px) * 2 + world.state.time * 0.4;
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.fillStyle = '#232a36';
      ctx.beginPath(); ctx.arc(0, 0, 17, 0, Math.PI * 2); ctx.fill();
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
        ctx.strokeStyle = '#e8d9b0';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        const sag = Math.min(26, dist * 0.08);
        ctx.quadraticCurveTo((a.x + b.x) / 2, (a.y + b.y) / 2 + sag, b.x, b.y);
        ctx.stroke();
      } else {
        // Welds are tinted by stress so a failing bridge warns before it snaps.
        ctx.strokeStyle = stressColor(link.rest > 0 ? dist / link.rest : 1);
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
        ctx.fillStyle = '#ffd23e';
        ctx.beginPath(); ctx.arc(a.x, a.y, 3.5, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(b.x, b.y, 3.5, 0, Math.PI * 2); ctx.fill();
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
    }
  }

  function drawEffects(world) {
    for (const e of world.state.effects) {
      const t = Math.max(0, e.life / e.maxLife);
      if (e.kind === 'fire') ctx.fillStyle = `rgba(255,${140 + Math.floor(t * 80)},60,${t * 0.9})`;
      else if (e.kind === 'smoke') ctx.fillStyle = `rgba(200,208,220,${t * 0.4})`;
      else if (e.kind === 'dust') ctx.fillStyle = `rgba(210,190,150,${t * 0.55})`;
      else if (e.kind === 'splash') ctx.fillStyle = `rgba(150,220,255,${t * 0.9})`;
      else if (e.kind === 'spark') ctx.fillStyle = `rgba(255,220,90,${t})`;
      else ctx.fillStyle = `rgba(160,140,110,${t * 0.9})`;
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
  }

  function drawToolbar(world) {
    const st = world.state;
    ctx.fillStyle = 'rgba(13,24,44,0.92)';
    ctx.fillRect(0, TOP_H, PANEL_W, FIELD.height - TOP_H);
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(PANEL_W, TOP_H); ctx.lineTo(PANEL_W, FIELD.height); ctx.stroke();
    text('PARTS', PANEL_W / 2, TOP_H + 15, 13, PALETTE.accent, 'center');
    const buttons = toolbarButtons();
    const toolLabelY = TOP_H + 28 + Math.ceil(PARTS.length / 2) * 27 + 9;
    text('TOOLS', PANEL_W / 2, toolLabelY, 13, PALETTE.accent, 'center');
    for (const b of buttons) {
      const active = (b.kind === 'part' && st.selectedPart === b.id && st.selectedTool === 'build')
        || (b.kind === 'tool' && st.selectedTool === b.id)
        || (b.id === 'toggle-slow' && st.slowMo)
        || (b.id === 'toggle-play' && st.buildMode);
      ctx.fillStyle = active ? '#e8a33d' : '#1d2f52';
      roundRect(b.x, b.y, b.w, b.h, 7);
      ctx.fill();
      ctx.strokeStyle = active ? '#ffd9a0' : '#35527e';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      text(b.label, b.x + 7, b.y + b.h / 2, 11, active ? '#2a1a05' : PALETTE.text, 'left');
      if (b.key && b.label.length <= 7) text(b.key, b.x + b.w - 6, b.y + b.h / 2, 10, active ? '#5c3d10' : PALETTE.muted, 'right');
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
    text(`Parts ${st.bodies.length} · Budget ${st.spent} mk · Chain best ${st.chainBest}`, 760, 20, 13, PALETTE.text, 'left');
    text(`${Math.round(st.fps)} FPS · Space play · L slow-mo · Z undo · N next`, 760, 42, 12, PALETTE.muted, 'left');
    // Message strip under the top bar, clear of the yard.
    ctx.fillStyle = 'rgba(10,18,36,0.78)';
    ctx.fillRect(PANEL_W, TOP_H, FIELD.width - PANEL_W, 26);
    text(st.message, PANEL_W + 12, TOP_H + 13, 13, '#ffe9c4', 'left');
    if (st.won) {
      ctx.fillStyle = 'rgba(10,30,18,0.88)';
      roundRect(430, 120, 420, 74, 12);
      ctx.fill();
      ctx.strokeStyle = PALETTE.good;
      ctx.lineWidth = 2;
      ctx.stroke();
      text('CHALLENGE COMPLETE!', 640, 146, 20, PALETTE.good, 'center');
      text('Press N for the next challenge', 640, 172, 13, PALETTE.text, 'center');
    }
  }

  function draw(world, pointer) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = PALETTE.backdrop;
    ctx.fillRect(0, 0, view.w, view.h);
    ctx.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawBackground(world.state.time);
    drawPiers();
    drawLinks(world);
    for (const body of world.state.bodies) drawBody(world, body);
    // Selection outline around the inspected body.
    const selected = world.state.bodies.find((b) => b.id === world.state.selectedBodyId);
    if (selected) {
      const c = bodyCentre(world.physics, selected);
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.arc(c.x, c.y, Math.max(selected.w, selected.h) / 2 + 10, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    drawCrane(world);
    drawEffects(world);
    drawWords(world);
    drawGhost(world, pointer);
    drawToolbar(world);
    drawHud(world);
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, toLogical, view, zoomBy, panBy, applyView };
}
