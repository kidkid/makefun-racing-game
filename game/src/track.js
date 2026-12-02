// The circuit: one closed loop built from a Catmull-Rom spline through twelve seeded control
// points around an ellipse, so every seed draws the same family of track — a wobbly ring with
// a tight hairpin and a fast kink — and ?seed=N always rebuilds the same one. The spline is
// sampled into a table with cumulative arc length, so pointAt(distance) and curvatureAt(distance)
// are cheap lookups the physics and the renderer share. Decorations (trees, the grandstand, tyre
// stacks) are seeded too and kept clear of the asphalt.
import { FIELD } from './config.js';

const CONTROL_POINTS = 12;
const SAMPLES_PER_SEGMENT = 32;
const CENTRE = { x: 640, y: 372 };
const ELLIPSE = { rx: 470, ry: 252 };
/** The shape of the ring before the seed's jitter: 1.0 is the plain ellipse. */
const SHAPE = [1.0, 0.88, 0.97, 1.06, 0.9, 1.02, 0.84, 0.95, 1.07, 0.89, 1.0, 0.93];

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return {
    x: 0.5 * (2 * p1.x + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
    y: 0.5 * (2 * p1.y + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
  };
}

export function createTrack(random) {
  const control = [];
  for (let i = 0; i < CONTROL_POINTS; i += 1) {
    const angle = (i / CONTROL_POINTS) * Math.PI * 2;
    const scale = SHAPE[i] * (0.96 + random() * 0.08);
    control.push({
      x: CENTRE.x + Math.cos(angle) * ELLIPSE.rx * scale,
      y: CENTRE.y + Math.sin(angle) * ELLIPSE.ry * scale,
    });
  }

  const points = [];
  for (let i = 0; i < CONTROL_POINTS; i += 1) {
    const p0 = control[(i - 1 + CONTROL_POINTS) % CONTROL_POINTS];
    const p1 = control[i];
    const p2 = control[(i + 1) % CONTROL_POINTS];
    const p3 = control[(i + 2) % CONTROL_POINTS];
    for (let j = 0; j < SAMPLES_PER_SEGMENT; j += 1) {
      points.push(catmullRom(p0, p1, p2, p3, j / SAMPLES_PER_SEGMENT));
    }
  }
  const count = points.length;

  // Arc length, tangent angle and signed curvature at every sample.
  const cum = new Float64Array(count + 1);
  const angles = new Float64Array(count);
  const curvature = new Float64Array(count);
  for (let i = 0; i < count; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % count];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    angles[i] = Math.atan2(dy, dx);
    cum[i + 1] = cum[i] + Math.hypot(dx, dy);
  }
  const length = cum[count];
  for (let i = 0; i < count; i += 1) {
    const prev = angles[(i - 1 + count) % count];
    const next = angles[(i + 1) % count];
    let turn = next - prev;
    while (turn > Math.PI) turn -= Math.PI * 2;
    while (turn < -Math.PI) turn += Math.PI * 2;
    // The turn spans two segments (i-1 and i); at the loop's wrap the earlier one lies a
    // whole lap behind, so its cumulative length is shifted by the track length.
    const prevCum = i === 0 ? cum[count - 1] - length : cum[i - 1];
    const seg = cum[i + 1] - prevCum;
    curvature[i] = turn / (seg || 1);
  }

  function indexAt(distance) {
    let d = distance % length;
    if (d < 0) d += length;
    let lo = 0;
    let hi = count;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cum[mid + 1] < d) lo = mid + 1;
      else hi = mid;
    }
    const i = Math.min(lo, count - 1);
    const span = cum[i + 1] - cum[i] || 1;
    return { i, t: (d - cum[i]) / span };
  }

  /** Track point, tangent angle and curvature at arc distance `distance` along the loop. */
  function pointAt(distance) {
    const { i, t } = indexAt(distance);
    const a = points[i];
    const b = points[(i + 1) % count];
    return {
      x: a.x + (b.x - a.x) * t,
      y: a.y + (b.y - a.y) * t,
      angle: angles[i],
      curvature: curvature[i],
    };
  }

  function curvatureAt(distance) {
    return pointAt(distance).curvature;
  }

  /** The sharpest bend in the next `ahead` units: what the autopilot brakes for. */
  function maxCurvatureAhead(distance, ahead) {
    let worst = 0;
    const steps = 8;
    for (let k = 1; k <= steps; k += 1) {
      const c = Math.abs(curvatureAt(distance + (ahead * k) / steps));
      if (c > worst) worst = c;
    }
    return worst;
  }

  /** The racing line's lateral offset at `distance`: inside of the bend ahead. */
  function racingLine(distance) {
    const ahead = curvatureAt(distance + 90);
    return Math.max(-16, Math.min(16, -ahead * 1400));
  }

  function distanceToTrack(x, y) {
    let best = Infinity;
    for (let i = 0; i < count; i += 1) {
      const dx = points[i].x - x;
      const dy = points[i].y - y;
      const d = dx * dx + dy * dy;
      if (d < best) best = d;
    }
    return Math.sqrt(best);
  }

  // Decorations, seeded and kept off the asphalt (72 units clear of the centreline).
  const trees = [];
  for (let n = 0; n < 46; n += 1) {
    const x = 30 + random() * (FIELD.width - 60);
    const y = 70 + random() * (FIELD.height - 110);
    if (distanceToTrack(x, y) > 72) trees.push({ x, y, r: 9 + random() * 9 });
  }
  const tires = [];
  for (let n = 0; n < 3; n += 1) {
    const d = length * (0.22 + n * 0.27);
    const p = pointAt(d);
    const nx = Math.cos(p.angle + Math.PI / 2);
    const ny = Math.sin(p.angle + Math.PI / 2);
    const side = n % 2 === 0 ? 1 : -1;
    tires.push({ x: p.x + nx * 52 * side, y: p.y + ny * 52 * side });
  }
  const stand = pointAt(length * 0.5);
  const standAngle = stand.angle;

  return {
    points,
    length,
    pointAt,
    curvatureAt,
    maxCurvatureAhead,
    racingLine,
    trees,
    tires,
    stand: { x: stand.x, y: stand.y, angle: standAngle },
  };
}
