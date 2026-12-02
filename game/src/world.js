// The race rules and state, with no drawing and no browser in it: the six cars, their arcade
// physics, laps, timing, nitro cans, oil slicks and particles. step() advances one fixed step
// and returns what happened as bit flags, so the caller can react without the world knowing
// about screens or sound. A car follows the track by arc distance and lateral offset: steering
// moves it sideways, and a corner shoves it outward, so braking early for a bend is what keeps
// a car on the asphalt. Nothing here allocates after createWorld returns.
import {
  CORNER_PUSH, COUNTDOWN, DRIVERS, GRIP, KMH_SCALE, LAPS, MAX_DRIFT, NITRO, OIL, OIL_GRIP,
  PICKUP_RADIUS, PLAYER, ROAD_HALF, RUNOFF, STEP, STEER_POWER,
} from './config.js';

export const EVENT_BEEP = 1;
export const EVENT_GO = 2;
export const EVENT_LAP = 4;
export const EVENT_FINISH = 8;
export const EVENT_NITRO = 16;
export const EVENT_OIL = 32;
export const EVENT_PICKUP = 64;

const NITRO_SPOTS = [0.14, 0.38, 0.61, 0.85];
const NITRO_LATERAL = [14, -14, 14, -14];
const OIL_SPOTS = [0.27, 0.52, 0.79];
const OIL_LATERAL = [-12, 12, -12];
const MAX_PARTICLES = 240;

function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

/** Shortest signed distance between two arc positions on a loop of `length`. */
function arcDelta(a, b, length) {
  let d = a - b;
  while (d > length / 2) d -= length;
  while (d < -length / 2) d += length;
  return d;
}

export function createWorld(random, track) {
  const length = track.length;
  const cars = DRIVERS.map((d, i) => ({
    ...d,
    index: i,
    s: 0,
    lateral: 0,
    latVel: 0,
    speed: 0,
    drift: 0,
    lapMark: -1,
    lap: 1,
    lapStart: 0,
    lapTimes: [],
    bestLap: 0,
    finished: false,
    finishTime: 0,
    nitro: 0,
    nitroStock: 0,
    oil: 0,
    oilCooldown: 0,
    mistake: 0,
    mistakeTimer: 6 + random() * 8,
    rank: i + 1,
    offroad: false,
    scraping: false,
  }));
  const player = cars[0];

  const nitroCans = NITRO_SPOTS.map((f, i) => ({
    s: f * length,
    lateral: NITRO_LATERAL[i],
    active: true,
    respawn: 0,
  }));
  const oilSlicks = OIL_SPOTS.map((f, i) => ({
    s: f * length,
    lateral: OIL_LATERAL[i],
  }));
  const particles = [];

  const state = {
    cars,
    player,
    nitroCans,
    oilSlicks,
    particles,
    phase: 'demo',
    countT: COUNTDOWN,
    countShown: COUNTDOWN,
    raceTime: 0,
    flashText: '',
    flashT: 0,
    finishedAt: 0,
  };

  function addParticle(x, y, vx, vy, life, size, color) {
    if (particles.length >= MAX_PARTICLES) particles.shift();
    particles.push({ x, y, vx, vy, life, maxLife: life, size, color });
  }

  function carPosition(car) {
    const p = track.pointAt(car.s);
    const nx = Math.cos(p.angle + Math.PI / 2);
    const ny = Math.sin(p.angle + Math.PI / 2);
    return { x: p.x + nx * car.lateral, y: p.y + ny * car.lateral, angle: p.angle + car.drift };
  }

  function gridCars() {
    // Rivals ahead, the player last: rows of two, 38 units apart, just behind the line.
    const order = [1, 2, 3, 4, 5, 0];
    order.forEach((carIndex, row) => {
      const car = cars[carIndex];
      car.s = -46 - row * 38;
      car.lateral = row % 2 === 0 ? -14 : 14;
      car.latVel = 0;
      car.speed = 0;
      car.drift = 0;
      car.lapMark = -1;
      car.lap = 1;
      car.lapStart = 0;
      car.lapTimes = [];
      car.bestLap = 0;
      car.finished = false;
      car.finishTime = 0;
      car.nitro = 0;
      car.nitroStock = 0;
      car.oil = 0;
      car.oilCooldown = 0;
      car.mistake = 0;
      car.rank = row + 1;
    });
  }

  function reset(phase) {
    gridCars();
    for (const can of nitroCans) {
      can.active = true;
      can.respawn = 0;
    }
    particles.length = 0;
    state.phase = phase;
    state.countT = COUNTDOWN;
    state.countShown = COUNTDOWN;
    state.raceTime = 0;
    state.flashText = '';
    state.flashT = 0;
    state.finishedAt = 0;
  }

  /** Steering, throttle and braking for one car from its own racing line and the bend ahead.
   *  `skill` scales the target speed: the screenshot autopilot drives at 0.93 to stay in the
   *  pack, the rivals at 1. */
  function autopilotInput(car, skill) {
    const ahead = track.maxCurvatureAhead(car.s, 150);
    const cornerSpeed = Math.sqrt(520 / Math.max(ahead, 0.0004));
    let target = Math.min(car.maxSpeed, cornerSpeed) * (skill === undefined ? 1 : skill);
    if (!car.isPlayer) {
      // Rubber band: a rival behind the player hurries, one ahead eases off.
      const gap = player.s - car.s;
      target *= 1 + clamp(gap / 4000, -0.04, 0.05);
    }
    if (car.mistake > 0) target *= 0.62;
    const line = track.racingLine(car.s + 60);
    const steer = clamp((line - car.lateral) * 0.05 - car.latVel * 0.03, -1, 1);
    const useNitro = car.nitroStock > 0 && car.nitro <= 0 && ahead < 0.002 && car.speed > 190;
    return {
      throttle: car.speed < target ? 1 : 0,
      brake: car.speed > target + 14 ? 1 : 0,
      steer,
      useNitro,
    };
  }

  function useNitro(car) {
    if (car.nitroStock <= 0 || car.nitro > 0) return false;
    car.nitroStock -= 1;
    car.nitro = NITRO.duration;
    return true;
  }

  function driveCar(car, input, dt) {
    if (car.finished) {
      // A finished car cruises on, out of the way.
      input = { throttle: car.speed < 150 ? 1 : 0, brake: 0, steer: 0, useNitro: false };
    }
    if (input.useNitro) useNitro(car);
    if (car.nitro > 0) car.nitro = Math.max(0, car.nitro - dt);
    if (car.oil > 0) car.oil = Math.max(0, car.oil - dt);
    if (car.oilCooldown > 0) car.oilCooldown = Math.max(0, car.oilCooldown - dt);

    const top = car.maxSpeed * (car.nitro > 0 ? NITRO.speedFactor : 1)
      * (Math.abs(car.lateral) > ROAD_HALF ? PLAYER.offroadFactor : 1);
    const accel = (car.isPlayer ? PLAYER.accel : car.accel) * (car.nitro > 0 ? NITRO.accelFactor : 1);
    if (input.throttle) car.speed += accel * Math.max(0, 1 - car.speed / top) * dt;
    if (input.brake) car.speed = Math.max(0, car.speed - PLAYER.brake * dt);
    car.speed = Math.max(0, car.speed - PLAYER.drag * dt * (car.speed / car.maxSpeed));
    if (car.speed > top) car.speed -= (car.speed - top) * 1.4 * dt;
    if (Math.abs(car.lateral) > ROAD_HALF) car.speed = Math.max(0, car.speed - 240 * dt);

    // Steering moves the car sideways; a corner shoves it outward; grip bleeds the slide.
    const steerAuthority = 0.35 + 0.65 * Math.min(1, car.speed / car.maxSpeed);
    const steerScale = car.oil > 0 ? 0.5 : 1;
    car.latVel += input.steer * STEER_POWER * steerAuthority * steerScale * dt;
    const curvature = track.curvatureAt(car.s);
    car.latVel -= curvature * car.speed * car.speed * CORNER_PUSH * dt;
    car.latVel *= Math.exp(-(car.oil > 0 ? OIL_GRIP : GRIP) * dt);
    car.lateral += car.latVel * dt;
    car.s += car.speed * dt;
    car.drift = clamp(Math.atan2(car.latVel, Math.max(car.speed, 40)), -MAX_DRIFT, MAX_DRIFT);
    car.offroad = Math.abs(car.lateral) > ROAD_HALF;
    car.scraping = false;
    if (Math.abs(car.lateral) > ROAD_HALF + RUNOFF) {
      car.lateral = Math.sign(car.lateral) * (ROAD_HALF + RUNOFF);
      car.latVel = -car.latVel * 0.3;
      car.speed *= 1 - 0.9 * dt;
      car.scraping = true;
    }
    return car;
  }

  function bumpCars() {
    for (let i = 0; i < cars.length; i += 1) {
      for (let j = i + 1; j < cars.length; j += 1) {
        const a = cars[i];
        const b = cars[j];
        const ds = arcDelta(a.s, b.s, length);
        const dl = a.lateral - b.lateral;
        if (Math.abs(ds) < 26 && Math.abs(dl) < 16) {
          const push = (16 - Math.abs(dl)) / 2 + 1;
          const dir = dl >= 0 ? 1 : -1;
          a.lateral += dir * push;
          b.lateral -= dir * push;
          const avg = (a.speed + b.speed) / 2;
          a.speed += (avg - a.speed) * 0.25;
          b.speed += (avg - b.speed) * 0.25;
        }
      }
    }
  }

  function spawnExhaust(car, dt) {
    const pos = carPosition(car);
    if (car.nitro > 0) {
      const back = pos.angle + Math.PI;
      const bx = pos.x + Math.cos(back) * 16;
      const by = pos.y + Math.sin(back) * 16;
      addParticle(bx, by, Math.cos(back) * 60 + (random() - 0.5) * 40, Math.sin(back) * 60 + (random() - 0.5) * 40, 0.28, 5 + random() * 3, random() < 0.5 ? '#ff9d00' : '#ffe14d');
      addParticle(bx, by, Math.cos(back) * 30, Math.sin(back) * 30, 0.2, 3, '#7dd7ff');
    } else if (car.offroad && car.speed > 60 && random() < 0.5) {
      addParticle(pos.x + (random() - 0.5) * 14, pos.y + (random() - 0.5) * 14, (random() - 0.5) * 30, (random() - 0.5) * 30, 0.5, 4 + random() * 3, '#a98f68');
    }
    if (car.scraping) {
      addParticle(pos.x, pos.y, (random() - 0.5) * 120, (random() - 0.5) * 120, 0.25, 2.5, '#fff3a0');
    }
  }

  function checkPickups(car) {
    let events = 0;
    for (const can of nitroCans) {
      if (!can.active) continue;
      if (Math.abs(arcDelta(car.s, can.s, length)) < PICKUP_RADIUS && Math.abs(car.lateral - can.lateral) < 22) {
        can.active = false;
        can.respawn = NITRO.respawn;
        car.nitroStock = Math.min(2, car.nitroStock + 1);
        events |= EVENT_PICKUP;
        if (car.isPlayer) events |= EVENT_NITRO;
        const pos = carPosition(car);
        for (let k = 0; k < 10; k += 1) {
          addParticle(pos.x, pos.y, (random() - 0.5) * 160, (random() - 0.5) * 160, 0.4, 3, '#37c8ff');
        }
      }
    }
    if (car.oilCooldown <= 0 && car.oil <= 0) {
      for (const slick of oilSlicks) {
        if (Math.abs(arcDelta(car.s, slick.s, length)) < OIL.radius && Math.abs(car.lateral - slick.lateral) < OIL.radius) {
          car.speed *= OIL.slowFactor;
          car.latVel += (random() - 0.5) * 2 * OIL.wobble;
          car.oil = OIL.effect;
          car.oilCooldown = OIL.cooldown;
          events |= EVENT_OIL;
          break;
        }
      }
    }
    return events;
  }

  function updateRanks() {
    const order = [...cars].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.s - a.s;
    });
    order.forEach((car, i) => {
      car.rank = i + 1;
    });
  }

  function crossLine(car) {
    const mark = Math.floor(car.s / length);
    if (mark <= car.lapMark) return 0;
    car.lapMark = mark;
    if (mark === 0) return 0; // First crossing is the race start, not a lap.
    const lapTime = state.raceTime - car.lapStart;
    car.lapStart = state.raceTime;
    if (mark >= LAPS) {
      car.finished = true;
      car.finishTime = state.raceTime;
      car.lapTimes.push(lapTime);
      if (lapTime > 0 && (car.bestLap === 0 || lapTime < car.bestLap)) car.bestLap = lapTime;
      return EVENT_FINISH;
    }
    car.lap = mark + 1;
    car.lapTimes.push(lapTime);
    if (lapTime > 0 && (car.bestLap === 0 || lapTime < car.bestLap)) car.bestLap = lapTime;
    return EVENT_LAP;
  }

  function stepParticles(dt) {
    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 1 - 2 * dt;
      p.vy *= 1 - 2 * dt;
    }
  }

  /**
   * One fixed step. `input` is the player's { throttle, brake, steer, useNitro } (ignored in
   * the demo and during the countdown). Returns EVENT_* flags for sounds and flashes.
   */
  function step(dt, input) {
    let events = 0;
    if (state.flashT > 0) state.flashT = Math.max(0, state.flashT - dt);

    if (state.phase === 'demo') {
      for (const car of cars) {
        const ai = autopilotInput(car);
        ai.throttle = car.speed < 195 ? 1 : 0;
        driveCar(car, ai, dt);
        spawnExhaust(car, dt);
      }
      bumpCars();
      stepParticles(dt);
      return events;
    }

    if (state.phase === 'countdown') {
      state.countT -= dt;
      const shown = Math.max(0, Math.ceil(state.countT));
      if (shown !== state.countShown) {
        state.countShown = shown;
        events |= EVENT_BEEP;
      }
      if (state.countT <= 0) {
        state.phase = 'racing';
        state.raceTime = 0;
        for (const car of cars) car.lapStart = 0;
        events |= EVENT_GO;
      }
      return events;
    }

    if (state.phase === 'racing' || state.phase === 'finished') {
      if (state.phase === 'racing') state.raceTime += dt;
      for (const car of cars) {
        if (!car.isPlayer) {
          if (car.mistakeTimer > 0) {
            car.mistakeTimer -= dt;
            if (car.mistakeTimer <= 0) {
              car.mistake = 1.6;
              car.mistakeTimer = 7 + random() * 9;
            }
          }
          if (car.mistake > 0) car.mistake = Math.max(0, car.mistake - dt);
        }
        const drive = car.isPlayer ? input : autopilotInput(car);
        driveCar(car, drive, dt);
        spawnExhaust(car, dt);
        events |= checkPickups(car);
        if (state.phase === 'racing') {
          const crossed = crossLine(car);
          // Only the player's lap and finish are events: a rival crossing the line is not
          // news, and must never end the player's race.
          if (car.isPlayer) events |= crossed;
          if (car.isPlayer && (crossed & EVENT_LAP)) {
            state.flashText = car.lap === LAPS ? 'FINAL LAP' : `LAP ${car.lap}`;
            state.flashT = 1.6;
          }
          if (car.isPlayer && (crossed & EVENT_FINISH)) {
            state.phase = 'finished';
            state.finishedAt = state.raceTime;
            state.flashText = 'FINISH!';
            state.flashT = 2.2;
            updateRanks();
            return events | EVENT_FINISH;
          }
        }
      }
      bumpCars();
      updateRanks();
      stepParticles(dt);
    }
    return events;
  }

  function formatTime(seconds) {
    if (!Number.isFinite(seconds) || seconds <= 0) return '--:--.---';
    const m = Math.floor(seconds / 60);
    const s = seconds - m * 60;
    return `${m}:${s.toFixed(3).padStart(6, '0')}`;
  }

  reset('demo');
  return {
    state,
    reset,
    step,
    carPosition,
    autopilotInput,
    formatTime,
    kmh: (car) => Math.round(car.speed * KMH_SCALE),
  };
}
