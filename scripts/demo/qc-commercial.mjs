// Quality control for the commercial takes: probes each recording, renders a contact sheet and marker stills,
// and summarises the capture log (excluded-content guard, header mode, cursor, repeated frames during motion).
// Usage: node scripts/demo/qc-commercial.mjs [takeBaseName ...]   (default: every log in promo-video-plan/capture-logs)
import { execFileSync } from "node:child_process";
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const ROOT = path.resolve("promo-video-plan");
const LOGS = path.join(ROOT, "capture-logs");
const QC = path.join(ROOT, "quality-control");
const STILLS = path.join(ROOT, "screenshots");
const FPS = 30;
// A run of this many repeated frames ends the motion phase of a segment (the page is holding still).
const STILL_RUN = 15;

const probe = (file) => {
  const out = execFileSync("ffprobe", ["-v", "error", "-select_streams", "v:0", "-count_frames", "-show_entries", "stream=width,height,r_frame_rate,nb_read_frames:format=duration", "-of", "json", file]).toString();
  const { streams, format } = JSON.parse(out);
  const [n, d] = streams[0].r_frame_rate.split("/").map(Number);
  return { width: streams[0].width, height: streams[0].height, fps: n / d, frames: Number(streams[0].nb_read_frames), duration: Number(format.duration) };
};

const ffmpeg = (args) => execFileSync("ffmpeg", ["-v", "error", "-y", ...args]);

// Repeated frames inside each segment's motion phase: a repeat there is a visible stutter.
function motionStutter(fresh, scenes) {
  return scenes
    .filter((s) => !["in", "out", "hold"].includes(s.name))
    .map((s) => {
      const from = Math.round(s.start * FPS);
      const to = Math.min(Math.round(s.end * FPS), fresh.length);
      let repeats = 0;
      let run = 0;
      let maxRun = 0;
      let motionFrames = 0;
      for (let i = from + 1; i < to; i++) {
        if (fresh[i]) {
          run = 0;
        } else if (++run >= STILL_RUN) {
          motionFrames -= run - 1;
          repeats -= run - 1;
          break;
        } else {
          repeats++;
          maxRun = Math.max(maxRun, run);
        }
        motionFrames++;
      }
      return { segment: s.name, motionFrames, repeatedFrames: Math.max(0, repeats), longestRepeat: maxRun };
    });
}

// Repeated frames strictly inside logged camera/scroll moves. A repeat there is a stutter, unless the moving frame shows only a flat colour.
function motionRepeats(fresh, motions) {
  return motions.map(([a, b]) => {
    const from = Math.ceil(a * FPS) + 1;
    const to = Math.min(Math.floor(b * FPS) - 1, fresh.length);
    let repeats = 0;
    let run = 0;
    let maxRun = 0;
    for (let i = from; i < to; i++) {
      run = fresh[i] ? 0 : run + 1;
      if (!fresh[i]) repeats++;
      maxRun = Math.max(maxRun, run);
    }
    return { segment: `move ${a.toFixed(2)}–${b.toFixed(2)}s`, motionFrames: Math.max(0, to - from), repeatedFrames: repeats, longestRepeat: maxRun };
  });
}

mkdirSync(QC, { recursive: true });
mkdirSync(STILLS, { recursive: true });
const names = process.argv.slice(2).length ? process.argv.slice(2) : readdirSync(LOGS).filter((f) => f.endsWith(".json")).map((f) => f.replace(/\.json$/, ""));
const rows = [];
for (const name of names) {
  const log = JSON.parse(readFileSync(path.join(LOGS, `${name}.json`), "utf8"));
  const file = path.join(ROOT, log.file);
  const p = probe(file);
  const vertical = p.height > p.width;
  ffmpeg(["-i", file, "-vf", `fps=2,scale=${vertical ? 180 : 384}:-1,tile=${vertical ? 10 : 6}x${Math.ceil((p.duration * 2) / (vertical ? 10 : 6))}`, "-frames:v", "1", path.join(QC, `${name}_contact.jpg`)]);
  for (const s of log.scenes) {
    const t = Math.min(s.start + 0.05, p.duration - 0.05);
    ffmpeg(["-ss", t.toFixed(3), "-i", file, "-frames:v", "1", path.join(STILLS, `${name}_${String(log.scenes.indexOf(s)).padStart(2, "0")}-${s.name}.png`)]);
  }
  ffmpeg(["-sseof", "-0.05", "-i", file, "-frames:v", "1", path.join(STILLS, `${name}_zz-last-frame.png`)]);
  rows.push({
    take: name,
    ...p,
    guard: Object.keys(log.guardHits ?? {}).length ? log.guardHits : "clean",
    header: log.headerPosition,
    cursorOverlay: log.cursorOverlay,
    scenes: log.scenes.map((s) => `${s.name} ${s.start.toFixed(2)}–${s.end.toFixed(2)}s`),
    stutter: log.motions ? motionRepeats(log.fresh, log.motions) : motionStutter(log.fresh, log.scenes),
  });
}
writeFileSync(path.join(QC, "qc-summary.json"), JSON.stringify(rows, null, 2));
for (const r of rows) {
  const worst = Math.max(0, ...r.stutter.map((s) => s.longestRepeat));
  console.log(`${r.take}: ${r.width}x${r.height} @ ${r.fps}fps, ${r.duration.toFixed(2)}s, guard ${typeof r.guard === "string" ? r.guard : JSON.stringify(r.guard)}, header ${r.header}, cursor ${r.cursorOverlay}, longest repeat in motion ${worst}`);
}
