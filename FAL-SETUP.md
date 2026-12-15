# MMAudio chapter sound effects

The game prepares optional SFX packs when a chapter opens. Generation happens on fal's servers; the game server builds bounded prompts, reserves spending, tracks queue jobs and stores completed audio. The browser preloads ready clips and plays them through the existing effects bus. Movement and combat never wait for generation.

## Safe defaults

No credentials are needed for development. Leave `FAL_MODE=fixture` and `FAL_ENABLE_PAID=DISABLED`. The game plays the existing credited recordings. Fixture requests prepare a manifest of those recordings without calling a provider, reserving money or requiring object storage. Automated tests use mocked transport with network access disabled.

Keep keys out of source code, browser fields, commands, chat and Git. Local secrets belong in ignored `.dev.vars`. Hosted credentials belong in secret bindings.

## Preparation and playback

- `game/sound-pack.ts` selects at most eight two-second effects from a closed vocabulary, using biome, hero classes and creature families. Model seeds derive from the saved adventure seed and chapter; the planner never consumes gameplay RNG.
- `POST /api/audio/prepare` accepts `{adventure, recipe, generate}` for local solo. The adventure is the saved UUID; recipe contains biome, classes, voice families, seed and chapter. Only allowlisted context reaches prompt templates.
- For rooms it accepts `{room, generate}` plus the saved seat Bearer token. The server reads the actual game; client recipes are ignored. Only the host may request new generation. Other seats may poll and load the same prepared manifest.
- The response contains `id`, `source` (fixture/fal/fallback), `state` (ready/preparing/partial) and cue-to-URL `clips`. The client polls at three-second intervals for at most 40 active attempts. Hidden tabs pause polling; leaving an adventure cancels client preparation. Pending jobs resume on the next visit.
- `GET /api/audio/prepare` reports availability and fixture mode without making provider requests.
- `GET /api/audio/clips/:id` serves stored audio by immutable asset ID. Generated prompts contain no player names or story prose, and clip URLs are public content identifiers.
- The sound director keeps choosing cues from confirmed game changes. Ready generated clips override the relevant cue; missing, corrupt, silent or undecodable clips use the recordings. The browser limits peak amplitude and rejects generated clips longer than four seconds. Opening saves stays silent; replays remain music-only. Switching views uses the same manifest.
- Scheduled effects are cancelled at chapter/adventure changes and when the tab is hidden. Late downloads cannot play historical effects. The narrator, music and interface recordings retain their existing controls.

Preparation is independent of the optional chapter illustration. It currently prepares the active chapter; speculative generation for future chapters is deliberately not enabled.

## Persistence and local setup

D1 tables `sfx_assets` and `sfx_packs` hold job state and manifests. Migration `0005_sfx_assets.sql` is additive. The shared spending ledger stores receipts, not audio. Existing adventures and receipts are preserved.

Run with servers stopped:

```sh
npm run local:setup
npm run dev -- --port 5347 --hostname 127.0.0.1
```

The `r2` entry in `.openai/hosting.json` declares the `SFX_BUCKET` binding. Local development uses the emulated `painted-realms-sfx-local` bucket. Sites provisions the hosted bucket when this configuration is published. Local clips and credentials stay on the development machine.

For live generation, the server needs the D1 migration, the R2 binding and a funded fal account. Set `FAL_KEY` as a server secret. Enable paid requests only when authorized by setting both switches.

```dotenv
FAL_MODE=mmaudio
FAL_ENABLE_PAID=I_ACCEPT_FAL_CHARGES
```

Game settings → AI Features → Generated effects becomes available when the server has storage and the required settings. It defaults to on when there is no saved preference. An explicit off setting is preserved. Outside Quick start, a solo player or party host with AI access and audible effects can prepare sounds after the first interaction. No OpenAI key is needed for sound effects. Missing credentials, consent, storage or allowance leave the recorded sounds available. Publishing requires a separate request.

## Queue, spending and failures

The model is `fal-ai/mmaudio-v2/text-to-audio`, through `queue.fal.run`. See [model schema](https://fal.ai/models/fal-ai/mmaudio-v2/text-to-audio/llms.txt) and [queue contract](https://fal.ai/docs/documentation/model-apis/inference/queue). At the last checked rate of $0.001 per output second, a two-second clip reserves $0.004 with the project's 2x margin. Each browser has a $2 FAL allowance per UTC day. Both providers share the site day and month ceilings. Scope names are `fal-audio:solo-<adventure>` or `fal-audio:room-<code>`.

A hash of the model, template version and sound specification identifies each asset. Durable reservations suppress concurrent or repeated submissions, including across party members and service restarts. Shared template assets can be reused across packs. Each preparation request performs at most two queue actions; status polling has a per-asset lease.

Queue URLs must match fal's origin, model and request ID before credentials are sent. Media is downloaded without credentials, with redirects rejected, an allowlisted origin, a one-megabyte cap and an audio signature check. Files are then stored in R2 so temporary fal URLs expiring cannot cause another bill.

Failures retain their spending reservation. Uncertain submissions are marked unknown and never resubmitted. Interrupted reservations older than a minute and queued jobs older than a day are held without regeneration; successful storage and pending ledger receipts reconcile on the next preparation. fal can perform its own infrastructure retries within one submitted job; this app never submits a second job to retry it.

## Legacy endpoint and validation

The earlier `POST /api/audio/effects` remains available for explicit one-off prompts. It returns temporary provider links and has its original six-day metadata cache. Chapter preparation uses durable assets instead.

`npm run check` runs typechecking, lint, pure engine tests, mocked provider/Worker tests and a production build. SFX tests cover fixture-only operation, room authentication, host permissions, shared manifests, budget refusal, concurrent requests, restart recovery, hostile URLs, corrupt files and immutable clip serving. Live listening checks require a separate approved sound-generation budget.
