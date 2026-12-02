// Tiny synthesised sound: no audio files, no network. A low engine hum whose pitch follows
// the player's speed, countdown beeps, a pickup blip and a finish arpeggio, all through one
// lazily created AudioContext so nothing plays before the first gesture. M toggles mute.

export function createAudio() {
  let context = null;
  let engine = null;
  let engineGain = null;
  let muted = false;

  function ensure() {
    if (context) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      context = new AC();
      engine = context.createOscillator();
      engine.type = 'sawtooth';
      engine.frequency.value = 55;
      engineGain = context.createGain();
      engineGain.gain.value = 0;
      const filter = context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      engine.connect(filter);
      filter.connect(engineGain);
      engineGain.connect(context.destination);
      engine.start();
      return true;
    } catch {
      return false;
    }
  }

  function unlock() {
    if (ensure() && context.state === 'suspended') context.resume().catch(() => {});
  }

  function tone(freq, when, length, volume, type) {
    if (!context || muted) return;
    try {
      const osc = context.createOscillator();
      osc.type = type || 'square';
      osc.frequency.value = freq;
      const gain = context.createGain();
      gain.gain.setValueAtTime(volume, context.currentTime + when);
      gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + when + length);
      osc.connect(gain);
      gain.connect(context.destination);
      osc.start(context.currentTime + when);
      osc.stop(context.currentTime + when + length + 0.02);
    } catch {
      // Sound is garnish: a failure here never stops the race.
    }
  }

  return {
    unlock,
    toggleMute() {
      muted = !muted;
      if (engineGain) engineGain.gain.value = 0;
      return muted;
    },
    isMuted() {
      return muted;
    },
    /** Engine pitch follows speed; silent on the title screen. */
    engine(speed, top, racing) {
      if (!context || muted || !engineGain) return;
      const target = racing ? 0.028 + 0.05 * Math.min(1, speed / top) : 0;
      engineGain.gain.setTargetAtTime(target, context.currentTime, 0.08);
      engine.frequency.setTargetAtTime(52 + 165 * Math.min(1, speed / top), context.currentTime, 0.08);
    },
    beep(final) {
      tone(final ? 880 : 440, 0, final ? 0.5 : 0.16, 0.12);
    },
    pickup() {
      tone(660, 0, 0.09, 0.1);
      tone(990, 0.07, 0.12, 0.1);
    },
    oil() {
      tone(140, 0, 0.25, 0.12, 'sawtooth');
    },
    finish() {
      [523, 659, 784, 1047].forEach((freq, i) => tone(freq, i * 0.13, 0.22, 0.12));
    },
  };
}
