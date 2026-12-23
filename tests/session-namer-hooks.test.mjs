// Proves the `context` hook retitles WITHOUT any manual rename.
// Fake ctx replaces opencode entirely, so nothing else can touch the title.
import plugin from "file:///C:/Users/Hp/.config/opencode/plugins/session-namer.js";

let pass = 0;
const fails = [];
const check = (label, cond, extra) => {
  if (cond) {
    pass++;
    console.log("ok    " + label);
  } else {
    fails.push(label);
    console.log("FAIL  " + label + (extra ? "\n        " + extra : ""));
  }
};

const DIR = "C:\\Users\\Hp\\Desktop\\projects\\m2-mcq";
const CREATED = new Date(2026, 9, 30, 14, 5).getTime();

function makeCtx(state) {
  const calls = { update: [], storage: [] };
  const ctx = {
    location: { directory: DIR },
    session: {
      get: async () => state.info,
      update: async (a) => {
        calls.update.push(a);
        state.info.title = a.title;
      },
      context: async () => state.messages,
      hook: async (name, fn) => {
        state.hooks[name] = fn;
      },
    },
    storage: {
      get: async (k) => state.store.get(k),
      set: async (k, v) => {
        calls.storage.push([k, v]);
        state.store.set(k, v);
      },
    },
  };
  return { ctx, calls };
}

function fresh(info = {}) {
  return {
    info: { location: { directory: DIR }, time: { created: CREATED }, title: "", parentID: undefined, ...info },
    messages: [],
    store: new Map(),
    hooks: {},
  };
}

const fire = async (state, messages) => {
  state.messages = messages;
  await state.hooks.context({ sessionID: "ses_test", messages });
  await new Promise((r) => setTimeout(r, 30)); // hook is fire-and-forget
};

const U = (text) => ({ type: "user", text });

// ---- 0. the exact live regression (found 2026-10-30): a placeholder WE wrote must stay
//         upgradable, not look like a meaningful title. With no `title` hook any more, the
//         placeholder now comes from the context hook on a greeting-only first turn.
{
  const s = fresh();
  const { ctx, calls } = makeCtx(s);
  await plugin.setup(ctx);
  await fire(s, [U("heyyy")]);
  const first = calls.update.at(-1)?.title;
  check("greeting-only first turn gets the Casual placeholder", /^Casual ·/.test(first ?? ""), JSON.stringify(calls.update));
  await fire(s, [U("heyyy"), U("which element counters havoc in wuthering waves")]);
  const got = calls.update.at(-1)?.title;
  check("own placeholder is upgraded on the next turn", /element/i.test(got ?? ""), JSON.stringify(calls.update));
}

// ---- 1. greeting-only session: placeholder written, context cannot improve it
{
  const s = fresh();
  const { ctx, calls } = makeCtx(s);
  await plugin.setup(ctx);
  s.info.title = "Greeting"; // a session from before the plugin existed — no stored title of ours
  await fire(s, [U("hey")]);
  const last = calls.update.at(-1);
  check("context hook: legacy 'Greeting' renamed on next turn", !!last && last.title !== "Greeting", JSON.stringify(last));
}

// ---- 2. the real case: greeting first, substance on turn 2, no rename call anywhere
{
  const s = fresh();
  s.info.title = "Greeting"; // opencode's first guess
  const { ctx, calls } = makeCtx(s);
  await plugin.setup(ctx);
  await fire(s, [U("hey"), U("buddy the session titles are all over the place, fix the auto naming")]);
  check(
    "context hook: retitled from the second message",
    calls.update.length === 1 && /^m2-mcq . Session titles/.test(calls.update[0].title),
    JSON.stringify(calls.update),
  );
  check("context hook: recorded its own title for later comparison", s.store.get("t:ses_test") === calls.update[0].title);
}

// ---- 3. never fight a manual rename
{
  const s = fresh();
  s.info.title = "Greeting";
  const { ctx, calls } = makeCtx(s);
  await plugin.setup(ctx);
  await fire(s, [U("hey"), U("fix the auto naming for sessions")]);
  check("first retitle lands", calls.update.length === 1, JSON.stringify(calls.update));
  const before = calls.update.length;
  s.info.title = "My own hand-written title";
  await fire(s, [U("hey"), U("fix the auto naming for sessions"), U("and also make it prettier")]);
  check("manual rename is respected (no overwrite)", calls.update.length === before, JSON.stringify(calls.update.slice(before)));
}

// ---- 4. subagent sessions are left alone
{
  const s = fresh({ parentID: "ses_parent" });
  const { ctx, calls } = makeCtx(s);
  await plugin.setup(ctx);
  await fire(s, [U("do the thing")]);
  check("subagent session untouched", calls.update.length === 0, JSON.stringify(calls.update));
}

// ---- 5. already-meaningful legacy title is left alone
{
  const s = fresh({ title: "Tearing down M2-mcq and WR-mcq" });
  const { ctx, calls } = makeCtx(s);
  await plugin.setup(ctx);
  await fire(s, [U("hey"), U("also delete the backups")]);
  check("good legacy title untouched", calls.update.length === 0, JSON.stringify(calls.update));
}

// ---- 6. no repeat churn: once settled, later turns do no DB writes
{
  const s = fresh();
  s.info.title = "Greeting";
  const made = makeCtx(s);
  await plugin.setup(made.ctx);
  const fireOn = async (msgs) => {
    s.messages = msgs;
    await s.hooks.context({ sessionID: "ses_test", messages: msgs });
    await new Promise((r) => setTimeout(r, 30));
  };
  await fireOn([U("hey"), U("rebuild the pager component")]);
  const afterFirst = made.calls.update.length;
  await fireOn([U("hey"), U("rebuild the pager component"), U("use the google style dots")]);
  await fireOn([U("hey"), U("rebuild the pager component"), U("use the google style dots"), U("thanks buddy")]);
  check("settled session does zero further writes", made.calls.update.length === afterFirst && afterFirst === 1, JSON.stringify(made.calls.update));
}

console.log(`\n${pass}/${pass + fails.length} checks passed`);
if (fails.length) process.exit(1);
