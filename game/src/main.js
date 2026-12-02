// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s steps
// (several in a slow frame, none in a fast one), and the renderer paints what is there. The game
// moves between four screens: title, play, paused and race over; the countdown lives inside play.
//
// ?seed=N fixes the track and the rivals. ?shot=start|play|action|end (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets window.__shotReady.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createTrack } from './track.js';
import { createWorld, EVENT_BEEP, EVENT_FINISH, EVENT_GO, EVENT_LAP, EVENT_NITRO, EVENT_OIL, EVENT_PICKUP } from './world.js';
import { ACTION_CONFIRM, ACTION_NITRO, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const track = createTrack(createRandom(seed));
const world = createWorld(createRandom(seed + 1), track);
const renderer = createRenderer(canvas, track);
const audio = createAudio();

function readBest() {
  try {
    const raw = window.localStorage.getItem(BEST_KEY);
    if (!raw) return { total: 0, lap: 0 };
    const parsed = JSON.parse(raw);
    return { total: parsed.total || 0, lap: parsed.lap || 0 };
  } catch {
    return { total: 0, lap: 0 };
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, JSON.stringify(value));
  } catch {
    // Storage can be off (private windows): the best race then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  const best = readBest();
  let painted = 0;
  function paint(now) {
    renderer.draw(world.state, scene.screen, best, world.formatTime, now / 1000);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes.
  function announce(message) {
    status.textContent = message;
  }

  function startRace() {
    world.reset('countdown');
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Race starting. Three laps, six cars.');
  }

  function endRace() {
    screen = SCREEN_OVER;
    const player = world.state.player;
    if (player.finishTime > 0 && (best.total === 0 || player.finishTime < best.total)) {
      best = { total: player.finishTime, lap: player.bestLap };
      saveBest(best);
    }
    audio.finish();
    announce(`Finished ${player.rank} of 6. Total time ${world.formatTime(player.finishTime)}.`);
  }

  function handleEvents(events) {
    if (events & EVENT_BEEP) audio.beep(false);
    if (events & EVENT_GO) {
      audio.beep(true);
      announce('Go!');
    } else if (events & EVENT_NITRO) {
      audio.pickup();
      announce('Nitro picked up. Press Space to boost.');
    } else if (events & EVENT_PICKUP) {
      audio.pickup();
    } else if (events & EVENT_OIL) {
      audio.oil();
      announce('Oil slick! Sliding.');
    }
    if (events & EVENT_LAP) announce(`Lap ${world.state.player.lap} of 3.`);
    if (events & EVENT_FINISH) endRace();
  }

  // Space is both "start" and "nitro": the press is queued here and spent by the next
  // simulation step, so it is never lost and never fires twice.
  let nitroQueued = false;

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_RESTART && screen === SCREEN_PLAY) {
      startRace();
      return;
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) {
      audio.unlock();
      startRace();
    } else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Racing.');
    }
    if (actions & ACTION_NITRO) nitroQueued = true;
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, input.drive());
      return;
    }
    if (screen !== SCREEN_PLAY) return;
    const drive = input.drive();
    if (nitroQueued) {
      drive.useNitro = true;
      nitroQueued = false;
    }
    if (world.state.phase === 'racing' || world.state.phase === 'countdown') {
      handleEvents(world.step(STEP, drive));
    }
    audio.engine(world.state.player.speed, world.state.player.maxSpeed, world.state.phase === 'racing');
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best, world.formatTime, now / 1000);
  }

  // Leaving the tab pauses a running race rather than letting the pack drive off unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });
  window.addEventListener('keydown', (event) => {
    if (event.code === 'KeyM') {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
  });

  announce('Meadow Ring GP. Press Space or click to start the race.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
