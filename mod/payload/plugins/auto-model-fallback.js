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
// Routing (2026-10-17): FALLBACKS maps a primary model to the models to try after it walls out.
// The opencode DeepSeek free model routes to Longcat. Any model not listed falls onto DEFAULT_CHAIN.
// Every rung bills $0/token, so a rate-limit swap never quietly starts spending.

// primary "provider/id" -> ordered list of "provider/id" rungs to try when it wedges.
const FALLBACKS = {
  "opencode/deepseek-v4.1-flash-free": ["opencode/longcat-2.5-preview-free"],
  "nvidia/deepseek-ai/deepseek-v4.1-flash": ["opencode/longcat-2.5-preview-free"],
}

// Generic last-resort chain for models with no explicit entry above.
const DEFAULT_CHAIN = [
  "opencode/deepseek-v4.1-flash-free",
  "opencode/longcat-2.5-preview-free",
]

const COOLDOWN_MS = 30_000

const keyOf = (m) => (m ? `${m.providerID}/${m.id}` : "")
const parseKey = (k) => {
  const i = k.indexOf("/")
  return { providerID: k.slice(0, i), id: k.slice(i + 1) }
}

const looksLikeRateLimit = (msg = "") =>
  /429|too many requests|rate.?limit|quota|overload|throttl|capacity|retry.?after|try again later|temporarily unavailable|usage limit|limit reached/i.test(
    String(msg)
  )

const looksLikeUnusableModel = (msg = "") =>
  /model not found|provider not found|no models|not available|does not exist|unable to resolve/i.test(String(msg))

export default {
  id: "auto-model-fallback",
  async setup(ctx) {
    const lastSwap = new Map() // sessionID -> ms
    const tried = new Map() // sessionID -> Set of "provider/id" already used this session

    await ctx.session.hook("retry", async (event) => {
      const err = event.error || {}
      const text = `${err.message ?? ""} ${err.response?.body ?? ""}`
      const unusable = looksLikeUnusableModel(text)
      const throttled = err.status === 429 || err.status === 503 || looksLikeRateLimit(text)
      if (!unusable && !throttled) return
      // Give the native backoff one shot at a plain rate limit; swap straight away if the model is gone.
      if (!unusable && (event.attempt ?? 1) < 2) return

      const sid = event.sessionID
      const now = Date.now()
      if (now - (lastSwap.get(sid) || 0) < COOLDOWN_MS) return

      const failedKey = keyOf(event.model)
      const seen = tried.get(sid) || new Set()
      seen.add(failedKey)

      const candidates = FALLBACKS[failedKey] || DEFAULT_CHAIN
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
