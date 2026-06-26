// Lightweight Web Audio SFX for Inbox: Cipher. No assets, all synthesized.
// Safe on SSR (guards window) and respects a mute flag.

let ctx: AudioContext | null = null;
let muted = false;

function ac(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

export function setMuted(m: boolean) {
  muted = m;
}
export function isMuted() {
  return muted;
}

type Wave = OscillatorType;

function blip(freq: number, dur: number, type: Wave, gain = 0.05, when = 0) {
  const c = ac();
  if (!c || muted) return;
  const t = c.currentTime + when;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.005);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(c.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

function noise(dur: number, gain = 0.04) {
  const c = ac();
  if (!c || muted) return;
  const n = Math.floor(c.sampleRate * dur);
  const buf = c.createBuffer(1, n, c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < n; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const src = c.createBufferSource();
  src.buffer = buf;
  const g = c.createGain();
  g.gain.value = gain;
  const f = c.createBiquadFilter();
  f.type = "highpass";
  f.frequency.value = 1200;
  src.connect(f).connect(g).connect(c.destination);
  src.start();
}

export const sfx = {
  type() {
    blip(420 + Math.random() * 120, 0.04, "square", 0.03);
  },
  click() {
    blip(660, 0.05, "triangle", 0.05);
  },
  open() {
    blip(520, 0.06, "sine", 0.05);
    blip(780, 0.06, "sine", 0.04, 0.04);
  },
  trash() {
    noise(0.14, 0.05);
  },
  send() {
    blip(600, 0.05, "sine", 0.05);
    blip(900, 0.07, "sine", 0.05, 0.05);
  },
  error() {
    blip(200, 0.12, "sawtooth", 0.05);
    blip(150, 0.14, "sawtooth", 0.05, 0.08);
  },
  alarm() {
    blip(330, 0.1, "square", 0.05);
    blip(247, 0.12, "square", 0.05, 0.1);
  },
  success() {
    [523, 659, 784, 1047].forEach((f, i) => blip(f, 0.12, "triangle", 0.06, i * 0.08));
  },
  buy() {
    blip(880, 0.05, "sine", 0.05);
    blip(1320, 0.08, "sine", 0.05, 0.05);
  },
  // mechanical keyboard keypress: short click + tiny pitched body
  key() {
    noise(0.02, 0.05);
    blip(180 + Math.random() * 90, 0.02, "square", 0.025);
  },
  // incoming-mail notification bell (two-tone chime)
  bell() {
    blip(988, 0.12, "sine", 0.06);
    blip(1319, 0.16, "sine", 0.055, 0.1);
  },
  // CRT/laptop boot-up hum (low rising tone + soft sweep)
  boot() {
    const c = ac();
    if (!c || muted) return;
    const t = c.currentTime;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(70, t);
    osc.frequency.exponentialRampToValueAtTime(120, t + 0.7);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.06, t + 0.1);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
    osc.connect(g).connect(c.destination);
    osc.start(t);
    osc.stop(t + 0.95);
    blip(523, 0.08, "triangle", 0.04, 0.55);
    blip(784, 0.1, "triangle", 0.04, 0.66);
  },
};
