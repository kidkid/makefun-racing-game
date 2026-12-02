// The screenshot scenes behind ?shot=start|play|action|end. Each one plays the real rules
// forward from a fresh race, steered by the same autopilot the rivals use, so the frame is what
// a short race really looks like and the same seed always gives the same frame.
import { STEP } from './config.js';
import { EVENT_FINISH } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

/** Drive the player's car the way a good rival would, at 93% pace so the pack stays around
 *  it for the screenshots: full throttle, brake for bends, nitro on straights. */
function playerAutopilot(world) {
  return world.autopilotInput(world.state.player, 0.93);
}

function simulate(world, seconds, until) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const drive = playerAutopilot(world);
    const events = world.step(STEP, drive);
    if (until && until(world, events)) break;
  }
}

/**
 * Set `world` to the named scene and return the screen to draw over it. Any other name is the
 * title scene: the six cars lined up on the grid under the title panel.
 */
export function stageShot(name, world) {
  if (name !== 'play' && name !== 'action' && name !== 'end') {
    // The title shows the demo race circulating behind the panel: track, cars and all.
    world.reset('demo');
    return { screen: SCREEN_TITLE };
  }

  world.reset('countdown');
  // Skip the lights: the shot is the race itself.
  world.state.phase = 'racing';
  world.state.raceTime = 0;

  if (name === 'end') {
    simulate(world, 150, (w, events) => (events & EVENT_FINISH) !== 0 && w.state.player.finished);
    return { screen: SCREEN_OVER };
  }

  // Race into the middle of lap 2, in the pack: stop when a rival is right ahead of the player.
  simulate(world, 45, (w) => {
    const p = w.state.player;
    if (p.lap < 2) return false;
    for (const car of w.state.cars) {
      if (car.isPlayer) continue;
      const gap = car.s - p.s;
      if (gap > 0 && gap < 90) return true;
    }
    return false;
  });

  if (name === 'action') {
    // Stage the overtake: the player, nitro lit, tucked right behind the car ahead.
    const p = world.state.player;
    let ahead = null;
    for (const car of world.state.cars) {
      if (car.isPlayer) continue;
      const gap = car.s - p.s;
      if (gap > 0 && (ahead === null || gap < ahead.s - p.s)) ahead = car;
    }
    if (ahead) {
      p.s = ahead.s - 46;
      p.lateral = ahead.lateral;
    }
    p.nitroStock = 1;
    p.nitro = 2.4;
    simulate(world, 0.9);
  }
  return { screen: SCREEN_PLAY };
}
