// context-guard — one job: stop a single blind `read` from dragging a whole big
// file into context.
//
// Audit (2026-10-18, 140 sessions): `read` pulled 24.4 MB across 1,326 calls and was
// the #1 context sink. 31 of those calls were over 100 KB — 2% of the calls carrying
// 40% of every byte `read` ever produced. One oversized read outweighs a hundred small ones.
//
// Verified against opencode 2.0.32: `ctx.tool.hook("execute.before", cb)` fires, and
// mutating `input.input` IS honoured by the tool. Hook names are domain-scoped —
// "execute.before" fires; "tool.execute.before" registers silently and never runs.
//
// Behaviour: a `read` that carries neither `limit` nor `offset`, aimed at a real
// non-media file over 60 KB, gets `limit = 300` injected. The harness then returns
// lines 1-300 and hands back the next offset. Everything else is left untouched.
//
// Deliberately does NOT cap tool output. A byte cap on `read` would fire on ~half of
// all reads (the average read is 18 KB), and a truncated read forces a follow-up
// `offset` call — manufacturing the very sink this exists to close. The behavioural
// rules in AGENTS.md are the real fix; this is only a backstop for the rare monster read.

import { statSync } from "node:fs";

const BIG_FILE = 60_000; // bytes — below this a blind read is cheap enough to allow
const DEFAULT_LINES = 300; // what a big blind read is clamped to

const MEDIA =
  /\.(png|jpe?g|gif|webp|bmp|tiff?|heic|avif|ico|pdf|zip|gz|tgz|xz|7z|rar|exe|dll|so|dylib|bin|iso|woff2?|ttf|otf|eot|mp3|mp4|m4a|wav|mov|avi|mkv)$/i;

function isAbsolute(p) {
  return typeof p === "string" && (p.startsWith("/") || p.startsWith("\\\\") || /^[A-Za-z]:[\\/]/.test(p));
}

export default {
  id: "context-guard",
  async setup(ctx) {
    await ctx.tool.hook("execute.before", (input) => {
      try {
        if (!input || input.tool !== "read") return;
        const a = input.input;
        if (!a || typeof a !== "object") return;
        if (a.limit !== undefined || a.offset !== undefined) return; // caller was deliberate

        const p = a.filePath ?? a.path ?? a.file;
        if (!isAbsolute(p) || MEDIA.test(p)) return;

        const st = statSync(p);
        if (!st.isFile() || st.size <= BIG_FILE) return;

        a.limit = DEFAULT_LINES;
      } catch {
        // A guard must never block, fail, or slow down a read. Swallow everything.
      }
    });
  },
};
