# MMAudio through fal

The server endpoint `POST /api/audio/effects` uses `fal-ai/mmaudio-v2/text-to-audio` through the existing Worker's native fetch. No SDK, GPU, CLI or MCP install is needed. The key stays in the server environment. The current sound catalogue continues to play bundled files; automatic chapter generation and generated-clip playback are follow-up work.

## Local setup

1. Create an API-preset key at [fal API keys](https://fal.ai/dashboard/keys), or use fal's [browser approval setup](https://fal.ai/get-started.md). Use the funded personal/team account.
2. Save `FAL_KEY=your-key` in the ignored root `.dev.vars`. Preserve existing values. Never put the key in the browser, chat, Git, a URL or a command argument.
3. Run `npm run local:setup` with servers stopped to initialize the existing D1 ledger and rate-limit tables, then `npm run dev -- --port 5347 --hostname 127.0.0.1`. No new schema or hosted configuration is needed.
4. Keep `FAL_MODE=fixture` and `FAL_ENABLE_PAID=DISABLED` during ordinary development. A saved key alone enables no paid calls.

To enable paid calls after agreeing a budget, change these two settings in the local server's `.dev.vars` and restart it:

```dotenv
FAL_MODE=mmaudio
FAL_ENABLE_PAID=I_ACCEPT_FAL_CHARGES
```

No OpenAI key or paid text mode is required. The existing device AI opt-out and optional password policy still apply. These settings are independent of OpenAI's `AI_MODE` and `AI_ENABLE_AUDIO`.

## Try the project endpoint

From the developer console on the local game's own page, this free fixture request returns the existing local hit sample:

```js
const response = await fetch('/api/audio/effects', {
  method: 'POST',
  headers: {'Content-Type': 'application/json'},
  body: JSON.stringify({
    scope: 'my-audio-test',
    enabled: false,
    prompt: 'A single steel sword striking a wooden shield.',
    duration: 3
  })
});
const clip = await response.json();
console.log(clip);
```

For a deliberately paid generation, set `enabled: true` only after the server opt-in above and use a stable scope for that adventure or test. The response contains `source: 'fal'`, the model ID, `audio.url`, `audio.contentType`, `expiresAt`, and a request ID when supplied by fal. This setup does not autoplay a clip.

Input follows the verified [MMAudio schema](https://fal.ai/models/fal-ai/mmaudio-v2/text-to-audio/llms.txt): a nonempty prompt (up to 600 characters), explicit duration 1?30 seconds, optional `negative_prompt` (up to 400 characters, defaults to `speech, music`), `seed` (integer 0?65535, default 0), `num_steps` (integer 4?50, default 25) and `cfg_strength` (0?20, default 4.5). The application also requires a scope of 1?64 letters, digits, underscores or hyphens and an explicit boolean `enabled`. Extra fields are rejected.

## Spending and reuse

The [listed price](https://fal.ai/models/fal-ai/mmaudio-v2/text-to-audio) is $0.001 per generated second, checked November 26, 2026. A three-second clip costs about $0.003; the app reserves $0.006 before sending it, using the existing 2x margin. Reservations count against the same D1 ledger and unchanged `AI_CAMPAIGN_MICRO_USD`, `AI_DAY_MICRO_USD` and `AI_MONTH_MICRO_USD` settings as OpenAI. The per-scope identifier is `fal-audio:<scope>`; daily and monthly allowance is shared with all AI work in that database. Defaults are $0.40/scope, $1/day and $4/month; explicit existing overrides are preserved. See AI-USAGE-LIMITS.md. These controls apply only to requests through this project, not fal's playground or other clients.

The server allows one submission per model, scope and normalized input (including seed), checks access and same-origin requests, throttles calls, and bounds responses and execution to 60 seconds. Failures, 403 locks and uncertain timeouts are never automatically retried or refunded. Concurrent duplicate requests receive `FAL_PENDING`; completed duplicates reuse their receipt. A different seed explicitly requests a different variation and may spend again.

Only approved fal media URL origins are accepted. Clips remain on fal's temporary CDN; this setup caches metadata, not permanent audio files. The app stops reusing links after six days and returns `FAL_CLIP_EXPIRED` instead of charging again. Download and review clips you need to keep, or add durable object storage before automatic area preparation. Existing credited CC0 files are unchanged.

## Validation and hosting

`node --experimental-strip-types --test server/fal-audio.test.ts server/fal-audio-worker.test.ts` uses fixtures and network mocks only. `npm run check` also runs these tests. Neither command calls a paid model.

A key presence check does not verify provider access. A real generation requires explicit authorization, the correct funded fal account and remaining application allowance. View purchased credits at [fal credits](https://fal.ai/dashboard/usage-billing/credits). No live generation was needed for setup.

Local credentials do not configure the hosted game. Hosted use needs a separate server secret `FAL_KEY`, the explicit opt-in settings and the existing DB binding. Publishing remains a separate human request; preserve the existing Site identity and audience.
