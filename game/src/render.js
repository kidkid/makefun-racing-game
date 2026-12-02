// Drawing only: the world's state and the current screen in, pixels out. The 1280x720 field
// is scaled to fit the window and centred. The grass, the circuit, its curbs, the chequered
// start line, the trees and the grandstand never move, so they are painted once onto an
// off-screen canvas at boot; every frame blits that, then the pickups, the cars, the particles,
// the HUD, the minimap and the panels. Flat shapes and canvas text, no images.
import { FIELD, FONT, LAPS, PALETTE, ROAD_HALF, RUNOFF } from './config.js';
import { NITRO } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const MINIMAP = { x: 16, y: 596, width: 176, height: 104 };

function ordinal(n) {
  if (n === 1) return '1st';
  if (n === 2) return '2nd';
  if (n === 3) return '3rd';
  return `${n}th`;
}

export function createRenderer(canvas, track) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const fonts = new Map();

  // ---- the static circuit, painted once -------------------------------------
  const background = document.createElement('canvas');
  background.width = FIELD.width;
  background.height = FIELD.height;
  (function paintBackground() {
    const b = background.getContext('2d');
    b.fillStyle = PALETTE.grassA;
    b.fillRect(0, 0, FIELD.width, FIELD.height);
    b.globalAlpha = 0.3;
    b.fillStyle = PALETTE.grassB;
    for (let x = 0; x < FIELD.width; x += 120) b.fillRect(x, 0, 60, FIELD.height);
    b.globalAlpha = 1;

    const path = new Path2D();
    track.points.forEach((p, i) => {
      if (i === 0) path.moveTo(p.x, p.y);
      else path.lineTo(p.x, p.y);
    });
    path.closePath();

    // Run-off, then asphalt, then the white edges and the dashed centre line.
    b.lineJoin = 'round';
    b.lineCap = 'round';
    b.strokeStyle = PALETTE.runoff;
    b.lineWidth = (ROAD_HALF + 14) * 2;
    b.stroke(path);
    b.strokeStyle = PALETTE.asphalt;
    b.lineWidth = ROAD_HALF * 2;
    b.stroke(path);
    b.strokeStyle = PALETTE.asphaltEdge;
    b.lineWidth = 2;
    for (const side of [-1, 1]) {
      const edge = new Path2D();
      track.points.forEach((p, i) => {
        const nx = Math.cos(p.angle + Math.PI / 2) * side * (ROAD_HALF - 2);
        const ny = Math.sin(p.angle + Math.PI / 2) * side * (ROAD_HALF - 2);
        if (i === 0) edge.moveTo(p.x + nx, p.y + ny);
        else edge.lineTo(p.x + nx, p.y + ny);
      });
      edge.closePath();
      b.stroke(edge);
    }
    b.strokeStyle = PALETTE.centreDash;
    b.lineWidth = 2.5;
    b.setLineDash([18, 24]);
    b.stroke(path);
    b.setLineDash([]);

    // Red and white curbs along both edges.
    const step = 46;
    let curbIndex = 0;
    for (let d = 0; d < track.length; d += step) {
      const p = track.pointAt(d);
      for (const side of [-1, 1]) {
        const nx = Math.cos(p.angle + Math.PI / 2) * side * (ROAD_HALF + 4);
        const ny = Math.sin(p.angle + Math.PI / 2) * side * (ROAD_HALF + 4);
        b.save();
        b.translate(p.x + nx, p.y + ny);
        b.rotate(p.angle);
        b.fillStyle = (curbIndex + (side < 0 ? 1 : 0)) % 2 === 0 ? PALETTE.curbRed : PALETTE.curbWhite;
        b.fillRect(-step / 2, -4, step, 8);
        b.restore();
      }
      curbIndex += 1;
    }

    // The chequered start line across the asphalt at distance zero.
    const start = track.pointAt(0);
    b.save();
    b.translate(start.x, start.y);
    b.rotate(start.angle);
    const cols = 8;
    const rows = 2;
    const cw = (ROAD_HALF * 2) / cols;
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        b.fillStyle = (r + c) % 2 === 0 ? '#111111' : '#f5f5f5';
        b.fillRect(-ROAD_HALF + c * cw, -6 + r * 6, cw, 6);
      }
    }
    b.restore();

    // Tyre stacks guarding the bends, then the trees and the grandstand.
    for (const tire of track.tires) {
      b.fillStyle = PALETTE.tire;
      b.beginPath();
      b.arc(tire.x, tire.y, 11, 0, Math.PI * 2);
      b.fill();
      b.beginPath();
      b.arc(tire.x + 9, tire.y + 6, 8, 0, Math.PI * 2);
      b.fill();
      b.fillStyle = '#3a3d42';
      b.beginPath();
      b.arc(tire.x, tire.y, 4, 0, Math.PI * 2);
      b.fill();
    }
    for (const tree of track.trees) {
      b.fillStyle = PALETTE.treeDark;
      b.beginPath();
      b.arc(tree.x + 2, tree.y + 2, tree.r, 0, Math.PI * 2);
      b.fill();
      b.fillStyle = PALETTE.tree;
      b.beginPath();
      b.arc(tree.x, tree.y, tree.r, 0, Math.PI * 2);
      b.fill();
      b.fillStyle = '#5da24e';
      b.beginPath();
      b.arc(tree.x - tree.r * 0.3, tree.y - tree.r * 0.3, tree.r * 0.45, 0, Math.PI * 2);
      b.fill();
    }
    const stand = track.stand;
    b.save();
    b.translate(stand.x, stand.y);
    b.rotate(stand.angle);
    b.fillStyle = PALETTE.stand;
    b.fillRect(-80, -70, 160, 44);
    b.fillStyle = PALETTE.standRoof;
    b.fillRect(-84, -76, 168, 10);
    b.fillStyle = '#f4f7f5';
    b.font = 'bold 13px ' + FONT;
    b.textAlign = 'center';
    b.fillText('GRANDSTAND', 0, -42);
    b.restore();
  })();

  // ---- helpers ---------------------------------------------------------------
  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  function text(value, x, y, size, color, align, weight) {
    const key = `${weight || ''}${size}`;
    if (!fonts.has(key)) fonts.set(key, `${weight ? weight + ' ' : ''}${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align || 'left';
    context.fillText(value, x, y);
  }

  function shadowText(value, x, y, size, color, align, weight) {
    context.save();
    context.shadowColor = 'rgba(0,0,0,0.55)';
    context.shadowBlur = 0;
    context.shadowOffsetY = 2;
    text(value, x, y, size, color, align, weight);
    context.restore();
  }

  function drawCar(car, pos, now) {
    context.save();
    context.translate(pos.x, pos.y);
    context.rotate(pos.angle);
    // Wheels.
    context.fillStyle = '#101214';
    const w = car.length;
    const hw = 7;
    context.fillRect(-w / 2 + 2, -hw - 2, 8, 4);
    context.fillRect(-w / 2 + 2, hw - 2, 8, 4);
    context.fillRect(w / 2 - 10, -hw - 2, 8, 4);
    context.fillRect(w / 2 - 10, hw - 2, 8, 4);
    // Body and roof, with the driver's number on the roof.
    context.fillStyle = car.color;
    context.beginPath();
    context.roundRect(-w / 2, -hw, w, hw * 2, 4);
    context.fill();
    context.fillStyle = car.roof;
    context.beginPath();
    context.roundRect(-w / 2 + 5, -hw + 3.5, w - 13, hw * 2 - 7, 3);
    context.fill();
    context.fillStyle = '#1d2733';
    context.fillRect(w / 2 - 9, -hw + 4, 3.5, hw * 2 - 8);
    context.fillStyle = '#1d2733';
    context.font = `bold 9px ${FONT}`;
    context.textAlign = 'center';
    context.fillText(car.number, -1, 3.5);
    if (car.isPlayer) {
      context.strokeStyle = '#ffffff';
      context.lineWidth = 1.6;
      context.beginPath();
      context.roundRect(-w / 2, -hw, w, hw * 2, 4);
      context.stroke();
    }
    context.restore();

    // Nitro flame behind a boosting car.
    if (car.nitro > 0) {
      const back = pos.angle + Math.PI;
      const flicker = 12 + Math.sin(now * 40) * 4;
      const bx = pos.x + Math.cos(back) * (w / 2 + 2);
      const by = pos.y + Math.sin(back) * (w / 2 + 2);
      context.save();
      context.translate(bx, by);
      context.rotate(pos.angle);
      context.fillStyle = '#ff9d00';
      context.beginPath();
      context.moveTo(0, -4.5);
      context.lineTo(-flicker, 0);
      context.lineTo(0, 4.5);
      context.closePath();
      context.fill();
      context.fillStyle = '#ffe14d';
      context.beginPath();
      context.moveTo(0, -2.5);
      context.lineTo(-flicker * 0.55, 0);
      context.lineTo(0, 2.5);
      context.closePath();
      context.fill();
      context.restore();
    }

    // Name tag; the player gets a yellow marker so the eye finds them in the pack.
    context.font = `bold 10px ${FONT}`;
    context.textAlign = 'center';
    context.fillStyle = 'rgba(0,0,0,0.6)';
    context.fillText(car.name, pos.x + 1, pos.y - 15);
    context.fillStyle = car.isPlayer ? '#ffd23f' : '#f4f7f5';
    context.fillText(car.name, pos.x, pos.y - 16);
    if (car.isPlayer) {
      context.fillStyle = '#ffd23f';
      context.beginPath();
      context.moveTo(pos.x - 6, pos.y - 26);
      context.lineTo(pos.x + 6, pos.y - 26);
      context.lineTo(pos.x, pos.y - 19);
      context.closePath();
      context.fill();
    }
    if (car.oil > 0) {
      context.fillStyle = '#ffd23f';
      context.font = `bold 13px ${FONT}`;
      context.fillText('!', pos.x, pos.y - 30);
    }
  }

  function drawPickups(state, now) {
    for (const can of state.nitroCans) {
      if (!can.active) continue;
      const p = track.pointAt(can.s);
      const nx = Math.cos(p.angle + Math.PI / 2) * can.lateral;
      const ny = Math.sin(p.angle + Math.PI / 2) * can.lateral;
      const x = p.x + nx;
      const y = p.y + ny;
      const pulse = 1 + Math.sin(now * 5 + can.s) * 0.12;
      context.save();
      context.translate(x, y);
      context.scale(pulse, pulse);
      context.strokeStyle = 'rgba(55,200,255,0.8)';
      context.lineWidth = 2;
      context.beginPath();
      context.arc(0, 0, 13, 0, Math.PI * 2);
      context.stroke();
      context.fillStyle = '#37c8ff';
      context.beginPath();
      context.arc(0, 0, 9, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#ffffff';
      context.beginPath();
      context.moveTo(2, -6);
      context.lineTo(-3, 1);
      context.lineTo(0, 1);
      context.lineTo(-2, 6);
      context.lineTo(3, -1);
      context.lineTo(0, -1);
      context.closePath();
      context.fill();
      context.restore();
    }
    for (const slick of state.oilSlicks) {
      const p = track.pointAt(slick.s);
      const nx = Math.cos(p.angle + Math.PI / 2) * slick.lateral;
      const ny = Math.sin(p.angle + Math.PI / 2) * slick.lateral;
      context.fillStyle = PALETTE.oil;
      context.beginPath();
      context.ellipse(p.x + nx, p.y + ny, 22, 12, p.angle, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = 'rgba(120,90,255,0.5)';
      context.beginPath();
      context.ellipse(p.x + nx - 4, p.y + ny - 2, 8, 4, p.angle, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawParticles(state) {
    for (const p of state.particles) {
      context.globalAlpha = Math.max(0, p.life / p.maxLife);
      context.fillStyle = p.color;
      context.beginPath();
      context.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
  }

  function drawMinimap(state) {
    const box = MINIMAP;
    context.fillStyle = PALETTE.minimap;
    context.beginPath();
    context.roundRect(box.x, box.y, box.width, box.height, 8);
    context.fill();
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const p of track.points) {
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x;
      if (p.y > maxY) maxY = p.y;
    }
    const scale = Math.min((box.width - 16) / (maxX - minX), (box.height - 16) / (maxY - minY));
    const ox = box.x + 8 + ((box.width - 16) - (maxX - minX) * scale) / 2;
    const oy = box.y + 8 + ((box.height - 16) - (maxY - minY) * scale) / 2;
    context.strokeStyle = '#e8e8e8';
    context.lineWidth = 2.5;
    context.beginPath();
    track.points.forEach((p, i) => {
      const x = ox + (p.x - minX) * scale;
      const y = oy + (p.y - minY) * scale;
      if (i === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    });
    context.closePath();
    context.stroke();
    for (const car of state.cars) {
      const p = track.pointAt(car.s);
      const nx = Math.cos(p.angle + Math.PI / 2) * car.lateral;
      const ny = Math.sin(p.angle + Math.PI / 2) * car.lateral;
      const x = ox + (p.x + nx - minX) * scale;
      const y = oy + (p.y + ny - minY) * scale;
      context.fillStyle = car.color;
      context.beginPath();
      context.arc(x, y, car.isPlayer ? 4.5 : 3.5, 0, Math.PI * 2);
      context.fill();
      if (car.isPlayer) {
        context.strokeStyle = '#ffffff';
        context.lineWidth = 1.5;
        context.stroke();
      }
    }
    text('TRACK', box.x + 10, box.y + 14, 10, PALETTE.muted, 'left', 'bold');
  }

  function drawHud(state, formatTime) {
    const player = state.player;
    context.textBaseline = 'top';
    shadowText(`LAP ${Math.min(player.lap, LAPS)}/${LAPS}`, 24, 18, 30, PALETTE.text, 'left', 'bold');
    text(`RACE  ${formatTime(state.raceTime)}`, 24, 56, 16, PALETTE.text, 'left');
    const lapTime = state.raceTime - player.lapStart;
    text(`LAP  ${formatTime(state.phase === 'racing' ? lapTime : 0)}`, 24, 78, 16, PALETTE.text, 'left');
    text(`BEST  ${formatTime(player.bestLap)}`, 24, 100, 16, PALETTE.gold, 'left');

    shadowText(ordinal(player.rank), FIELD.width / 2, 12, 46, player.rank === 1 ? PALETTE.gold : PALETTE.text, 'center', 'bold');
    text('OF 6  ·  MEADOW RING', FIELD.width / 2, 62, 14, PALETTE.muted, 'center', 'bold');

    const kmh = Math.round(player.speed * 0.9);
    shadowText(String(kmh), FIELD.width - 24, 8, 52, PALETTE.text, 'right', 'bold');
    text('km/h', FIELD.width - 24, 62, 15, PALETTE.muted, 'right', 'bold');
    // Nitro stock: two canisters; the active boost drains as a bar.
    for (let i = 0; i < 2; i += 1) {
      const x = FIELD.width - 24 - i * 26;
      context.fillStyle = i < player.nitroStock ? '#37c8ff' : 'rgba(255,255,255,0.18)';
      context.beginPath();
      context.roundRect(x - 18, 88, 16, 20, 3);
      context.fill();
      context.fillStyle = '#ffffff';
      context.font = `bold 9px ${FONT}`;
      context.textAlign = 'center';
      context.fillText('N', x - 10, 101);
    }
    if (player.nitro > 0) {
      const w = 90 * (player.nitro / NITRO.duration);
      context.fillStyle = 'rgba(55,200,255,0.25)';
      context.fillRect(FIELD.width - 114, 112, 90, 6);
      context.fillStyle = '#37c8ff';
      context.fillRect(FIELD.width - 114, 112, w, 6);
    }
    if (player.oil > 0) {
      shadowText('OIL! SLIDING', FIELD.width / 2, 96, 18, '#ffd23f', 'center', 'bold');
    }

    drawMinimap(state);
    text('WASD / Arrows drive  ·  Space nitro  ·  P pause  ·  R restart  ·  M sound', FIELD.width - 16, FIELD.height - 22, 13, PALETTE.muted, 'right');
    context.textBaseline = 'alphabetic';
  }

  function drawPanel(title, lines, prompt) {
    const width = 660;
    const lineHeight = 32;
    const height = 150 + lines.length * lineHeight + 62;
    const x = (FIELD.width - width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = 'rgba(10, 16, 20, 0.82)';
    context.beginPath();
    context.roundRect(x, y, width, height, 14);
    context.fill();
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.stroke();
    context.textBaseline = 'alphabetic';
    shadowText(title, FIELD.width / 2, y + 74, 46, PALETTE.text, 'center', 'bold');
    for (let i = 0; i < lines.length; i += 1) {
      text(lines[i], FIELD.width / 2, y + 132 + i * lineHeight, 20, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 30, 22, PALETTE.gold, 'center', 'bold');
  }

  /** Paint one frame: the circuit, the cars, then the HUD or a panel for the screen. */
  function draw(state, screen, best, formatTime, now) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    context.drawImage(background, 0, 0);
    drawPickups(state, now);
    drawParticles(state);
    for (const car of state.cars) {
      const pos = track.pointAt(car.s);
      const nx = Math.cos(pos.angle + Math.PI / 2) * car.lateral;
      const ny = Math.sin(pos.angle + Math.PI / 2) * car.lateral;
      drawCar(car, { x: pos.x + nx, y: pos.y + ny, angle: pos.angle + car.drift }, now);
    }

    if (screen === SCREEN_TITLE) {
      const lines = [
        'Six cars. Three laps. One winding meadow circuit.',
        'Brake early for the hairpin, grab the blue nitro cans,',
        'and mind the oil slicks — they will spin you sideways.',
        '',
      ];
      if (best && best.total > 0) lines[3] = `Your best race: ${formatTime(best.total)}  ·  best lap ${formatTime(best.lap)}`;
      else lines[3] = 'No race yet — set the first time on the board.';
      drawPanel('MEADOW RING GP', lines, 'Click or press Space to start');
      return;
    }

    drawHud(state, formatTime);

    if (state.phase === 'countdown') {
      const n = Math.max(1, Math.ceil(state.countT));
      shadowText(String(n), FIELD.width / 2, FIELD.height / 2 - 90, 150, '#ffd23f', 'center', 'bold');
      shadowText('GET READY', FIELD.width / 2, FIELD.height / 2 + 70, 30, PALETTE.text, 'center', 'bold');
    } else if (state.phase === 'racing' && state.raceTime < 0.9) {
      shadowText('GO!', FIELD.width / 2, FIELD.height / 2 - 90, 150, '#22c55e', 'center', 'bold');
    }
    if (state.flashT > 0) {
      context.globalAlpha = Math.min(1, state.flashT);
      shadowText(state.flashText, FIELD.width / 2, 150, 52, PALETTE.gold, 'center', 'bold');
      context.globalAlpha = 1;
    }

    if (screen === SCREEN_PAUSED) {
      drawPanel('PAUSED', ['The pack is waiting for you.'], 'Press P to resume');
    } else if (screen === SCREEN_OVER) {
      const player = state.player;
      const lines = [
        `Total time  ${formatTime(player.finishTime)}`,
        `Best lap  ${formatTime(player.bestLap)}`,
      ];
      player.lapTimes.forEach((t, i) => lines.push(`Lap ${i + 1}  ${formatTime(t)}`));
      const title = ordinal(player.rank) === '1st' ? 'YOU WIN THE MEADOW RING!' : `FINISHED ${ordinal(player.rank).toUpperCase()} OF 6`;
      drawPanel(title, lines, 'Press Space to race again');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
