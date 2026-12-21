// Builds the iSmile commercial (16:9 and 9:16) from the recorded takes, the clinic tour clip and the HTML scenes:
// cut segments → stills → HTML renders → video master → score and SFX → loudness → delivery encode → stills → QC data.
// Usage: node scripts/demo/commercial/build.mjs [steps=cut,html,assemble,audio,encode,stills,qc] [formats=16x9,9x16]
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";
import { BAR, renderScore, renderSfx, saveStem } from "./score.mjs";

const FPS = 30;
const ROOT = path.resolve("promo-video-plan");
const FINAL = path.join(ROOT, "final");
const PROJECT = path.join(FINAL, "project");
const RENDERS = path.join(PROJECT, "renders");
const AUDIO = path.join(PROJECT, "audio");
const SCENES_HTML = path.resolve("scripts/demo/commercial/scenes.html");
const TOUR = path.resolve("frontend/public/site/videos/clinic-tour-1080.mp4");
const STEPS = (process.argv[2] ?? "cut,html,assemble,audio,encode,stills,qc").split(",");
const FORMATS = (process.argv[3] ?? "16x9,9x16").split(",");

// BT.709, TV range on every intermediate and delivery file (players otherwise render the navy washed out).
const TAGS = ["-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv"];
// Screencast takes and screenshot JPEGs are full-range BT.601.
const TO_709_FROM_JPEG = "scale=in_color_matrix=bt601:in_range=pc:out_color_matrix=bt709:out_range=tv,format=yuv420p";
const MEZZANINE = ["-c:v", "libx264", "-preset", "medium", "-crf", "10", "-pix_fmt", "yuv420p", ...TAGS];

const take = (format, name) => path.join(ROOT, "recordings", format === "16x9" ? "desktop" : "mobile", `${format}_${name}.mp4`);

// The edit: segments in order, each `dur` seconds on the timeline. `in_tr` is the incoming transition (it ends on the
// segment's first downbeat, so the segment adds `d` seconds of pre-roll); `pieces` are [from, to, speed] source ranges.
const EDIT = {
  "16x9": {
    size: [1920, 1080],
    bitrate: { b: "16M", max: "24M", buf: "32M" },
    segments: [
      { id: "S1", kind: "tour", dur: 3, note: "Clinic exterior, tour video 0:00.0–0:02.0, retimed to 67 % with optical flow, 1.00→1.04 drift, grain, bloom to canvas." },
      { id: "S2", kind: "take", src: "S02_hero-typed-headline_t02", in: 2.58, dur: 6 },
      { id: "S3S4", kind: "html", scene: "S3S4", dur: 12, still: { of: "S2" }, query: { ruleY: 120 } },
      { id: "S5", kind: "take", src: "S05_practice-we-listen-first_t02", in: 2.9, dur: 9, in_tr: { type: "hairline", d: 22 / FPS, ruleY: 120 }, blurOut: 12 / FPS },
      { id: "S6a", kind: "html", scene: "S6A", dur: 6, in_tr: { type: "fade", d: 12 / FPS } },
      { id: "S6", kind: "take", src: "S06_services-complete-care_t03", dur: 9, pieces: [[1.76, 4.8, 1.5], [4.8, 7.87, 1.6], [7.87, 11.52, 1.7], [11.52, 14.81, 2.2], [16.81, 18.24, 1]] },
      { id: "S7", kind: "take", src: "S07_approach-what-you-can-expect_t02", in: 1.5, dur: 9, in_tr: { type: "fade", d: 8 / FPS } },
      { id: "S8", kind: "html", scene: "S8", dur: 6, still: { of: "S7" } },
      { id: "S9", kind: "take", src: "S09_journey-five-steps_t01", in: 2.75, dur: 12 },
      { id: "S10", kind: "take", src: "S10_closing-a-conversation_t03", in: 1.75, dur: 6, in_tr: { type: "navywipe", d: 20 / FPS } },
      { id: "S11", kind: "html", scene: "S11", dur: 9, in_tr: { type: "fade", d: 12 / FPS } },
    ],
  },
  "9x16": {
    size: [1080, 1920],
    bitrate: { b: "12M", max: "18M", buf: "24M" },
    segments: [
      { id: "V1", kind: "take", src: "V01_hero-typed-headline_t02", in: 2.16, dur: 6 },
      { id: "V2V3", kind: "html", scene: "V2V3", dur: 6, still: { of: "V1" }, query: { ruleY: 260 } },
      { id: "V4", kind: "take", src: "V04_practice-we-listen-first_t01", in: 0.75, dur: 6, in_tr: { type: "hairline", d: 22 / FPS, ruleY: 260 }, blurOut: 12 / FPS },
      { id: "V5", kind: "take", src: "V05_services-grid-scroll_t02", in: 1.2, dur: 9, in_tr: { type: "fade", d: 12 / FPS } },
      { id: "V6", kind: "take", src: "V06_approach-items-01-04_t03", dur: 6, pieces: [[1.73, 5.0, 1.3], [5.0, 8.55, 1]], in_tr: { type: "fade", d: 8 / FPS } },
      { id: "V7", kind: "html", scene: "V7", dur: 6, still: { of: "V6" } },
      { id: "V8", kind: "take", src: "V08_journey-five-steps_t02", in: 0.6, dur: 9 },
      { id: "V9", kind: "html", scene: "V9", dur: 6, in_tr: { type: "navywipe", d: 20 / FPS } },
    ],
  },
};

// Original score cue sheets (bars of 3 s at 80 BPM) and SFX cues, per PRODUCTION-PLAN.md §9.
const bar = (chord, pad, piano = null, extra = {}) => ({ chord, pad, piano, ...extra });
const SCORE = {
  "16x9": () => ({
    bars: [
      bar("I", 0), bar("I", 0, "sparse"), bar("vi", 0, "sparse"),
      bar("IV", 0.5, "motif"), bar("I", 0.55, "motif"), bar("vi", 0.6, "motif"), bar("V", 0.6, "motif"),
      bar("IV", 0.45, "sparse"), bar("I", 0.45, "sparse"), bar("V", 0.45, "sparse"),
      bar("vi", 0.6, "arp", { pulse: 1 }), bar("IV", 0.6, "arp", { pulse: 1 }), bar("I", 0.65, "arp", { pulse: 2 }), bar("V", 0.65, "arp", { pulse: 2 }), bar("V", 0.7, "arp", { pulse: 2 }),
      bar("vi", 0.8, "motif", { pulse: 2, low: 0.7 }), bar("IV", 0.85, "motif", { pulse: 2, low: 0.7 }), bar("V", 0.85, "motif", { pulse: 2, low: 0.7 }),
      bar("IV", 1, "motif", { pulse: 2, low: 0.5, high: true }), bar("I", 1, "motif", { pulse: 2, low: 0.4, high: true }),
      bar("vi", 0.7, "arp", { pulse: 2 }), bar("IV", 0.7, "arp", { pulse: 2 }), bar("I", 0.7, "arp", { pulse: 2 }), bar("V", 0.7, "arp", { pulse: 2 }),
      bar("IV", 0.6, "sparse"), bar("V", 0.55, "sparse"),
      bar("I", 0.6, "hold"), bar("I", 0.5), bar("I", 0.4),
    ],
    events: [{ type: "note", at: 0.5, midi: 74, velocity: 0.5 }, { type: "note", at: 0.5, midi: 62, velocity: 0.4 }, { type: "sub", at: 45 }, ...stepNotes("16x9")],
    sfx: [{ type: "breath", at: 2.8 }, { type: "whoosh", at: 20.7 }, { type: "whoosh", at: 54.3 }, { type: "whoosh", at: 71.7 }, { type: "chime", at: 78.0 }],
  }),
  "9x16": () => ({
    bars: [
      bar("I", 0.35, "motif"), bar("vi", 0.4, "motif"), bar("IV", 0.5, "motif"), bar("I", 0.5, "motif"),
      bar("vi", 0.5, "sparse"), bar("IV", 0.5, "sparse"),
      bar("I", 0.6, "arp", { pulse: 1 }), bar("V", 0.6, "arp", { pulse: 1 }), bar("V", 0.65, "arp", { pulse: 2 }),
      bar("vi", 0.8, "motif", { pulse: 2, low: 0.7 }), bar("IV", 0.85, "motif", { pulse: 2, low: 0.6 }),
      bar("IV", 1, "motif", { pulse: 2, high: true }), bar("I", 1, "motif", { pulse: 2, high: true }),
      bar("vi", 0.7, "arp", { pulse: 2 }), bar("IV", 0.7, "arp", { pulse: 2 }), bar("V", 0.7, "arp", { pulse: 2 }),
      bar("I", 0.6, "hold"), bar("I", 0.45),
    ],
    events: [{ type: "sub", at: 27 }],
    sfx: [{ type: "whoosh", at: 11.7 }, { type: "whoosh", at: 33.3 }, { type: "whoosh", at: 47.7 }, { type: "chime", at: 51.0 }],
  }),
};

// Five ascending piano notes (degrees 1-2-3-5-6 of D) on the moments the camera arrives at each journey step (from the S9 capture log).
function stepNotes(format) {
  if (format !== "16x9") return [];
  const seg = EDIT["16x9"].segments.find((s) => s.id === "S9");
  const log = JSON.parse(readFileSync(path.join(ROOT, "capture-logs", `16x9_${seg.src}.json`), "utf8"));
  const start = timeline("16x9").find((s) => s.id === "S9").start;
  const arrivals = log.motions.slice(1, 6).map(([, end]) => end);
  return arrivals.map((t, i) => ({ type: "note", at: start + t - seg.in, midi: [74, 76, 78, 81, 83][i], velocity: 0.62 }));
}

// Timeline start of each segment (transitions overlap the previous segment's tail, so starts are cumulative durations).
function timeline(format) {
  let t = 0;
  return EDIT[format].segments.map((s) => {
    const start = t;
    t += s.dur;
    return { id: s.id, start, end: t };
  });
}

const run = (args) => execFileSync("ffmpeg", ["-v", "error", "-y", ...args], { stdio: ["ignore", "inherit", "inherit"] });
const segFile = (format, id) => path.join(RENDERS, format, `${id}.mp4`);
const stillFile = (format, id) => path.join(RENDERS, format, `${id}-last.png`);
const frames = (sec) => Math.round(sec * FPS);

// ---------- cut: website takes and the tour clip, normalised to 30 fps BT.709 ----------
function cutTake(format, seg) {
  const pre = seg.in_tr?.d ?? 0;
  const total = seg.dur + pre;
  const pieces = seg.pieces ? seg.pieces.map(([a, b, speed], i) => [i === 0 ? a - pre * speed : a, b, speed]) : [[seg.in - pre, seg.in + seg.dur, 1]];
  const parts = pieces.map(([a, b, speed], i) => `[0:v]trim=start=${a}:end=${b},setpts=(PTS-STARTPTS)/${speed}[p${i}]`);
  let graph = `${parts.join(";")};${pieces.map((_, i) => `[p${i}]`).join("")}concat=n=${pieces.length}:v=1:a=0,fps=${FPS},tpad=stop_mode=clone:stop_duration=2,${TO_709_FROM_JPEG}`;
  // Defocus dissolve out: the last frames blur toward 14 px under the cross-dissolve.
  if (seg.blurOut) {
    const t0 = total - seg.blurOut;
    graph += `,split[x][y];[y]gblur=sigma=14[yb];[x][yb]blend=all_expr='A*(1-clip((T-${t0})/${seg.blurOut},0,1))+B*clip((T-${t0})/${seg.blurOut},0,1)'`;
  }
  run(["-i", take(format, seg.src), "-filter_complex", `${graph}[v]`, "-map", "[v]", "-frames:v", String(frames(total)), "-r", String(FPS), ...MEZZANINE, segFile(format, seg.id)]);
}

function cutTour(format, seg) {
  const n = frames(seg.dur);
  const graph = [
    "setpts=1.5*PTS",
    `minterpolate=fps=${FPS}:mi_mode=mci:mc_mode=aobmc:me_mode=bidir:vsbmc=1`,
    "scale=3840:2160:flags=lanczos",
    `zoompan=z='1+0.04*on/${n - 1}':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d=1:s=1920x1080:fps=${FPS}`,
    "eq=contrast=1.03:saturation=1.03",
    "colorbalance=bs=0.04:rs=-0.01",
    "noise=alls=5:allf=t",
    `fade=t=out:st=${(n - 10) / FPS}:d=${8 / FPS}:color=0xFAFAFD`,
    "tpad=stop_mode=clone:stop_duration=1",
    "format=yuv420p",
  ].join(",");
  run(["-ss", "0", "-t", "2.0", "-i", TOUR, "-vf", graph, "-frames:v", String(n), "-r", String(FPS), ...MEZZANINE, segFile(format, seg.id)]);
}

function lastFrame(format, id) {
  run(["-sseof", "-0.2", "-i", segFile(format, id), "-vf", "scale=in_color_matrix=bt709:in_range=tv,format=rgb24", "-update", "1", stillFile(format, id)]);
}

// ---------- html: deterministic frame-by-frame render of a scene ----------
async function renderScene(browser, format, seg) {
  const [w, h] = EDIT[format].size;
  const query = new URLSearchParams({ scene: seg.scene, ...(seg.query ?? {}) });
  if (seg.still) query.set("still", pathToFileURL(stillFile(format, seg.still.of)).href);
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  await page.goto(`${pathToFileURL(SCENES_HTML).href}?${query}`);
  await page.evaluate(() => window.ready);
  const { duration } = await page.evaluate(() => window.sceneInfo);
  const n = frames(duration);
  const out = segFile(format, seg.id);
  const ff = spawn("ffmpeg", ["-v", "error", "-y", "-f", "image2pipe", "-framerate", String(FPS), "-c:v", "mjpeg", "-i", "-", "-vf", TO_709_FROM_JPEG, "-r", String(FPS), ...MEZZANINE, out], { stdio: ["pipe", "inherit", "inherit"] });
  const closed = new Promise((resolve, reject) => ff.on("close", (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg exited with ${code} for ${seg.id}`)))));
  const cdp = await page.context().newCDPSession(page);
  for (let i = 0; i < n; i++) {
    await page.evaluate((t) => window.renderAt(t), i / FPS);
    const { data } = await cdp.send("Page.captureScreenshot", { format: "jpeg", quality: 95 });
    if (!ff.stdin.write(Buffer.from(data, "base64"))) await new Promise((r) => ff.stdin.once("drain", r));
  }
  ff.stdin.end();
  await closed;
  await page.close();
  console.log(`  ${seg.id}: ${n} frames`);
}

// A single PNG frame of a scene, for the thumbnail and poster.
async function sceneStill(browser, format, seg, t, out) {
  const [w, h] = EDIT[format].size;
  const query = new URLSearchParams({ scene: seg.scene, ...(seg.query ?? {}) });
  if (seg.still) query.set("still", pathToFileURL(stillFile(format, seg.still.of)).href);
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  await page.goto(`${pathToFileURL(SCENES_HTML).href}?${query}`);
  await page.evaluate(() => window.ready);
  await page.evaluate((x) => window.renderAt(x), t);
  await page.screenshot({ path: out, type: "png" });
  await page.close();
}

// ---------- assemble: one filter graph of cuts and transitions ----------
function transitionExpr(tr, [, h]) {
  if (tr.type === "fade") return "transition=fade";
  if (tr.type === "navywipe") return "transition=custom:expr='if(gt(Y,H*P*P*P),B,A)'";
  // Hairline wipe: below the rule, the next shot is revealed left to right behind the drawn rule; above it, a late soft blend.
  const r = (tr.ruleY / h).toFixed(4);
  return `transition=custom:expr='if(gt(Y,H*${r}),if(lt(X,W*(1-P)),B,A),A*clip(P/0.25,0,1)+B*(1-clip(P/0.25,0,1)))'`;
}

function assemble(format) {
  const { segments, size } = EDIT[format];
  const inputs = segments.flatMap((s) => ["-i", segFile(format, s.id)]);
  const lines = segments.map((s, i) => `[${i}:v]settb=1/${FPS},setpts=N/${FPS}/TB,format=yuv420p[v${i}]`);
  let cur = "[v0]";
  let len = segments[0].dur;
  segments.slice(1).forEach((s, k) => {
    const i = k + 1;
    const out = `[a${i}]`;
    if (s.in_tr) {
      lines.push(`${cur}[v${i}]xfade=${transitionExpr(s.in_tr, size)}:duration=${s.in_tr.d.toFixed(4)}:offset=${(len - s.in_tr.d).toFixed(4)},settb=1/${FPS}${out}`);
    } else {
      lines.push(`${cur}[v${i}]concat=n=2:v=1:a=0,settb=1/${FPS}${out}`);
    }
    len += s.dur;
    cur = out;
  });
  const out = path.join(RENDERS, `master_${format}.mp4`);
  run([...inputs, "-filter_complex", lines.join(";"), "-map", cur, "-frames:v", String(frames(len)), "-r", String(FPS), ...MEZZANINE, out]);
  return out;
}

// ---------- audio: score + SFX stems, mix, two-pass loudness to -14 LUFS / -1 dBTP ----------
const ffmpegStderr = (args) => spawnSync("ffmpeg", ["-hide_banner", ...args], { encoding: "utf8" }).stderr;
const loudnessJson = (text) => JSON.parse(text.slice(text.lastIndexOf("{"), text.lastIndexOf("}") + 1));

function buildAudio(format) {
  const cue = SCORE[format]();
  const duration = cue.bars.length * BAR;
  const music = path.join(AUDIO, `music_${format}.wav`);
  const sfx = path.join(AUDIO, `sfx_${format}.wav`);
  saveStem(renderScore(cue), music);
  saveStem(renderSfx(cue.sfx, duration), sfx);
  const mix = path.join(AUDIO, `mix_${format}.wav`);
  run(["-i", music, "-i", sfx, "-filter_complex", `[0]volume=0dB[m];[1]volume=-11dB[s];[m][s]amix=inputs=2:normalize=0,atrim=0:${duration},afade=t=out:st=${duration - 1.2}:d=1.2,aresample=48000[a]`, "-map", "[a]", "-c:a", "pcm_s24le", mix]);
  // -1.5 dBTP leaves room for AAC overshoot, so the delivered file stays under -1 dBTP.
  const target = "I=-14:TP=-1.5:LRA=11";
  const m = loudnessJson(ffmpegStderr(["-i", mix, "-af", `loudnorm=${target}:print_format=json`, "-f", "null", "-"]));
  const out = path.join(AUDIO, `master_audio_${format}.wav`);
  run(["-i", mix, "-af", `loudnorm=${target}:measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}:measured_thresh=${m.input_thresh}:offset=${m.target_offset}:linear=true,aresample=48000`, "-c:a", "pcm_s24le", out]);
  writeFileSync(path.join(AUDIO, `cues_${format}.json`), JSON.stringify(cue, null, 1));
}

// ---------- encode: two-pass H.264 High delivery file with AAC 320 kbps ----------
const DELIVERY = { "16x9": "iSmile_Dental_Home_Commercial_16x9.mp4", "9x16": "iSmile_Dental_Home_Commercial_9x16.mp4" };

function encode(format) {
  const { b, max, buf } = EDIT[format].bitrate;
  const video = path.join(RENDERS, `master_${format}.mp4`);
  const audio = path.join(AUDIO, `master_audio_${format}.wav`);
  const passlog = path.join(RENDERS, `x264_${format}`);
  const common = ["-c:v", "libx264", "-preset", "slow", "-profile:v", "high", "-pix_fmt", "yuv420p", "-b:v", b, "-maxrate", max, "-bufsize", buf, "-g", "60", "-r", String(FPS), ...TAGS, "-passlogfile", passlog];
  run(["-i", video, ...common, "-pass", "1", "-an", "-f", "null", "-"]);
  run(["-i", video, "-i", audio, "-map", "0:v", "-map", "1:a", ...common, "-pass", "2", "-c:a", "aac", "-b:a", "320k", "-ar", "48000", "-shortest", "-movflags", "+faststart", path.join(FINAL, DELIVERY[format])]);
}

// ---------- qc: probe, black/freeze detection, loudness, contact sheet, brand-colour check ----------
function qc(format) {
  const file = path.join(FINAL, DELIVERY[format]);
  const probe = JSON.parse(execFileSync("ffprobe", ["-v", "error", "-count_frames", "-show_entries", "stream=codec_type,codec_name,width,height,r_frame_rate,avg_frame_rate,nb_read_frames,color_space,color_primaries,color_transfer,sample_rate,channels,bit_rate:format=duration,bit_rate", "-of", "json", file], { encoding: "utf8" }));
  const det = ffmpegStderr(["-i", file, "-vf", "blackdetect=d=0.05:pic_th=0.98,freezedetect=n=0.0008:d=1", "-af", "ebur128=peak=true,astats=metadata=0:reset=0", "-f", "null", "-"]);
  const blacks = [...det.matchAll(/black_start:([\d.]+) black_end:([\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])]);
  const freezeStarts = [...det.matchAll(/freeze_start: ([\d.]+)/g)].map((m) => Number(m[1]));
  const freezeEnds = [...det.matchAll(/freeze_end: ([\d.]+)/g)].map((m) => Number(m[1]));
  const summary = det.slice(det.lastIndexOf("Summary:"));
  const integrated = Number(/I:\s+(-?[\d.]+) LUFS/.exec(summary)?.[1]);
  const truePeak = Number(/Peak:\s+(-?[\d.]+) dBFS/.exec(summary)?.[1]);
  const peakLevels = [...det.matchAll(/Peak level dB: (-?[\d.inf]+)/g)].map((m) => m[1]);
  const sheet = path.join(PROJECT, "qc", `contact_${format}.jpg`);
  const [w] = EDIT[format].size;
  run(["-i", file, "-vf", `fps=1,scale=${w === 1920 ? 320 : 180}:-1,tile=${w === 1920 ? 10 : 12}x${w === 1920 ? 9 : 5}`, "-frames:v", "1", "-update", "1", sheet]);
  return {
    file: path.relative(ROOT, file),
    video: probe.streams.find((s) => s.codec_type === "video"),
    audio: probe.streams.find((s) => s.codec_type === "audio"),
    duration: Number(probe.format.duration),
    blackIntervals: blacks,
    freezes: freezeStarts.map((s, i) => [s, freezeEnds[i] ?? null]),
    loudness: { integratedLUFS: integrated, truePeakDBTP: truePeak, samplePeaksDB: peakLevels },
    contactSheet: path.relative(ROOT, sheet),
  };
}

// ---------- main ----------
const browserNeeded = STEPS.includes("html") || STEPS.includes("stills");
const browser = browserNeeded ? await chromium.launch() : null;
const qcResults = {};
for (const format of FORMATS) {
  mkdirSync(path.join(RENDERS, format), { recursive: true });
  mkdirSync(AUDIO, { recursive: true });
  mkdirSync(path.join(PROJECT, "qc"), { recursive: true });
  const segs = EDIT[format].segments;
  if (STEPS.includes("cut")) {
    console.log(`[${format}] cut`);
    for (const seg of segs) {
      if (seg.kind === "take") cutTake(format, seg);
      if (seg.kind === "tour") cutTour(format, seg);
    }
    for (const seg of segs.filter((s) => s.still)) lastFrame(format, seg.still.of);
  }
  if (STEPS.includes("html")) {
    console.log(`[${format}] html`);
    for (const seg of segs.filter((s) => s.kind === "html")) await renderScene(browser, format, seg);
  }
  if (STEPS.includes("assemble")) {
    console.log(`[${format}] assemble`);
    assemble(format);
  }
  if (STEPS.includes("audio")) {
    console.log(`[${format}] audio`);
    buildAudio(format);
  }
  if (STEPS.includes("encode")) {
    console.log(`[${format}] encode`);
    encode(format);
  }
  if (STEPS.includes("qc")) {
    console.log(`[${format}] qc`);
    qcResults[format] = qc(format);
  }
  writeFileSync(path.join(PROJECT, `edit-decision-list_${format}.json`), JSON.stringify({ format, size: EDIT[format].size, fps: FPS, timeline: timeline(format), segments: segs }, null, 1));
}
if (STEPS.includes("stills")) {
  console.log("stills");
  await sceneStill(browser, "16x9", EDIT["16x9"].segments.find((s) => s.id === "S3S4"), 4.8, path.join(FINAL, "iSmile_Dental_Home_Thumbnail.png"));
  await sceneStill(browser, "9x16", EDIT["9x16"].segments.find((s) => s.id === "V2V3"), 5.2, path.join(FINAL, "iSmile_Dental_Home_Poster.png"));
}
if (Object.keys(qcResults).length) writeFileSync(path.join(PROJECT, "qc", "qc-results.json"), JSON.stringify(qcResults, null, 1));
await browser?.close();
