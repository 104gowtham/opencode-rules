// shared bits between the one-shot CLI (speak.mjs) and the warm server (server.mjs)
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";

export const MODEL = "onnx-community/Kokoro-82M-v1.0-ONNX";
export const OUT_DIR = path.join(os.tmpdir(), "benny-voice");
fs.mkdirSync(OUT_DIR, { recursive: true });

// turn any text into something that sounds right when spoken
export function speakable(s) {
  return String(s)
    .replace(/```[\s\S]*?```/g, " (code block on screen) ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/^\s*\|.*\|\s*$/gm, " ") // table rows
    .replace(/^\s*[-*+]\s+/gm, "")
    .replace(/^\s*#{1,6}\s*/gm, "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/[*_~>]/g, "")
    .replace(/\|/g, ", ")
    .replace(/https?:\/\/\S+/g, " link on screen")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{2,}/g, ". ")
    .replace(/\n/g, " ")
    .replace(/\.\s*\./g, ".")
    .trim();
}

export function clamp(body, max = 1400) {
  if (body.length <= max) return body;
  const cut = body.slice(0, max);
  const stop = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("! "), cut.lastIndexOf("? "));
  return stop > 200 ? cut.slice(0, stop + 1) + " ... the rest is on screen." : cut + " ...";
}

export async function loadKokoro() {
  const { KokoroTTS } = await import("kokoro-js");
  return KokoroTTS.from_pretrained(MODEL, { dtype: "q8", device: "cpu" });
}

export async function kokoroFile(tts, text, voice = "bm_fable", rate = 1.0) {
  const audio = await tts.generate(text, { voice, speed: rate });
  const file = path.join(OUT_DIR, `say-${Date.now()}-${process.pid}.wav`);
  fs.writeFileSync(file, Buffer.from(audio.toWav()));
  return file;
}

export async function edgeFile(text, voice = "en-GB-ThomasNeural") {
  const { MsEdgeTTS, OUTPUT_FORMAT } = await import("msedge-tts");
  const tts = new MsEdgeTTS();
  const edgeVoice = String(voice).includes("-") ? voice : `en-GB-${voice}Neural`;
  await tts.setMetadata(edgeVoice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
  const file = path.join(OUT_DIR, `say-${Date.now()}-${process.pid}.mp3`);
  const { audioFilePath } = await tts.toFile(OUT_DIR, text);
  if (audioFilePath && fs.existsSync(audioFilePath)) fs.renameSync(audioFilePath, file);
  return file;
}

// play and wait for the sound to finish, then delete the file
// Uses PowerShell SoundPlayer for WAV (better Windows audio session handling)
// Falls back to ffplay for MP3 (Edge TTS)
export function playBlocking(file) {
  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      try {
        fs.unlinkSync(file);
      } catch {}
      resolve();
    };
    const ext = path.extname(file).toLowerCase();
    if (ext === ".wav") {
      // PowerShell SoundPlayer - synchronous, handles Windows audio session correctly
      const p = spawn("powershell", [
        "-NoProfile",
        "-Command",
        `(New-Object Media.SoundPlayer '${file.replace(/'/g, "''")}').PlaySync()`
      ], { stdio: "ignore", windowsHide: true });
      p.on("exit", finish);
      p.on("error", finish);
    } else {
      // ffplay for MP3 (Edge TTS output)
      const p = spawn("ffplay", ["-nodisp", "-autoexit", "-loglevel", "quiet", file], { stdio: "ignore" });
      p.on("exit", finish);
      p.on("error", finish);
    }
  });
}
