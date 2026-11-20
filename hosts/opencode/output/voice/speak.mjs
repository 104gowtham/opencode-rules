// benny's voice. Reads text (argv or stdin), synthesizes, plays it, exits.
//   node speak.mjs "good evening"
//   echo "text" | node speak.mjs
//   node speak.mjs --voice=bm_fable --engine=edge "hi"
// Engines: kokoro (local, offline, free) | edge (cloud, free, lighter)
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";

const argv = process.argv.slice(2);
const flag = (name, dflt) => {
  const hit = argv.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.split("=").slice(1).join("=") : dflt;
};

const ENGINE = flag("engine", process.env.VOICE_ENGINE || "kokoro");
const VOICE = flag("voice", process.env.VOICE_NAME || "bm_fable");
const RATE = Number(flag("rate", process.env.VOICE_RATE || "1.0"));
const MAX = Number(flag("max", process.env.VOICE_MAX_CHARS || "1400"));

let text = argv.filter((a) => !a.startsWith("--")).join(" ").trim();
if (!text && !process.stdin.isTTY) {
  text = (await new Promise((res) => {
    let b = "";
    process.stdin.setEncoding("utf8");
    process.stdin.on("data", (d) => (b += d));
    process.stdin.on("end", () => res(b));
  })).trim();
}
if (!text) {
  console.error("no text to speak");
  process.exit(1);
}

// turn a chat reply into something that sounds right when spoken
function speakable(s) {
  return String(s)
    .replace(/```[\s\S]*?```/g, " (code block on screen) ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/^\s*\|.*\|\s*$/gm, " ")            // table rows
    .replace(/^\s*[-*+]\s+/gm, "")
    .replace(/^\s*#{1,6}\s*/gm, "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/[*_~>]/g, "")
    .replace(/\|/g, ", ")
    .replace(/https?:\/\/\S+/g, "link on screen")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{2,}/g, ". ")
    .replace(/\n/g, " ")
    .replace(/\.\s*\./g, ".")
    .trim();
}

let body = speakable(text);
if (body.length > MAX) {
  const cut = body.slice(0, MAX);
  const stop = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("! "), cut.lastIndexOf("? "));
  body = stop > 200 ? cut.slice(0, stop + 1) + " ... the rest is on screen." : cut + " ...";
}

const outDir = path.join(os.tmpdir(), "benny-voice");
fs.mkdirSync(outDir, { recursive: true });
const stamp = Date.now();

async function synthKokoro() {
  const { KokoroTTS } = await import("kokoro-js");
  const tts = await KokoroTTS.from_pretrained("onnx-community/Kokoro-82M-v1.0-ONNX", {
    dtype: "q8",
    device: "cpu",
  });
  const audio = await tts.generate(body, { voice: VOICE, speed: RATE });
  const file = path.join(outDir, `say-${stamp}.wav`);
  fs.writeFileSync(file, Buffer.from(audio.toWav()));
  return file;
}

async function synthEdge() {
  const { MsEdgeTTS, OUTPUT_FORMAT } = await import("msedge-tts");
  const tts = new MsEdgeTTS();
  // edge needs a full voice id: en-GB-ThomasNeural etc.
  const edgeVoice = VOICE.includes("-") ? VOICE : `en-GB-${VOICE}Neural`;
  await tts.setMetadata(edgeVoice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
  const file = path.join(outDir, `say-${stamp}.mp3`);
  const { audioFilePath } = await tts.toFile(outDir, body);
  // toFile writes <dir>/audio.mp3 — rename so parallel calls don't collide
  if (audioFilePath && fs.existsSync(audioFilePath)) fs.renameSync(audioFilePath, file);
  return file;
}

let file;
try {
  file = ENGINE === "edge" ? await synthEdge() : await synthKokoro();
} catch (e) {
  console.error(`synth failed (${ENGINE}): ${e.message}`);
  if (ENGINE !== "edge") {
    try {
      file = await synthEdge();
      console.error("fell back to edge");
    } catch (e2) {
      console.error(`edge fallback failed: ${e2.message}`);
      process.exit(2);
    }
  } else process.exit(2);
}

if (process.env.VOICE_SILENT === "1") {
  console.log(file);
  process.exit(0);
}

const player = spawn("ffplay", ["-nodisp", "-autoexit", "-loglevel", "quiet", file], { stdio: "ignore" });
player.on("exit", (code) => {
  try { fs.unlinkSync(file); } catch {}
  process.exit(code === 0 ? 0 : 0);
});
player.on("error", () => {
  console.error("ffplay missing — file left at " + file);
  process.exit(0);
});
