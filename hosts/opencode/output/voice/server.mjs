// warm voice server — keeps Kokoro resident so a line starts speaking without
// paying the ~5 s model load on every reply.
//
// Transport: a local TCP socket on 127.0.0.1:VOICE_PORT (default 8787), newline
// delimited JSON: {"text":"...","voice":"bm_fable","rate":1.0} -> "ok <ms>" | "err ...".
// The socket doubles as a single-instance lock: a second server hits EADDRINUSE
// and exits immediately, so a plugin hot-reload can never leave two Kokoro models
// resident in RAM. Jobs run serially (one mouth). Exits after 15 min of silence.
import net from "node:net";
import { clamp, speakable, loadKokoro, kokoroFile, edgeFile, playBlocking } from "./tts.mjs";

const PORT = Number(process.env.VOICE_PORT || 8787);
const HOST = "127.0.0.1";
const IDLE_MS = Number(process.env.VOICE_IDLE_MS || 15 * 60 * 1000);
const ENGINE = process.env.VOICE_ENGINE || "kokoro";

let tts = null;
let loading = null;
async function engine() {
  if (ENGINE === "edge") return null;
  if (tts) return tts;
  if (!loading) loading = loadKokoro().then((m) => (tts = m));
  return loading;
}

let chain = Promise.resolve();
let idle = null;
let busy = 0;
function touch() {
  if (idle) clearTimeout(idle);
  idle = setTimeout(() => {
    if (busy === 0) process.exit(0);
    touch();
  }, IDLE_MS);
  idle.unref?.();
}

async function speak(job) {
  console.error(`voice: speak() called with: ${JSON.stringify(job)}`);
  const text = clamp(speakable(job.text ?? ""));
  console.error(`voice: after clamp/speakable: "${text}"`);
  if (!text) return "err empty";
  const t0 = Date.now();
  let file;
  if (ENGINE === "edge") file = await edgeFile(text, job.voice || "en-GB-ThomasNeural");
  else {
    const m = await engine();
    console.error(`voice: model loaded`);
    file = await kokoroFile(m, text, job.voice || "bm_fable", Number(job.rate || 1.0));
    console.error(`voice: file created: ${file}`);
  }
  const synthMs = Date.now() - t0;
  console.error(`voice: synth took ${synthMs}ms, VOICE_SILENT=${process.env.VOICE_SILENT}`);
  if (process.env.VOICE_SILENT === "1") return `ok ${synthMs}ms (silent)`;
  console.error(`voice: playing ${file}`);
  await playBlocking(file);
  console.error(`voice: playback done`);
  return `ok ${synthMs}ms synth`;
}

const server = net.createServer((sock) => {
  touch();
  console.error(`voice: client connected from ${sock.remoteAddress}:${sock.remotePort}`);
  let buf = "";
  sock.setEncoding("utf8");
  sock.on("data", (chunk) => {
    console.error(`voice: received ${chunk.length} bytes: ${chunk.trim()}`);
    buf += chunk;
    let i;
    while ((i = buf.indexOf("\n")) >= 0) {
      const raw = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (!raw) continue;
      let job;
      try {
        job = JSON.parse(raw);
      } catch {
        job = { text: raw };
      }
      busy++;
      chain = chain
        .then(() => speak(job))
        .catch(async (e) => {
          const msg = `err ${e?.message ?? e}`;
          if (ENGINE !== "edge") {
            try {
              const f = await edgeFile(speakable(job.text ?? ""));
              if (process.env.VOICE_SILENT !== "1") await playBlocking(f);
              return "ok edge-fallback";
            } catch {}
          }
          return msg;
        })
        .then((reply) => {
          console.error(`voice: sending reply: ${reply}`);
          try {
            sock.write(reply + "\n");
          } catch {}
          busy--;
          touch();
        });
    }
  });
  sock.on("error", () => {});
});

server.on("error", (e) => {
  if (e && e.code === "EADDRINUSE") {
    console.error(`voice: port ${PORT} busy — another warm server owns it, exiting`);
    process.exit(0);
  }
  console.error("voice: " + (e?.message ?? e));
  process.exit(1);
});

server.listen(PORT, HOST, () => {
  console.error(`voice: listening on ${HOST}:${PORT}`);
  touch();
  // warm the model immediately so the first real line is fast
  engine()
    .then(() => console.error("voice: kokoro ready"))
    .catch((e) => console.error("voice: " + e.message));
});
