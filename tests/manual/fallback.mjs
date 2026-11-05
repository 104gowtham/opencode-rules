import plugin from "file:///C:/Users/Hp/.config/opencode/plugins/auto-model-fallback.js";

const calls = [];
let hook = null;
const ctx = {
  session: {
    hook: async (name, fn) => { if (name === "retry") hook = fn; },
    switchModel: async ({ sessionID, model }) => { calls.push({ sessionID, model }); },
  },
};
await plugin.setup(ctx);
if (!hook) throw new Error("retry hook not registered");

const run = async (event) => {
  calls.length = 0;
  const e = { attempt: 2, decision: undefined, ...event, sessionID: event.sessionID || `ses_${Math.random().toString(36).slice(2)}` };
  await hook(e);
  return { decision: e.decision, switchedTo: calls[0]?.model ? `${calls[0].model.providerID}/${calls[0].model.id}` : null };
};

let pass = 0, fail = 0;
const check = (name, cond, got) => {
  if (cond) { pass++; console.log(`ok   ${name}`); }
  else { fail++; console.log(`FAIL ${name}  -> ${JSON.stringify(got)}`); }
};

// 1. Free-tier wall on the busy free model must jump to the NVIDIA lane, not another free rung.
let r = await run({
  model: { providerID: "opencode", id: "mimo-v2.6-flash-free" },
  error: { status: 429, message: "Free usage limit reached. Free models work in OpenCode" },
});
check("free wall -> nvidia ultra", r.switchedTo === "nvidia/nvidia/nemotron-3-ultra-550b-a55b", r);
check("free wall -> retry now", r.decision?.retry === true && r.decision?.delay === 0, r);

// 2. Any other free model hitting the same wall also goes straight to NVIDIA.
r = await run({
  model: { providerID: "opencode", id: "big-pickle" },
  error: { status: 429, message: "free-tier limit reached" },
});
check("unknown free model -> nvidia ultra", r.switchedTo === "nvidia/nvidia/nemotron-3-ultra-550b-a55b", r);

// 3. Plain overload (not the free wall) may use the full chain, still NVIDIA first.
r = await run({
  model: { providerID: "opencode", id: "big-pickle" },
  error: { status: 503, message: "service unavailable" },
});
check("overload -> nvidia ultra", r.switchedTo === "nvidia/nvidia/nemotron-3-ultra-550b-a55b", r);

// 4. Unrelated error (bad request) must be left alone.
r = await run({
  model: { providerID: "opencode", id: "big-pickle" },
  error: { status: 400, message: "invalid request" },
});
check("400 untouched", r.decision === undefined && r.switchedTo === null, r);

// 5. First attempt on a soft rate limit should let native backoff try once.
r = await run({
  attempt: 1,
  model: { providerID: "opencode", id: "big-pickle" },
  error: { status: 429, message: "too many requests" },
});
check("attempt 1 backoff", r.decision === undefined && r.switchedTo === null, r);

// 6. Free wall on attempt 1 still swaps immediately (nothing to back off for).
r = await run({
  attempt: 1,
  model: { providerID: "opencode", id: "big-pickle" },
  error: { status: 429, message: "Free usage limit reached" },
});
check("attempt 1 free wall swaps", r.switchedTo === "nvidia/nvidia/nemotron-3-ultra-550b-a55b", r);

// 7. If the session is already ON the NVIDIA lane and it stalls, drop to the second rung.
r = await run({
  model: { providerID: "nvidia", id: "nvidia/nemotron-3-ultra-550b-a55b" },
  error: { status: 429, message: "rate limit exceeded" },
});
check("ultra -> lightning", r.switchedTo === "nvidia/nvidia/nemotron-3.5-lightning-30b-a3b", r);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
