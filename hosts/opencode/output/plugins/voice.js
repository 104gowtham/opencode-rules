// voice — benny's mouth (TTS only; ears were deliberately skipped 2026-11-05).
//
// His ask: "text replies are reports, we need the whole thing... i just want the
// convo to feel more casual/natural" -> "yes, voiced summary on every reply,
// im just trying to get the jarvis feel honestly".
//
// So the voice does NOT read the reply. benny writes the one-line human gist and
// the report stays on screen. Mechanism is a `say` tool.
//
// Latency: a fresh `node speak.mjs` pays ~5 s of Kokoro model load each time, the
// opposite of Jarvis. So one warm server (voice/server.mjs) holds the model and
// listens on 127.0.0.1:8787; this plugin connects, writes one JSON line, returns.
// The port is also the single-instance lock — a hot reload cannot leave two
// Kokoro models in RAM.
//
// Zero model calls, zero context cost. Price is RAM while the server is warm;
// it exits by itself after 15 min idle and dies with opencode (not detached).
import net from "node:net";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";

const VOICE_DIR = join(process.env.USERPROFILE ?? "C:/Users/Hp", ".config", "opencode", "voice");
const SERVER = join(VOICE_DIR, "server.mjs");
const ONESHOT = join(VOICE_DIR, "speak.mjs");
const PORT = Number(process.env.VOICE_PORT || 8787);
const MAX = 400;

// CRITICAL: inside opencode, process.execPath IS the opencode Bun binary, not node.
// Spawning it with a .mjs path launched opencode itself and the voice died silently.
const NODE_BIN =
  [process.env.NODE_BIN, "C:/Program Files/nodejs/node.exe"].find((p) => p && existsSync(p)) ?? "node";

function sendViaSocket(line) {
  return new Promise((resolve) => {
    const sock = net.connect({ port: PORT, host: "127.0.0.1" });
    let done = false;
    const finish = (result) => {
      if (done) return;
      done = true;
      sock.destroy();
      resolve(result);
    };
    sock.setTimeout(800);
    sock.once("timeout", () => finish({ ok: false, reason: "connect timeout" }));
    sock.once("error", (e) => finish({ ok: false, reason: e.message }));
    sock.once("connect", () => {
      sock.setTimeout(0);
      sock.write(JSON.stringify({ text: line }) + "\n");
      // wait briefly for server ack, then return (server plays async)
      setTimeout(() => finish({ ok: true }), 150);
    });
  });
}

function spawnServer() {
  try {
    const c = spawn(NODE_BIN, [SERVER], {
      cwd: VOICE_DIR,
      detached: false,
      stdio: "ignore",
      windowsHide: true,
    });
    c.on("error", () => {});
    c.unref?.();
  } catch {
    /* ignore */
  }
}

function speakOneshot(line) {
  try {
    const c = spawn(NODE_BIN, [ONESHOT, line], {
      cwd: VOICE_DIR,
      detached: true,
      stdio: "ignore",
      windowsHide: true,
    });
    c.unref();
    return true;
  } catch {
    return false;
  }
}

export default {
  id: "voice",
  async setup(ctx) {
    // try to warm the server on plugin load
    setTimeout(() => {
      spawnServer();
    }, 1500);

    await ctx.tool.transform((editor) => {
      editor.add({
        name: "say",
        description:
          "Speak a SHORT casual line out loud (TTS, his ear). Call it on EVERY reply. This is the conversational side channel: the one or two sentences you would actually say to him out loud, in his own register. Never a summary of the report, never markdown, lists, code or URLs — the full detail belongs in the text reply. Returns instantly, plays in the background.",
        input: {
          type: "object",
          properties: {
            text: {
              type: "string",
              description: "1-2 short sentences, spoken. No markdown, no lists, no code, no URLs.",
            },
          },
          required: ["text"],
          additionalProperties: false,
        },
        execute: async (input) => {
          const text = String(input.text ?? "").trim();
          if (!text) return { content: "nothing to say" };
          const line = text.length > MAX ? text.slice(0, MAX) : text;

          // Try the warm server first (fresh connection each call — no stale sockets)
          const result = await sendViaSocket(line);
          if (result.ok) {
            return { content: `speaking (${line.length} chars)` };
          }

          // Server not responding — spawn it and retry once
          spawnServer();
          await new Promise((r) => setTimeout(r, 500));
          const retry = await sendViaSocket(line);
          if (retry.ok) {
            return { content: `speaking (${line.length} chars)` };
          }

          // Fallback: oneshot (always works, pays model load)
          if (existsSync(ONESHOT)) {
            speakOneshot(line);
            return { content: `speaking oneshot (${line.length} chars)` };
          }
          return { content: "voice unavailable" };
        },
      });
    });
  },
};