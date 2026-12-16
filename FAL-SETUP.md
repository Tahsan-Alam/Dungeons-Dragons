# MMAudio chapter sound effects

The game prepares optional SFX packs when a chapter opens. Generation happens on fal's servers; the game server builds bounded prompts, reserves spending, tracks queue jobs and stores completed audio. The browser preloads ready clips and plays them through the existing effects bus. Movement and combat never wait for generation.

## Safe defaults

No credentials are needed for development. Leave `FAL_MODE=fixture` and `FAL_ENABLE_PAID=DISABLED`. The game plays the existing credited recordings. Fixture requests prepare a manifest of those recordings without calling a provider, reserving money or requiring object storage. Automated tests use mocked transport with network access disabled.

Keep keys out of source code, browser fields, commands, chat and Git. Local secrets belong in ignored `.dev.vars`. Hosted credentials belong in secret bindings.

## Preparation and playback

- Luna writes a validated `soundPlan` in the same structured response as the world or guided revision. The plan contains a short inferred acoustic direction and up to ten explicit requests mapped to gameplay cues. The approved plan travels with the save. Drafting a world never submits an MMAudio job.
- `game/sound-pack.ts` selects up to ten two-second effects. Specific requests take priority. A universal request uses one clip for all effects except its named exceptions. Other cues use the inferred direction, creature families and hero classes. Worlds without a plan keep their biome templates and local themes. The seed comes from the first adventure, chapter and cue that need the sound, independently of gameplay randomness.
- `POST /api/audio/prepare` accepts `{adventure, recipe, generate}` for local solo. The adventure is the saved UUID; the recipe contains biome, classes, voice families, seed, chapter and the optional validated sound plan and theme. The chapter can also supply an allowlisted set of relevant events such as doors, rifts and boss attacks. Unknown triggers, duplicate directions for the same trigger and creature, URLs, markup and oversized descriptions are rejected.
- For rooms it accepts `{room, generate}` plus the saved seat Bearer token. The server reads the actual game; client recipes are ignored. Only the host may request new generation. Other seats may poll and load the same prepared manifest.
- The response contains `id`, `source` (fixture/fal/fallback), `state` (ready/preparing/partial) and cue-to-URL `clips`. The client polls up to 40 times with increasing delays. Hidden tabs pause polling; leaving an adventure cancels client preparation. Pending jobs resume on the next visit.
- `GET /api/audio/prepare` reports availability and fixture mode without making provider requests.
- `GET /api/audio/clips/:id` serves stored audio by immutable asset ID. Only the selected sound description and fixed generation settings go to fal. The game does not forward the original world brief, chat or player records. Clip URLs are public content identifiers.
- The sound director keeps choosing cues from confirmed game changes. Ready generated clips override the relevant cue; missing, corrupt, silent or undecodable clips use the recordings. The browser limits peak amplitude and rejects generated clips longer than four seconds. Opening saves stays silent; replays remain music-only. Switching views uses the same manifest.
- Scheduled effects are cancelled at chapter/adventure changes and when the tab is hidden. Late downloads cannot play historical effects. The narrator, music and interface recordings retain their existing controls.

### Directing effects

A request pairs a cue and a short sound description with an optional enemy name. Use the exact encounter name for an individual enemy. The director matches numbered instances of that name. For other enemies, the general action cue or the bundled recording remains available. Older drafts without an enemy field still load. If a legacy direction for movement or attack clearly names an approved foe, the chapter planner can route it without modifying the saved story.

```json
{
  "prompt": "Sharp ice cracks and fine crystals scattering across a frozen lake",
  "requests": [
    {"cue":"enemy-steps","enemy":"Ice Slime","prompt":"Sticky frozen slush squishes and snaps"},
    {"cue":"enemy-attack","enemy":"Ice Slime","prompt":"A sudden spray of sharp ice splinters"},
    {"cue":"step-wood","enemy":null,"prompt":"Hollow creaks on frost-covered timber"}
  ]
}
```

The planner gives explicit requests first choice of the ten slots. It fills remaining slots from chapter features, classes and creature families. `all` is reserved for a universal replacement. Named actions and specific surfaces take precedence. A missing recording leaves the usual fallback in place. Events that previously had no cue stay silent until a generated effect is ready.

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

Each cue looks up its own asset by model, template version, duration and normalized sound description. Matching ignores case, spacing and incidental punctuation across seeds and chapters. It recognizes small wording variations such as "two" and "2" while keeping word order, counts, pitch and other qualifiers. The cache compares normalized descriptions conservatively. A shared action name or setting is insufficient. Inferred creature sounds include the voice families and inferred footsteps include the environment. Material, pitch, count or action changes that alter the normalized prompt get new assets. Ready clips are checked against R2. A missing object uses a separate replacement receipt. Pending jobs are shared, so a second player does not pay for the same work.

The ledger allows at most ten new jobs per adventure or room per chapter, including failed and uncertain submissions. Cache hits cost no slots. Changing the active board, polling or joining from another tab cannot reset the count. Each preparation request performs at most two queue actions. Missing effects enter the queue before existing jobs are polled, subject to the same spending and concurrency limits. Status polling has a per-asset lease.

Queue URLs must match fal's origin, model and request ID before credentials are sent. Media is downloaded without credentials, with redirects rejected, an allowlisted origin, a one-megabyte cap and an audio signature check. Files are then stored in R2 so temporary fal URLs expiring cannot cause another bill.

Failures retain their spending reservation. Uncertain submissions are marked unknown and never resubmitted. Interrupted reservations older than a minute and queued jobs older than a day are held without regeneration; successful storage and pending ledger receipts reconcile on the next preparation. fal can perform its own infrastructure retries within one submitted job; this app never submits a second job to retry it.

## Legacy endpoint and validation

The earlier `POST /api/audio/effects` remains available for explicit one-off prompts. It returns temporary provider links and has its original six-day metadata cache. Chapter preparation uses durable assets instead.

`npm run check` runs typechecking, lint, pure engine tests, mocked provider/Worker tests and a production build. SFX tests cover fixture-only operation, room authentication, host permissions, shared manifests, budget refusal, concurrent requests, restart recovery, hostile URLs, corrupt files and immutable clip serving. Live listening checks require a separate approved sound-generation budget.
