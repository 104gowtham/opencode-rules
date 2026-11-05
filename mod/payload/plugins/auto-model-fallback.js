// auto-model-fallback — when the session's model hits a wall (rate limit, overload, or the model
// is gone), switch the session to a fallback model and retry immediately.
//
// V2 rewrite note: the V1 version subscribed to `session.error` and re-prompted the session with a
// per-message model override. V2 has no `session.error` event, but it has a first-class `retry` hook
// (runs after OpenCode classifies the failure, before any retry is scheduled) plus
// `session.switchModel`. So we hand OpenCode a decision instead of replaying the user's message.
// Trade-off vs V1: the switch is per-SESSION and persists (V1's was per-message) — after a fallback
// the session stays on the working model. That's the sane side of the trade: it won't bounce back
// onto a walled model. V1's toast is gone (no toast API in a promise plugin); we log to the server
// console instead, which shows up in the opencode logs.
//
// Routing (2026-10-17, revised 2026-11-05): FALLBACKS maps a primary model to the models to try
// after it walls out. Every model not listed falls onto DEFAULT_CHAIN.
//
// LESSON (2026-11-05): every "opencode/*-free" model shares ONE daily free-tier bucket, so
// swapping between them after a `Free usage limit reached` just hits the same wall again.
// The private lane below is the NVIDIA integration (own key/quotas, configured in opencode.jsonc)
// and must be tried BEFORE any opencode free rung. When the error is the free-tier wall itself,
// free rungs are skipped entirely - they cannot recover until the bucket resets.
// Caveat: NVIDIA's free endpoints are trial-tier (logged, no confidential data); the opencode
// free models are also non-private. Nothing here is a private lane - paid credit is.

// Separate quota from the opencode free pool. Verified 2026-11-05: both answer in ~1-3 s and
// emit proper tool_calls. (deepseek-v4.1-flash and minimax-m3.1-flash on NVIDIA time out - do not
// put them back without re-testing.)
const PRIVATE_LANE = [
  "nvidia/nvidia/nemotron-3-ultra-550b-a55b",
  "nvidia/nvidia/nemotron-3.5-lightning-30b-a3b",
]

// Same shared bucket as the primary free model - last resort only.
const FREE_RUNGS = [
  "opencode/longcat-2.5-preview-free",
  "opencode/mimo-v2.6-flash-free",
  "opencode/minimax-m3.1-flash-free",
  "opencode/beam-free",
]

const FALLBACKS = {
  "opencode/deepseek-v4.1-flash-free": [...PRIVATE_LANE, ...FREE_RUNGS],
  // This NVIDIA model hangs (30 s+, no response); route callers off it immediately.
  "nvidia/deepseek-ai/deepseek-v4.1-flash": [...PRIVATE_LANE, ...FREE_RUNGS],
}

// Generic last-resort chain for models with no explicit entry above.
const DEFAULT_CHAIN = [...PRIVATE_LANE, "opencode/deepseek-v4.1-flash-free", ...FREE_RUNGS]

const COOLDOWN_MS = 10_000

const keyOf = (m) => (m ? `${m.providerID}/${m.id}` : "")
const parseKey = (k) => {
  const i = k.indexOf("/")
  return { providerID: k.slice(0, i), id: k.slice(i + 1) }
}

const looksLikeRateLimit = (msg = "") =>
  /429|too many requests|rate.?limit|quota|overload|throttl|capacity|retry.?after|try again later|temporarily unavailable|usage limit|limit reached|econnreset|fetch failed|timeout|timed out/i.test(
    String(msg)
  )

// "Endpoint is unavailable." is the one that kept burning five retries on a dead
// free model — it matched none of the old patterns because it says "unavailable",
// not "not available".
const looksLikeUnusableModel = (msg = "") =>
  /model not found|provider not found|no models|not available|unavailable|does not exist|unable to resolve|no longer supported|deprecated|endpoint is unavailable|bad gateway|service unavailable|gateway time|internal server error/i.test(
    String(msg)
  )

export default {
  id: "auto-model-fallback",
  async setup(ctx) {
    const lastSwap = new Map() // sessionID -> ms
    const tried = new Map() // sessionID -> Set of "provider/id" already used this session

    await ctx.session.hook("retry", async (event) => {
      const err = event.error || {}
      const text = `${err.message ?? ""} ${err.response?.body ?? ""}`
      // The free-tier wall is account-wide: every `opencode/*-free` model shares that one bucket.
      // Retrying is pointless, so it skips the backoff gate and never picks another free rung.
      const sharedPoolDead = /free usage limit|free messages|free.?tier/i.test(text)
      const unusable = looksLikeUnusableModel(text)
      const throttled =
        Boolean(err.status && [429, 500, 502, 503, 504].includes(err.status)) ||
        looksLikeRateLimit(text)
      if (!unusable && !throttled) return
      // Give the native backoff one shot at a plain rate limit; swap straight away if the model is
      // gone or the shared free bucket is empty.
      if (!unusable && !sharedPoolDead && (event.attempt ?? 1) < 2) return

      const sid = event.sessionID
      const now = Date.now()
      if (now - (lastSwap.get(sid) || 0) < COOLDOWN_MS) return

      const failedKey = keyOf(event.model)
      const seen = tried.get(sid) || new Set()
      seen.add(failedKey)

      // Free rungs cannot recover while the shared bucket is empty - only the private lane can.
      const base = FALLBACKS[failedKey] || DEFAULT_CHAIN
      const candidates = sharedPoolDead ? base.filter((k) => !k.startsWith("opencode/")) : base
      let nextKey = candidates.find((k) => k !== failedKey && !seen.has(k))
      // Chain through a rung that has its own fallback (e.g. longcat -> ...), so we keep limping.
      if (!nextKey) {
        for (const k of candidates) {
          const deeper = (FALLBACKS[k] || []).find((d) => !seen.has(d) && d !== k)
          if (deeper) {
            nextKey = deeper
            break
          }
        }
      }
      if (!nextKey) return

      seen.add(nextKey)
      tried.set(sid, seen)
      lastSwap.set(sid, now)
      try {
        await ctx.session.switchModel({ sessionID: sid, model: parseKey(nextKey) })
        event.decision = { retry: true, delay: 0 }
        console.error(
          `[auto-model-fallback] ${failedKey} -> ${nextKey} (retry after ${event.attempt ?? 1} attempt(s))`
        )
      } catch (e) {
        console.error("[auto-model-fallback] switchModel failed:", e)
      }
    })
  },
}
