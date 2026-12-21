// Original, project-owned score and sound effects for the iSmile commercial (PRODUCTION-PLAN.md §9): 80 BPM, D major,
// felt piano, string pad, soft pulse and low-string lift, laid out bar by bar from a cue sheet. Writes music and SFX stems.
import { reverb, writeWav } from "../lib/compose-music.mjs";

export const SR = 48000;
export const BPM = 80;
export const BEAT = 60 / BPM;
export const BAR = BEAT * 4;

const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);
const clamp01 = (x) => Math.min(1, Math.max(0, x));

// Pad voicings (MIDI); the first note is the bass root.
const CHORDS = {
  I: [50, 57, 61, 64, 66],
  vi: [47, 54, 57, 61, 62],
  IV: [43, 50, 54, 57, 59],
  V: [45, 52, 54, 57, 62],
  iii: [42, 49, 52, 57, 61],
};

// Felt piano: inharmonic partials, softer and shorter upper partials, a gentle hammer attack.
function piano(buf, start, midi, velocity, length = 4.5) {
  const f = hz(midi);
  const n0 = Math.round(start * SR);
  const n1 = Math.min(buf.length, n0 + Math.round(length * SR));
  const decay = 1.6 + 2.4 * clamp01((72 - midi) / 30);
  const partials = [1, 2, 3, 4, 5, 6, 7].map((k) => ({
    f: k * f * Math.sqrt(1 + 0.0003 * k * k),
    a: (velocity * 0.9 + 0.1) ** (k * 0.35) / k ** 1.6,
    d: decay / (1 + 0.55 * (k - 1)),
  }));
  for (let n = Math.max(0, n0); n < n1; n++) {
    const t = (n - n0) / SR;
    const env = clamp01(t / 0.006) * clamp01((length - t) / 0.4);
    let v = 0;
    for (const p of partials) v += p.a * Math.exp(-t / p.d) * Math.sin(2 * Math.PI * p.f * t);
    buf[n] += 0.11 * velocity * env * v;
  }
}

// Bell-like chime (inharmonic bell ratios, long decay).
function chime(buf, start, midi, level) {
  const f = hz(midi);
  const n0 = Math.round(start * SR);
  const ratios = [
    [1, 1, 4.5],
    [2.76, 0.45, 2.2],
    [5.4, 0.25, 1.2],
    [8.93, 0.12, 0.6],
  ];
  for (let n = n0; n < Math.min(buf.length, n0 + 6 * SR); n++) {
    const t = (n - n0) / SR;
    let v = 0;
    for (const [r, a, d] of ratios) v += a * Math.exp(-t / d) * Math.sin(2 * Math.PI * f * r * t);
    buf[n] += level * clamp01(t / 0.003) * v;
  }
}

// A deterministic noise source shared by the percussion and whooshes.
function noiseGen(seed) {
  let s = seed;
  return () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff) * 2 - 1;
}

// Band-limited noise swell: rises to its peak at `peak` seconds after start, then falls away.
function swell(buf, start, duration, peak, level, cutoff, seed) {
  const rand = noiseGen(seed);
  const n0 = Math.round(start * SR);
  const a = 1 - Math.exp((-2 * Math.PI * cutoff) / SR);
  let lp1 = 0;
  let lp2 = 0;
  for (let n = Math.max(0, n0); n < Math.min(buf.length, n0 + duration * SR); n++) {
    const t = (n - n0) / SR;
    const env = t < peak ? (t / peak) ** 2 : Math.exp(-(t - peak) / (0.18 * duration));
    lp1 += a * (rand() - lp1);
    lp2 += a * (lp1 - lp2);
    buf[n] += level * env * (lp1 - lp2 * 0.6);
  }
}

// Felt kick: a soft pitched thump.
function kick(buf, start, level) {
  const n0 = Math.round(start * SR);
  let phase = 0;
  for (let n = n0; n < Math.min(buf.length, n0 + 0.5 * SR); n++) {
    const t = (n - n0) / SR;
    phase += (2 * Math.PI * (48 + 52 * Math.exp(-t / 0.035))) / SR;
    buf[n] += level * Math.sin(phase) * Math.exp(-t / 0.16) * clamp01(t / 0.004);
  }
}

// Brushed shaker: short high-passed noise.
function shaker(buf, start, level, rand) {
  const n0 = Math.round(start * SR);
  let prev = 0;
  for (let n = n0; n < Math.min(buf.length, n0 + 0.09 * SR); n++) {
    const t = (n - n0) / SR;
    const x = rand();
    buf[n] += level * (x - prev) * Math.exp(-t / 0.03) * clamp01(t / 0.008);
    prev = x;
  }
}

// Sub swell into a downbeat: a low sine that crescendos, then a soft impact on the beat.
function subSwell(buf, downbeat, level) {
  const n0 = Math.round((downbeat - 1.6) * SR);
  for (let n = Math.max(0, n0); n < Math.min(buf.length, n0 + 4.2 * SR); n++) {
    const t = (n - n0) / SR;
    const env = t < 1.6 ? (t / 1.6) ** 3 : Math.exp(-(t - 1.6) / 0.9);
    buf[n] += level * env * Math.sin(2 * Math.PI * hz(26) * t);
  }
  kick(buf, downbeat, level * 1.3);
}

// Renders a cue sheet: bars[i] = { chord, pad, piano: "motif"|"sparse"|"arp"|"hold"|null, pulse: 0|1|2, low, high }.
export function renderScore({ bars, events = [], tail = 0 }) {
  const duration = bars.length * BAR + tail;
  const length = Math.ceil(duration * SR);
  const pad = new Float32Array(length);
  const keys = new Float32Array(length);
  const drums = new Float32Array(length);
  const rand = noiseGen(7);

  // String pad: detuned additive voices with a slow swell, crossfaded between bars.
  for (let n = 0; n < length; n++) {
    const t = n / SR;
    const i = Math.min(bars.length - 1, Math.floor(t / BAR));
    const inBar = t - i * BAR;
    const cur = bars[i];
    const prev = bars[Math.max(0, i - 1)];
    const x = i === 0 ? 1 : clamp01(inBar / 0.9);
    let v = 0;
    for (const [bar, g] of [
      [cur, x],
      [prev, 1 - x],
    ]) {
      if (!g || !bar.pad) continue;
      const notes = CHORDS[bar.chord];
      for (let k = 0; k < notes.length; k++) {
        const base = hz(notes[k] + (k === 0 ? 0 : 12));
        for (const det of [-0.07, 0, 0.07]) {
          const ph = 2 * Math.PI * base * (1 + det / 12) * t + k;
          v += g * bar.pad * (Math.sin(ph) + 0.32 * Math.sin(2 * ph) + 0.1 * Math.sin(3 * ph));
        }
        if (bar.low && k === 0) v += g * bar.low * 2.2 * Math.sin(2 * Math.PI * base * t) * (1 + 0.2 * Math.sin(2 * Math.PI * 5.2 * t));
      }
    }
    pad[n] = 0.011 * v * (0.9 + 0.1 * Math.sin(2 * Math.PI * 0.13 * t));
  }

  bars.forEach((bar, i) => {
    const t0 = i * BAR;
    const notes = CHORDS[bar.chord];
    const top = notes.slice(1).map((m) => m + 24 + (bar.high ? 12 : 0));
    if (bar.piano) piano(keys, t0, notes[0] + 12, 0.45, bar.piano === "hold" ? 9 : 4.5);
    if (bar.piano === "motif") {
      const order = i % 2 ? [3, 1, 2, 0] : [2, 3, 1, 0];
      [0, 1.5, 2, 3].forEach((b, j) => piano(keys, t0 + b * BEAT, top[order[j]], j === 0 ? 0.55 : 0.4));
    } else if (bar.piano === "sparse") {
      piano(keys, t0 + 0.02, top[3], 0.45);
      piano(keys, t0 + 2 * BEAT, top[1], 0.35);
    } else if (bar.piano === "arp") {
      const seq = [0, 1, 2, 3, 2, 1, 2, 3];
      seq.forEach((k, j) => piano(keys, t0 + j * (BEAT / 2), top[k] - 12, j % 2 ? 0.28 : 0.36, 2.5));
    } else if (bar.piano === "hold") {
      top.forEach((m, j) => piano(keys, t0 + j * 0.06, m - (j > 2 ? 12 : 0), 0.4, 9));
    }
    if (bar.pulse) {
      for (let b = 0; b < 4; b++) {
        if (b === 0 || (bar.pulse > 1 && b === 2)) kick(drums, t0 + b * BEAT, 0.32);
        shaker(drums, t0 + b * BEAT + BEAT / 2, 0.05, rand);
        if (bar.pulse > 1) shaker(drums, t0 + b * BEAT, 0.025, rand);
      }
    }
  });

  for (const e of events) {
    if (e.type === "note") piano(keys, e.at, e.midi, e.velocity ?? 0.6, 4);
    if (e.type === "sub") subSwell(drums, e.at, 0.38);
  }

  // Reverb on pad and piano; drums stay mostly dry.
  const send = new Float32Array(length);
  for (let n = 0; n < length; n++) send[n] = pad[n] * 0.7 + keys[n];
  const wetL = reverb(send, 0);
  const wetR = reverb(send, 23);
  const L = new Float32Array(length);
  const R = new Float32Array(length);
  for (let n = 0; n < length; n++) {
    const t = n / SR;
    const fadeOut = clamp01((duration - t) / 1.5);
    const dry = pad[n] + keys[n] + drums[n];
    L[n] = Math.tanh((dry + wetL[n] * 0.45 + keys[n] * 0.08) * fadeOut);
    R[n] = Math.tanh((dry + wetR[n] * 0.45 - keys[n] * 0.08) * fadeOut);
  }
  return { L, R };
}

// Renders the SFX stem: { type: "whoosh"|"breath"|"chime"|"tock", at }.
export function renderSfx(cues, duration) {
  const length = Math.ceil(duration * SR);
  const mono = new Float32Array(length);
  for (const [i, c] of cues.entries()) {
    if (c.type === "breath") swell(mono, c.at - 0.3, 0.6, 0.27, 0.16, 2500, 11 + i);
    if (c.type === "whoosh") swell(mono, c.at - 0.45, 0.9, 0.42, 0.14, 1800, 31 + i);
    if (c.type === "chime") chime(mono, c.at, 86, 0.09);
    if (c.type === "tock") kick(mono, c.at, 0.12);
  }
  const wetL = reverb(mono, 5);
  const wetR = reverb(mono, 29);
  const L = new Float32Array(length);
  const R = new Float32Array(length);
  for (let n = 0; n < length; n++) {
    L[n] = mono[n] + wetL[n] * 0.5;
    R[n] = mono[n] + wetR[n] * 0.5;
  }
  return { L, R };
}

export function saveStem({ L, R }, outPath) {
  let peak = 1e-9;
  for (let n = 0; n < L.length; n++) peak = Math.max(peak, Math.abs(L[n]), Math.abs(R[n]));
  // Stems are normalised to -1 dBFS peak; final loudness is set in the mix.
  writeWav(L, R, SR, 0.89 / peak, outPath);
}
