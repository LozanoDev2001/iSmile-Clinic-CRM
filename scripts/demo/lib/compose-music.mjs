// Synthesises an original, royalty-free ambient track (pads, arpeggio, soft drums) that builds toward the end, as a 16-bit stereo WAV.
import { writeFileSync } from "node:fs";

const SR = 44100;
const BPM = 88;
const BEAT = 60 / BPM;
const BAR = BEAT * 4;
// Cmaj9, Am9, Fmaj7(#11), Gsus/6, as MIDI notes.
const CHORDS = [
  [48, 55, 59, 62, 64],
  [45, 52, 55, 59, 60],
  [41, 48, 52, 57, 59],
  [43, 50, 55, 57, 62],
];
const ROOTS = [36, 33, 29, 31];
const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);
const smooth = (a, b, x) => Math.min(1, Math.max(0, (x - a) / (b - a)));

export function reverb(input, seed) {
  const combs = [1557, 1617, 1491, 1422, 1277, 1356].map((n) => ({ buf: new Float32Array(n + seed), i: 0, lp: 0 }));
  const allpasses = [556, 441].map((n) => ({ buf: new Float32Array(n + seed), i: 0 }));
  const out = new Float32Array(input.length);
  for (let n = 0; n < input.length; n++) {
    let sum = 0;
    for (const c of combs) {
      const y = c.buf[c.i];
      c.lp = y * 0.75 + c.lp * 0.25;
      c.buf[c.i] = input[n] + c.lp * 0.84;
      c.i = (c.i + 1) % c.buf.length;
      sum += y;
    }
    let y = sum / combs.length;
    for (const a of allpasses) {
      const b = a.buf[a.i];
      a.buf[a.i] = y + b * 0.5;
      y = b - y * 0.5;
      a.i = (a.i + 1) % a.buf.length;
    }
    out[n] = y;
  }
  return out;
}

export function composeMusic(durationSec, outPath) {
  const length = Math.ceil(durationSec * SR);
  const L = new Float32Array(length);
  const R = new Float32Array(length);
  const sendL = new Float32Array(length);
  const sendR = new Float32Array(length);
  let noise = 12345;
  const rand = () => ((noise = (noise * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff) * 2 - 1;

  const outroStart = durationSec - BAR * 1.5;
  for (let n = 0; n < length; n++) {
    const t = n / SR;
    const f = t / durationSec;
    const bar = Math.floor(t / BAR);
    const inBar = t - bar * BAR;
    const chord = CHORDS[bar % CHORDS.length];
    const prev = CHORDS[(bar + CHORDS.length - 1) % CHORDS.length];
    const xfade = smooth(0, 0.6, inBar);
    const brightness = 0.25 + 0.55 * smooth(0.1, 0.85, f);
    const intro = smooth(0, 4, t);
    const outro = 1 - smooth(durationSec - 3.5, durationSec - 0.05, t);

    // Pad: three detuned additive voices per chord tone, crossfaded at each bar line.
    let pad = 0;
    for (const [notes, gain] of [
      [chord, xfade],
      [prev, 1 - xfade],
    ]) {
      if (gain === 0) continue;
      for (const note of notes) {
        const base = hz(note);
        for (const detune of [-0.08, 0, 0.08]) {
          const ph = 2 * Math.PI * base * (1 + detune / 12) * t;
          pad += gain * (Math.sin(ph) + brightness * 0.45 * Math.sin(2 * ph) + brightness * brightness * 0.22 * Math.sin(3 * ph));
        }
      }
    }
    pad *= 0.018 * (0.85 + 0.15 * Math.sin(2 * Math.PI * 0.11 * t));

    // Arpeggio: chord tones up and down two octaves in eighth notes, ping-ponged.
    let arpL = 0;
    let arpR = 0;
    const arpLevel = smooth(0.12, 0.3, f) * (t < outroStart ? 1 : 0.6);
    if (arpLevel > 0) {
      const eighth = BEAT / 2;
      const k = Math.floor(t / eighth);
      const age = t - k * eighth;
      const pattern = [0, 1, 2, 3, 4, 3, 2, 1];
      const idx = pattern[k % pattern.length];
      const note = chord[idx] + 12 + (k % 16 >= 8 ? 12 : 0);
      const ph = 2 * Math.PI * hz(note) * age;
      const v = arpLevel * 0.09 * Math.exp(-age / 0.22) * (Math.sin(ph) + 0.3 * Math.sin(2 * ph) * Math.exp(-age / 0.08));
      if (k % 2) arpR += v;
      else arpL += v;
      arpL += v * 0.35;
      arpR += v * 0.35;
    }

    // Sub bass on each bar, entering a third of the way in.
    const bassLevel = smooth(0.32, 0.42, f) * outro;
    const bass = bassLevel * 0.11 * Math.sin(2 * Math.PI * hz(ROOTS[bar % ROOTS.length]) * t) * smooth(0, 0.08, inBar) * (0.7 + 0.3 * Math.exp(-inBar / 1.2));

    // Soft drums: hats from 35%, kick on 1 and 3 from 55%, four on the floor from 75%; out for the final bar and a half.
    let drums = 0;
    if (t < outroStart) {
      const beatPos = t / BEAT;
      const beatIdx = Math.floor(beatPos);
      const sinceBeat = (beatPos - beatIdx) * BEAT;
      const fourFloor = f > 0.75;
      if (f > 0.55 && (fourFloor || beatIdx % 2 === 0)) {
        const freq = 45 + 75 * Math.exp(-sinceBeat / 0.03);
        drums += (fourFloor ? 0.3 : 0.24) * Math.sin(2 * Math.PI * freq * sinceBeat) * Math.exp(-sinceBeat / 0.28);
      }
      const offbeat = ((beatPos + 0.5) % 1) * BEAT;
      if (f > 0.35) drums += 0.03 * smooth(0.35, 0.5, f) * rand() * Math.exp(-offbeat / 0.035);
    }

    const dryL = (pad + bass + drums) * intro + arpL;
    const dryR = (pad + bass + drums) * intro + arpR;
    L[n] = dryL * outro;
    R[n] = dryR * outro;
    sendL[n] = (pad * 0.6 + arpL) * intro;
    sendR[n] = (pad * 0.6 + arpR) * intro;
  }

  // Ping-pong delay on the arpeggio-heavy send, then a shared reverb.
  const delay = Math.round(BEAT * 0.75 * SR);
  for (let n = delay; n < length; n++) {
    sendL[n] += sendR[n - delay] * 0.32;
    sendR[n] += sendL[n - delay] * 0.32;
  }
  const wetL = reverb(sendL, 0);
  const wetR = reverb(sendR, 23);

  let peak = 0;
  for (let n = 0; n < length; n++) {
    L[n] = Math.tanh(L[n] + wetL[n] * 0.35);
    R[n] = Math.tanh(R[n] + wetR[n] * 0.35);
    peak = Math.max(peak, Math.abs(L[n]), Math.abs(R[n]));
  }
  writeWav(L, R, SR, 0.89 / peak, outPath);
}

// Writes a 16-bit stereo PCM WAV, scaling both channels by gain.
export function writeWav(L, R, sampleRate, gain, outPath) {
  const length = L.length;
  const data = Buffer.alloc(44 + length * 4);
  data.write("RIFF", 0);
  data.writeUInt32LE(36 + length * 4, 4);
  data.write("WAVEfmt ", 8);
  data.writeUInt32LE(16, 16);
  data.writeUInt16LE(1, 20);
  data.writeUInt16LE(2, 22);
  data.writeUInt32LE(sampleRate, 24);
  data.writeUInt32LE(sampleRate * 4, 28);
  data.writeUInt16LE(4, 32);
  data.writeUInt16LE(16, 34);
  data.write("data", 36);
  data.writeUInt32LE(length * 4, 40);
  for (let n = 0; n < length; n++) {
    data.writeInt16LE(Math.round(L[n] * gain * 32767), 44 + n * 4);
    data.writeInt16LE(Math.round(R[n] * gain * 32767), 46 + n * 4);
  }
  writeFileSync(outPath, data);
}
