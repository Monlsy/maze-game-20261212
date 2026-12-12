// Every sound in the game, synthesized with WebAudio oscillators — no audio files,
// no network. The context is created on the first user gesture (browsers block audio
// before one), and every call is a no-op while sound is off or the context is absent,
// so the screenshot scenes stay silent.
let context = null;
let muted = false;

function audio() {
  if (muted) return null;
  try {
    if (context === null) context = new (window.AudioContext || window.webkitAudioContext)();
    if (context.state === 'suspended') void context.resume();
    return context;
  } catch {
    return null;
  }
}

function tone(freq, seconds, type, volume, when, slideTo) {
  const ctx = audio();
  if (ctx === null) return;
  const start = ctx.currentTime + (when ?? 0);
  const oscillator = ctx.createOscillator();
  const gain = ctx.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(freq, start);
  if (slideTo) oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), start + seconds);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
  oscillator.connect(gain);
  gain.connect(ctx.destination);
  oscillator.start(start);
  oscillator.stop(start + seconds + 0.05);
}

export function isMuted() {
  return muted;
}

export function toggleMute() {
  muted = !muted;
  return muted;
}

/** A soft footstep tick. */
export function playStep() {
  tone(190, 0.07, 'triangle', 0.05, 0, 140);
}

/** A dull thud against stone. */
export function playBump() {
  tone(90, 0.09, 'sine', 0.12, 0, 55);
}

/** An ember's bright two-note chime. */
export function playPickup() {
  tone(880, 0.12, 'sine', 0.12, 0);
  tone(1318, 0.18, 'sine', 0.1, 0.07);
}

/** A key's little jingle. */
export function playKey() {
  tone(1046, 0.09, 'triangle', 0.12, 0);
  tone(1568, 0.09, 'triangle', 0.1, 0.06);
  tone(2093, 0.16, 'triangle', 0.08, 0.12);
}

/** A torch catching: a warm rising whoosh. */
export function playTorch() {
  tone(220, 0.35, 'sawtooth', 0.05, 0, 660);
  tone(440, 0.3, 'sine', 0.07, 0.05, 880);
}

/** A heavy door grinding open. */
export function playDoor() {
  tone(140, 0.4, 'sawtooth', 0.09, 0, 70);
  tone(70, 0.35, 'square', 0.05, 0.05, 45);
}

/** A spike trap: a sharp sting and a low thud. */
export function playTrap() {
  tone(320, 0.16, 'square', 0.11, 0, 90);
  tone(65, 0.25, 'sine', 0.16, 0.02, 40);
}

/** A level cleared: a short rising arpeggio. */
export function playLevelClear() {
  [523, 659, 784, 1046].forEach((freq, i) => tone(freq, 0.22, 'triangle', 0.12, i * 0.09));
}

/** The run won: a longer fanfare over a warm low chord. */
export function playVictory() {
  tone(130, 1.6, 'sine', 0.1, 0);
  tone(196, 1.6, 'sine', 0.07, 0);
  [523, 659, 784, 1046, 1318, 1568].forEach((freq, i) => tone(freq, 0.35, 'triangle', 0.12, i * 0.11));
}
