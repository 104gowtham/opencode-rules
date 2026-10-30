// session-namer — deterministic, searchable session titles.
//
// Problem (2026-10-30): opencode generates a title from the FIRST user message. benny's
// 3-door boot means that message is almost always "hey", so the title comes out as
// "Greeting". 11 sessions ended up in one family (Greeting x5, Friendly greeting,
// Quick hello, Quick check-in, Casual check-in chat...) — nothing to search.
//
// Two hooks, no extra model call:
//   "title"   — fires once, where opencode would generate the title. We hand back our own,
//               which also skips that model round-trip.
//   "context" — fires before every model call. If the title is still a placeholder (or a
//               legacy generic one) and the transcript now has real content, rename it.
//
// Format: "<project> · <keywords>" for project work, "<keywords>" elsewhere, and
//         "Casual · Oct 30 14:05" for sessions that never got past a greeting.
//
// Never fights a manual rename: every title we write is recorded per session, so if the
// live title stops matching ours, a human touched it and we back off for good.

import path from "node:path";

const MAX = 58;
const RECHECK_MS = 30_000;

// Titles that carry no information. Legacy ones matter — they get repaired on next use.
// The optional adjective prefix catches the whole "Friendly greeting" / "Casual check-in chat" family.
const GENERIC =
  /^((friendly|casual|quick|brief|short|small|little|new|first|another|random|just|a)\s+)*(untitled|session|chat|chatting|greeting|greetings|greet|hello|hi|hey|yo|sup|question|questions|help|small talk|check.?in|checkin|test)\b/i;

// Typo-tolerant greetings: "heyyy", "hlo", "heyya", "alr" — no search value, and they
// used to become whole session titles. Matched after collapsing repeated letters.
const GREETING =
  /^(h+i+|h+e+y+a*|h+e+l+o+|h+l+o+|y+o+|sup|wassup|hola|howdy|namaste|vanakkam|gm|gn|morning|evening|night|alr+|alright|ok+|okay|k+|yeah*|yep|yup|nope|nah|hm+|mm+|oh+|ah+|eh+|bro+|bruh|buddy|dude)$/;

// Words that carry no search value in a title.
const FILLER = new Set(
  `hey hi hello heya yo sup wassup buddy bro man dude morning afternoon evening night
   so um uh hmm ok okay right well just really very quite kinda sorta actually basically literally
   i me my mine we us our you your yours he she it its they them their the a an and or but if then
   is am are was were be been being do does did doing have has had having will would shall should can could may might must
   to of in on at for with without about into over under up down out off this that these those there here
   what whats how why when where who which please thanks thank thx yeah yep nope yes no not
   got gotta get gets getting go goes going went come came want wanna need needs like also too more most some any
   let lets tell talk talking say says said thing things stuff bit lot lots way little much all over place
   now today tomorrow yesterday again back still even only ever never always
   one two three four five six seven eight nine ten
   me know think see look
   answer answers answered respond reply explain explanation describe description
   short brief quick quickly simple simply exact exactly detail details
   give gave show showed try trying help list output prompt note add use using put
   sentence sentences word words line lines yes sure alright cool fine good okay`.split(/\s+/).filter(Boolean),
);

export function project(dir) {
  if (!dir) return "";
  const m = /[\\/]projects[\\/]([^\\/]+)/i.exec(dir);
  if (m) return m[1];
  const base = path.basename(dir);
  if (!base || /^(hp|users|home|desktop|documents|downloads|temp|opencode)$/i.test(base)) return "";
  return base;
}

// Tolerant user-text extraction: message shapes shift between versions, so accept
// `{ type|role: "user", text }` plus nested content parts.
export function userTexts(messages) {
  const out = [];
  const walk = (node, acc) => {
    if (!node || typeof node !== "object") return acc;
    if (Array.isArray(node)) {
      for (const n of node) walk(n, acc);
      return acc;
    }
    if (typeof node.text === "string") acc.push(node.text);
    for (const key of ["content", "parts"]) if (node[key]) walk(node[key], acc);
    return acc;
  };
  for (const m of messages || []) {
    if (!m || typeof m !== "object") continue;
    const role = m.role ?? m.type;
    if (role !== "user") continue;
    if (typeof m.text === "string") out.push(m.text);
    else out.push(...walk(m.content ?? m.parts, []));
  }
  return out;
}

export function keywords(text, limit = 7) {
  const cleaned = String(text)
    .replace(/@\d+@/g, " ") // dcp message refs
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/<[^>]{1,200}>/g, " ")
    .replace(/[`*#>|]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const kept = [];
  for (const raw of cleaned.split(" ")) {
    let w = raw.replace(/^[^\w@$/.:-]+|[^\w@$/.:-]+$/g, "").replace(/[.,;:!?]+$/, "");
    if (!w) continue;
    // A full path reads as noise in a title — keep only the file/folder name.
    if (/^[a-z]:[\\/]/i.test(w)) w = w.split(/[\\/]/).filter(Boolean).pop() ?? "";
    if (!w) continue;
    const key = w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
    if (!key) continue;
    const flat = key.replace(/(.)\1+/g, "$1"); // "heyyy" -> "hey"
    if (FILLER.has(key) || FILLER.has(flat) || GREETING.test(flat)) continue;
    if (key.length < 2 && !/\d/.test(key)) continue;
    kept.push(w);
    if (kept.length >= limit) break;
  }
  if (!kept.length) return null;
  let title = kept.join(" ");
  if (title.length > MAX) {
    const cut = title.slice(0, MAX);
    const at = cut.lastIndexOf(" ");
    title = at > 20 ? cut.slice(0, at) : cut;
  }
  return title.trim();
}

function stamp(now) {
  const d = now ? new Date(now) : new Date();
  const mon = d.toLocaleString("en-US", { month: "short" });
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${mon} ${d.getDate()} ${hh}:${mm}`;
}

// A title made of nothing but a meta word ("Problem", "Help me") tells you nothing.
const THIN = new Set(["problem", "problems", "thing", "things", "stuff", "something", "issue", "issues", "doubt", "idea", "ideas", "question", "questions", "help", "helpp"]);

export function isThin(title) {
  const words = String(title || "").trim().split(/\s+/).filter(Boolean);
  if (words.length !== 1) return false;
  const w = words[0].toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
  return THIN.has(w) || w.length < 5;
}

// The naming rule. Pure — exported so it can be tested without opencode.
export function buildTitle({ texts, dir, createdAt }) {
  const proj = project(dir);
  let fallback = null;
  for (const t of texts) {
    const kw = keywords(t);
    if (!kw) continue; // a greeting alone tells us nothing — keep looking
    const thin = isThin(kw) && !proj; // a thin cue is only worth using if nothing better shows up
    if (thin) {
      fallback ??= kw;
      continue;
    }
    // Don't repeat the project name inside its own prefix ("m2-mcq · m2-mcq pages").
    const parts = proj ? kw.split(" ").filter((w) => w.toLowerCase() !== proj.toLowerCase()) : kw.split(" ");
    const trimmed = parts.length ? parts.join(" ") : kw;
    const tail = trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
    return proj ? `${proj} · ${tail}` : tail;
  }
  if (fallback) return fallback.charAt(0).toUpperCase() + fallback.slice(1);
  return `Casual · ${stamp(createdAt)}`;
}

export function isGeneric(title) {
  const t = (title ?? "").trim();
  if (!t) return true;
  // Our own placeholder ("Casual · Oct 30 20:49") counts as generic — it must stay
  // replaceable until the session says something worth naming.
  if (/^casual\s*·\s*\w{3}\s+\d{1,2}\s+\d{1,2}:\d{2}$/i.test(t)) return true;
  return GENERIC.test(t);
}

export default {
  id: "session-namer",
  async setup(ctx) {
    const settled = new Set(); // sessions we never need to look at again
    const inflight = new Set();
    const lastCheck = new Map();

    const meta = async (sessionID) => {
      try {
        const s = await ctx.session.get({ sessionID });
        return {
          dir: s?.location?.directory ?? s?.directory ?? ctx.location?.directory,
          parent: s?.parentID,
          title: s?.title,
          created: s?.time?.created,
        };
      } catch {
        return { dir: ctx.location?.directory };
      }
    };
    const oursOf = async (sessionID) => {
      try {
        return await ctx.storage.get(`t:${sessionID}`);
      } catch {
        return undefined;
      }
    };

    const settle = async (sessionID, title) => {
      try {
        await ctx.session.update({ sessionID, title });
        await ctx.storage.set(`t:${sessionID}`, title);
      } catch {}
      settled.add(sessionID);
    };

    const retitle = async (sessionID, messages) => {
      if (!sessionID || settled.has(sessionID) || inflight.has(sessionID)) return;
      inflight.add(sessionID);
      try {
        const info = await meta(sessionID);
        if (info.parent) {
          settled.add(sessionID); // subagent sessions keep opencode's own titles
          return;
        }
        const current = (info.title ?? "").trim();
        const prev = await oursOf(sessionID);

        if (prev && current && current !== prev) {
          settled.add(sessionID); // a human renamed it — hands off forever
          return;
        }
        if (!prev && current && !isGeneric(current)) {
          settled.add(sessionID); // legacy session with a meaningful title already
          return;
        }
        if (prev && current === prev && !isGeneric(current) && !isThin(current)) {
          settled.add(sessionID); // named by us, and it has substance
          return;
        }

        const seen = lastCheck.get(sessionID) ?? 0;
        if (!prev && Date.now() - seen < RECHECK_MS) return;
        lastCheck.set(sessionID, Date.now());

        let texts = userTexts(messages);
        if (!texts.length) {
          try {
            texts = userTexts(await ctx.session.context({ sessionID }));
          } catch {}
        }
        if (!texts.length) return;

        const next = buildTitle({ texts, dir: info.dir, createdAt: info.created });
        if (next === current) {
          // A thin title ("Problem") stays upgradable — a later message may say more.
          if (!isGeneric(next) && !isThin(next)) settled.add(sessionID);
          return;
        }
        await settle(sessionID, next);
      } finally {
        inflight.delete(sessionID);
      }
    };

    // 1. Take over the initial title. Supplying a result also skips the model call.
    await ctx.session.hook("title", async (event) => {
      try {
        const info = await meta(event.sessionID);
        const title = buildTitle({
          texts: userTexts(event?.messages),
          dir: info.dir,
          createdAt: info.created,
        });
        event.result = title;
        // Remember it as ours so a later human rename is detectable.
        try {
          await ctx.storage.set(`t:${event.sessionID}`, title);
        } catch {}
      } catch {}
    });

    // 2. Repair it as soon as the conversation has something to say.
    await ctx.session.hook("context", (event) => {
      // fire-and-forget: naming must never slow a model call down
      void retitle(event?.sessionID, event?.messages).catch(() => {});
    });
  },
};
