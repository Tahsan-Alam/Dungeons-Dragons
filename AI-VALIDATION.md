# AI integration validation

## Demo rehearsal · December 12, 2026

These are local experiments on the review branch. The hosted release has its own code, settings and ledger. Use [the rehearsal guide](DEMO.md) to repeat the flow. Live model output, latency and the remaining shared allowance vary.

### What was checked with paid services

A synthetic story asked for keeper Mira, a missing light, a ferry and a two-room flooded signal tower. A follow-up renamed the ferry Dawnstar. The checks used temporary local game data. No real microphone, student data or room from the hosted game was involved.

| Path | Observation | Boundary |
| --- | --- | --- |
| OpenAI `gpt-6-luna` | The initial world, targeted revision and three hero ideas returned usable structured drafts. In one phone-sized session these took approximately 3.1 s, 2.2 s and 3.3 s. Tamsin Reed's backstory used both Mira and Dawnstar. | Review before committing. A long response previously hit the output limit. Compact responses reduce the risk. Invalid or incomplete proposals still require a fallback or retry. |
| Game Master | A real in-game answer proposed Aimed shot on Salt wisp 1 with two charges left. The player could inspect the target. Separate requests exercised campaign and structure planning, trait and hero changes, narration and legal choices. | The engine makes the roll, checks moves and commits the result. Structured validation cannot guarantee every sentence is correct. |
| OpenAI `gpt-6.1-terra` | One optional planner probe produced a valid result in about 2.4 s. | This sampled an alternative planner. An approved world stays intact at launch. |
| OpenAI `gpt-realtime-2.1-mini` | A checked reading played in the local game. One caption took about 2.4 s to prepare. Repeated requests exercised bounded clip reuse. | A transcript match checks wording. Use a listener to assess timbre, clarity and venue playback. |
| OpenAI `gpt-live-1` | Synthetic speech over the game's live connection proposed one edit. Mira and the player's unsent text survived. Mute stopped outgoing frames and hanging up released the tracks. | The requested “Dawnstar” came back as “Dawn Star”. The exact-spelling check failed. Confirm names in the preview and type corrections before approval. Test a human voice separately, with consent. |

These trials reused server credentials and existing caps. Reservations are conservative application estimates. Check the provider's billing record for actual costs. **No paid fal calls** were made. Matching existing art is distinct from painting an image. The generated image and effects paths have fixture coverage only in this pass.

### Repeatable checks without provider costs

- Run `npm run check` and the optional [browser rehearsal](DEMO.md#hosting-and-rehearsal-checks). The latter boots the production build in an isolated Worker using temporary D1 tables, blocks external Worker requests and checks the art request has generation off. It covers failed AI access and recovery, the solo companion count, hero creation and resume, title and picture spacing, a ten-seat party and an approved transfer to a third browser.
- Additional local checks exercised missing access, rejected edits, late microphone permissions, hung-up streams, a lost seat-transfer confirmation, reconnecting, and matching move summaries across two profiles. A [scripted sample](DEMO.md#repeat-the-playthrough-study) of 1,296 adventures across lengths, rules and party sizes reached an ending each time. For 108 sampled replays the outcome, random state and event sequence matched. These measure mechanics. Player enjoyment and long-campaign difficulty need human playtesting.
- A separate compatibility run created 144 disposable adventures with the previous main branch (`434f7ed`). The review build reproduced all 28,713 replay frames. The 34 in-progress saves also yielded the same state after one further action in each version. In Chromium, the review build resumed and saved one previous adventure and reached the last step of two earlier victories without modifying their replays.
- Before a live demo, check the installed app, two real phones, speaker levels, microphone consent and available allowance. Have a short built-in quest and a recording ready in case the network or provider is unavailable.

The sections below are dated records of earlier versions. Names, availability, limitations and test totals have changed since then.

## Living narrator creator — November 7, 2026

Implemented on feature/living-narrator from the locally published story-first
creator baseline. This update has not been deployed.

- npm run check passed: TypeScript, 236 tests, production build. Removed the
  dictation UI, HTTP route, implementation and their obsolete tests.
- Four browser flows reached play: built-in options and customized narrator,
  story and hero, at 1440px and 390px in Paint and Pixel. Confirmed identity,
  class, voice, world/location, duration and companion settings survived start.
- Additional 320px/768px, dark/light and reduced-motion checks showed no
  document overflow. Correct paired atlases loaded. Draft, stage and settings
  restored after reload; a successful game start cleared the completed draft.
- Delayed-response checks preserved newer typed prompts/messages, rejected stale
  suggestions, regenerated unselected heroes after story edits and kept the
  confirmed speaking identity separate from editable narrator traits.
- Real local production Worker WebSocket upgrades passed. GPT-Live Vesper audio
  reached browser PCM playback and drove the speaking animation. A synthetic
  microphone request generated Nyx as a sarcastic cat with glasses, selected the
  matching controls, and required explicit confirmation. Independent mic mute
  and automatic idle closure were observed. A separate confirmed Nyx played
  Willow without microphone capture. These used real provider calls, not mocks.
- A live AI story plus three generated hero options reached the server-backed
  game. No approved story was regenerated at start.
- First voice smoke found a dropped follow-up while a guide request was pending;
  a bounded latest-request queue and a longer quiet boundary fixed it. The guide
  now proposes concrete requested traits directly instead of asking redundant
  confirmation questions. Regression coverage includes this handoff.
- T3 preview opened but two screenshot attempts timed out. The previously
  authorized isolated Playwright Chrome Headless Shell fallback completed the
  visual/interaction checks. No browser profiles or sign-ins were reset.

The local ledger increased from $1.305679 to $1.907635: **$0.601956 in additional
conservative app reservations**. This is not verified billing and excludes host
agent/image-generation costs. Temporary paid flags and test password settings
were restored; the local default is again fixture-only. No paid retries happen
automatically in the application.

Independent source and screenshot critiques led to larger narrator artwork,
flatter controls, an adjacent AI enable action, a mobile appearance preview,
clearer confirmation, and stale-state fixes. Human microphone quality, perceived
accent/expressiveness, Safari/physical-device behavior and hosted operation of
this update remain unverified. Six reusable forms and overlays deliver instant
visual changes; arbitrary per-prompt bitmap generation is not implemented.

Evidence lives outside Git in the living QA folder: flows.json, edges.json,
final-layouts.json, live-round1.json, live-results.json, live-custom.json,
live-flow.json, final-check.log and named final screenshots.


Latest results: see the hosted/team-access, guided adventure and publication checkpoints below. Earlier sections preserve their own authorizations, accounting and readiness statements.

November 5, 2026. Feature branch based on exact transferred commit `d009c4769858f34e26135bfa5c6c2ad188909273`. Bundle was 31,752 bytes, SHA-256 `81de940b664f4c1f3264ff706c46afc0f0dee01b653bedc872ec3d7899a4272f`; `git bundle verify` succeeded before import. No incoming working-tree changes were present. Only the temporary bundle was deleted.

## Automated

Node 26.13.0 on Windows; `npm ci` and `npm run check` (types, 155 tests, production build). Original 141 tests preserved. New tests use fixtures, a mocked HTTP transport and SQLite-backed D1 adapters. They cover spend reservations under contention, scope/concurrency/storage limits, failed persistence, retries/duplicates/restarts, refusal/malformed/stale outputs, provider routing, legal choices without RNG mutation, saved replay narration, room authentication and concurrent state changes, plus audio gates/cache/retirement. No provider key or live API call was used.

Local D1 migrations were applied with `--local`. A real localhost HTTP flow passed create → start → saved campaign → narrate → legal suggestion → audio fallback → ordinary action, verifying persisted replay commands. Test room data stays in ignored `.wrangler/state`.

## Browser

URL: `http://127.0.0.1:5347/`. Playwright 1.58.2 with installed Microsoft Edge, isolated browser contexts. Browser plugin absent; T3 shared preview opened but two snapshots failed with `Preview automation snapshot timed out after 15000ms`, so validation used the permitted Playwright fallback. Its scripts/screenshots are outside Git at `C:/Users/mexic/.t3/scratch/painted-realms-qa/`.

| Check | Result |
| --- | --- |
| Page title/meaningful content/no framework overlay | Pass |
| Browser console/page errors | None in final matrix |
| Desktop Paint and Pixel | Pass, 1440×900 |
| Narrow Paint and Pixel | Pass, 390×844 |
| Actual art-style assertion | Pass, checked `html[data-theme]` after hydration |
| Horizontal document/dialog overflow | None |
| Optional prompts | All three saved; premise and character traits visible |
| Narration and suggestion | Saved caption, legal guard suggestion; no automatic action |
| Engine action | Ordinary Guard button still works |
| Replay/resume | Saved caption present in replay; campaign prompt survives resume |
| Screenshots | Setup, Storyteller and board captured for all four cases |

An initial test clicked the art toggle before hydration and mislabeled Paint as Pixel; those results were discarded and the entire matrix rerun with actual style assertions. Review of the desktop setup screenshot also caught unstyled textareas, now using the existing themed field styles. Narrow dialogs scroll vertically and retain their close control.

No new full-campaign browser walkthrough, physical device, Safari, screen reader or reliable FPS measurement. Existing automated complete-game/replay tests still pass. Dev hot reload emitted server-side multiple-renderer warnings; final browser runs had no console errors. Build reports Vinext's existing static route-classification notice, not a failed build.

Live model quality, billing, access permissions and paid voice quality remain unverified. That checkpoint used temporary Speech API audio; the follow-up below replaces it. Offline solo intentionally remains fixture-only; use a one-human server room to exercise the optional provider. Key provisioning is pending the user's secure setup/destination confirmation. No push or deployment.

## Spoken-narrator follow-up (November 5, 2026)

Continued `feature/conservative-ai-integration` directly from `609ac93`, with no incoming modifications, worktree, push or deployment. Replaced the temporary Speech API adapter with a bounded server-owned `gpt-realtime-2.1-mini` request using the documented Realtime protocol. Official endpoint, model, voice, event schemas, lifecycle and prices are linked in AI-OPTIONS.md. This is not an exact-verbatim API: reported audio and final-message transcripts must match the approved caption before playback; audible fidelity is unverified.

Final `npm run check` passed on Windows Node 26.13.0: typecheck, **164 tests**, production build. Ten dedicated speech tests replace the prior temporary-adapter test. They cover reserve-before-connect, disabled/key-only zero traffic, separate audio opt-in, character/byte/token/duration limits, budgets/storage/concurrency, duplicate requests and shared restart cache, transcript mismatch, malformed/missing/incomplete output, invalid session acknowledgement, HTTP refusal, event floods, timeout, abort/disconnect, late upgrade closure, WAV conversion and retained uncertain spending. Existing rules/replay/D1 contention tests still pass. `git diff --check` passed.

A separate local Miniflare test exercised the actual Workers WebSocketPair/101 Response interfaces, transcript validation, PCM WAV conversion and socket close with an injected in-process fake provider. It made no outbound provider request and disposed its runtime. The localhost HTTP/D1 fixture flow was rerun successfully (create/start/narrate/suggest/audio fallback/action/replay).

Shared preview opened the localhost page, but two new snapshot attempts both failed with `Preview automation snapshot timed out after 15000ms.` The tab was closed and validation used the permitted Playwright 1.58.2 / Microsoft Edge fallback. All four viewport/style cases passed: desktop 1440x900 and narrow 390x844, both Paint and Pixel. No page/console errors or horizontal document/dialog overflow. The ordinary setup/story/legal-action/replay/resume matrix passed again. The speech matrix exercised an authenticated local room with mocked audio responses/playback: Stop aborts pending fetch, a late result cannot play, paid audio honors voice volume, Stop pauses it, unavailable/failed requests use device speech, zero voice volume makes zero audio requests, and updated provider disclosure renders. Device synthesis was spied, not acoustically evaluated. Narrow dialogs scroll and keep their close control reachable; desktop controls fit. Screenshots were inspected.

Scripts/results/screenshots remain outside Git at `C:/Users/mexic/.t3/scratch/painted-realms-qa/`: `speech.mjs`, `speech-results.json`, `speech-worker.mjs`, `speech-{390,1440}-{Paint,Pixel}.png`, plus the rerun original matrix. Test browser contexts and runtime were closed; the task's dev server was stopped after validation.

No key was created, requested, installed or read, and no paid calls were made. The existing secure destination confirmation remains pending and untouched. Fixture-only defaults and separate paid-text/audio opt-ins remain unchanged; a key alone enables nothing. Live account permissions, protocol compatibility with the actual OpenAI service, voice quality, latency and billing still need a separately authorized budgeted test. No key-independent implementation blocker remains. The 600 KB shared ledger intentionally holds few large clips and falls back when full. Provider transport buffering happens before application event-size checks; the adapter rejects oversized events and closes immediately upon delivery. Budget reservations are conservative app accounting, not an exact billing guarantee.

## Authorized live validation and repairs (November 5, 2026)

This section supersedes the pending-key/no-live-results statements in the historical checkpoints above. Started from clean `7156b1e` on `feature/conservative-ai-integration`. Reused the installed service-account key under explicit authorization; no key creation, account billing changes, push, deployment or production writes. The previously blocked temporary-key artifacts were not touched.

### Findings and repairs

- The built local preview missed root `.dev.vars` because its Wrangler configuration lives in `dist/server`. `npm start` now resolves the root file explicitly, without copying secrets. The new entry point was used successfully for HTTP and browser validation.
- Workers native `fetch` threw `Illegal invocation` when stored and invoked as an object method. The default adapter now calls it through a wrapper.
- Workers rejects `redirect: 'error'`. Text and speech now use `manual` and reject non-success/non-upgrade responses, so credentials are not forwarded to a redirected destination.
- A real completed Realtime message uses `content.type: 'output_audio'`, not the previous fixture's `audio`. Corrected the validator and mock protocol. The actual observed transcript `The lantern glows.` matched; that attempt still rejected the final message before the fix and its reservation was retained.
- Added bounded, fixed-category receipt diagnostics without raw provider messages/secrets, and retained reported text usage even when validation rejects the output. A Miniflare regression test exercises native Workers fetch against an intercepted provider, with outbound networking disabled.

### Live model results

The official model pages, Structured Outputs guide and Realtime client/server event references linked in AI-OPTIONS.md were fetched again. Listed prices and requested schemas were checked before inference. Three authenticated `GET /v1/models/{id}` probes returned HTTP 200 with the exact requested IDs; these are catalog checks, not proof of inference.

| Model | Actual inference result |
| --- | --- |
| `gpt-6-luna` | Successful campaign/character plan, narration and legal guard suggestion through actual localhost room routes. |
| `gpt-realtime-2.1-mini` | Three bounded inference attempts. First returned fallback before diagnostics existed. Second produced matching short transcript/audio events but was rejected by the incorrect final content-type check. After repair, the final route failed exact transcript validation and withheld playback. Access and inference are verified; playable paid audio is **not** verified. |
| `gpt-6.1-terra` | Catalog accessible; optional planner inference deliberately not invoked. |

The live text room had one human, no bots, a courier/shard prompt, personality preferences and seed `live-budgeted-20261105`. Accepted campaign prose stayed within the woodland/three-shard premise. Human name `Rowan Live`, ranger class and personality were preserved. Narration was `A crooked path leads toward the first shard.`, grounded in the initial committed event. The suggestion selected the engine's guard action and did not execute it. Fresh engine construction reproduced tiles and RNG; replay reconstruction matched the saved game exactly. Generated prose itself is not deterministic and semantic grounding beyond this small sample is not guaranteed.

Repeated identical narration, suggestion and failed-audio requests before disabling reused persisted results with an unchanged ledger. HTTP reload and replay retained the campaign, identity and caption. The browser later reopened the same live-generated campaign after a server restart with paid features disabled. Failure deduplication was never reset to obtain another attempt.

A non-generating Realtime configuration probe verified voice `marin`, mu-law output, disabled VAD/transcription, empty tools and the 1,800-token cap; it never sent `response.create`. The final paid-audio route used a separately created fixture room to avoid further text spending. The final transcript mismatch was rejected without playing partial audio. No microphone, ongoing conversation, automatic retry or free-running session was used. There is no successful live cached WAV or acoustic-quality claim.

### Accounting and shutdown

The existing local D1 ledger began empty; it was never erased or reset. All billable routes and the direct speech diagnostic shared that ledger and its atomic reservations. Local ceilings were $0.10/campaign, $0.25/day and $0.25/month, below the authorized $0.50 task maximum. Tests ran within one UTC day/month. The direct diagnostic reserved before opening its transport and used the same caps as the server. No other direct generation probes were used.

- **6 provider inference requests:** 3 text and 3 speech (2 route speech attempts, 1 direct Workers diagnostic).
- **8 reserved attempts:** the 6 above plus 2 text attempts that failed locally before outbound HTTP. An initial fixture-only setup and two server-not-ready calls made no reservation/provider call.
- **$0.249831 retained reservations:** $0.011712 text, including $0.005396 for the two local failures; $0.238119 for three speech attempts. No pending receipt remains. No refunds were applied.
- Successful text usage: plan 438 input/108 output, narration 398/27, suggestion 1,324/15. Total 2,160 input/150 output. Estimated $0.000291 at uncached Standard rates, or $0.000345 conservatively pricing all input as cache writes.
- The direct speech diagnostic reported 67 text-input tokens and 51 output tokens (17 text, 34 audio): approximately $0.000761 using the documented modality rates. Its full $0.079373 reservation remains despite validation rejection. The other two speech attempts have unknown usage; both retain full reservations. Known-usage estimates exclude those attempts and are **not total confirmed billing**.
- Confirmed provider billing was not obtained. The retained $0.249831 is the conservative task accounting, not an invoice or a claim of actual charges. No $10 account cap was set or assumed.

The durable record and safe provider trace are outside Git at `C:/Users/mexic/.t3/scratch/painted-realms-qa/live-20261105/record.json` and `speech-diagnostic.json`; the original receipts remain in ignored `.wrangler/state`. Final `.dev.vars` has `AI_MODE=fixture`, `AI_ENABLE_PAID=DISABLED`, `AI_ENABLE_AUDIO=DISABLED`. The installed key is preserved. Task-owned servers, browsers and Miniflare runtimes were stopped; user-owned processes were preserved.

### Automated and browser evidence

Final `npm run check`: typecheck, **167 passing tests**, production build. Tests use fake transports and do not read `.dev.vars` or call the provider; the new Workers test disables real networking. Existing coverage includes concurrency/durable dedup, budget and storage exhaustion, missing key/disabled modes, auth/rate/timeout/provider errors, cancellation, malformed/stale output, forbidden actions, immutable facts, replay and recovery. Arbitrary off-story prose is not semantically guaranteed to be rejected. The native WebSocketPair/WAV/closure fixture and real HTTP/D1 fixture flow also passed after the repairs. One earlier build hit Windows' locked `dist` while the preview ran; stopping the task-owned preview resolved it.

Browser plugin unavailable; regular Playwright 1.58.2 with installed Microsoft Edge was used as explicitly requested. No T3 preview or desktop automation was used. Isolated agent-owned contexts at `http://127.0.0.1:5347`, desktop 1440x900 and narrow 390x844, both Paint and Pixel:

| Check | Result |
| --- | --- |
| Page identity, meaningful UI, no framework overlay | Pass |
| Browser page/console errors | None in all three final matrices |
| Document/dialog horizontal overflow | None; screenshots inspected |
| Solo prompts, narration, guard suggestion, ordinary guard, replay/resume | Pass, fixture mode |
| Actual live-generated campaign/caption after restart/reload | Pass in all four viewport/style combinations |
| Live-generated character identity and caption in replay | Pass; presentation switches retained state |
| Stop aborts pending speech; late result cannot play | Pass with mocked transport |
| Paid playback volume/stop; fallback; muted zero requests | Pass with mocked playback, not live audio |
| Live playable paid audio, acoustic fidelity, shared successful live audio cache | Not established; transcript gate withheld audio |

Scripts, JSON results and screenshots are in the same external `live-20261105` directory: `results.json`, `speech-results.json`, `live-browser-results.json`, `story-*`, `speech-*`, `live-text-*`. Two browser-script assumptions were corrected once each (resume has no chapter Continue button; caption appears in both journal and dialog). No browser backend switch was needed. No physical-device/Safari/screen-reader/full-campaign or acoustic quality validation was performed in this task.

Readiness: bounded Luna text can be used experimentally with explicit opt-in. Keep paid speech off: after protocol repairs, exact transcript fidelity and successful playable/cached speech still require a later budgeted validation. Do not weaken the transcript check or reset receipts to make the test pass.

## Speech completion follow-up (November 5, 2026)

Continued from `3ea55e3` on the same feature branch. This section supersedes the earlier statement that no playable live clip exists. No push, deployment, account billing change, new key, text inference, alternate model, microphone or Decisions API work. The rejected Temp cleanup artifacts were untouched.

### Evidence and fix

The old diagnostic confirmed the previously repaired `output_audio` content type. The original final-route receipt recorded only `transcript_mismatch`; it did not preserve the transcript or deltas, so its exact cause cannot be reconstructed. Inspection found a separate reproducible inconsistency: completed transcripts allowed whitespace normalization while the concatenated stream required byte equality. The same narrow comparison now applies at each boundary. Failure diagnostics separately identify audio-caption, stream-completion and final-message mismatches without persisting raw provider prose in the app ledger.

Official [Realtime conversations](https://developers.openai.com/api/docs/guides/realtime-conversations) documents explicit reading instructions with empty input to exclude conversational context. The request now follows that pattern, quoting the caption as data and retaining `conversation:none`, no tools and one response. The [client reference](https://developers.openai.com/api/reference/resources/realtime/client-events) cautions that instructions are not guaranteed. The [server reference](https://developers.openai.com/api/reference/resources/realtime/server-events) was checked for completion/transcript events. The [Speech guide](https://developers.openai.com/api/docs/guides/text-to-speech) does not establish this model as a supported Speech endpoint alternative. No alternate endpoint/model experiment was made.

First additional request used the already approved narration `A crooked path leads toward the first shard.`. The provider streamed and completed exactly those words and the period, but enclosed the entire transcript in straight double quotes. This is concrete new evidence, not proof of the old route's cause. Audio was withheld and the full reservation retained. The parser now permits **one balanced enclosing double-quote pair**, straight or curly, plus existing whitespace normalization. Interior punctuation, case and word order are unchanged. Tests reject missing/added/duplicated/reordered words, negation changes, unbalanced/nested quotes and changed interior punctuation. This is typography normalization, not a fuzzy semantic comparison.

The second and final allowed additional request returned the same quoted transcript and passed every completion gate. It produced 22,800 mu-law bytes, converted to a 45,644-byte mono 8 kHz PCM WAV, **2.85 seconds**. Successful usage was 75 text-input tokens and 80 output tokens (23 text, 57 audio). The request/adapter cache version was not changed: all old failed receipts still deduplicate. The two explicitly authorized experiments used distinct validation scopes; neither reset a failed room receipt.

### Playback and cache evidence

Regular Playwright 1.58.2 with installed Microsoft Edge, isolated task-owned contexts, localhost `http://127.0.0.1:5347`. Browser plugin unavailable; regular Edge was explicitly requested. No T3 preview/desktop tools or user-owned browser profiles were used. The frontend testing skill guided the flow: reopen the saved live-text room, open Storyteller, read the approved caption, stop/replay, change volume and cancel a pending response.

All four combinations passed: desktop 1440x900 and narrow 390x844, Paint and Pixel. Page identity and meaningful app/dialog content passed; no framework overlay, console/page errors or horizontal overflow. Screenshots were captured; desktop Paint and narrow Pixel were inspected. Native `HTMLAudioElement` decoded the live WAV, advanced time and reached `ended` on replay with no media error. Stop set `paused`; volume 0.75 and 0.35 and playback rate 0.95 were observed. Muting made zero audio requests. A deliberately delayed response after Stop never created a player or spoke device fallback. Device fallback invocation was spied, not listened to. Socket abort/timeout/cancellation remain fixture-tested; no extra paid cancellation experiment was made.

Two independent `GameAI` instances read the same persisted clip with generation disabled, including a different event ID. The browser harness made another 12 real D1/GameAI cache reads; provider-call count remained zero and the entire ledger was unchanged. **Boundary:** browser `/assist` audio responses were intercepted and fulfilled from these actual cached reads. Native Audio was instrumented, not mocked. This verifies the live clip, service cache and UI controls, but not fresh generation through the production HTTP route end-to-end. The service key stays server-side; no browser credential was used. No direct listening occurred, so neither acoustic quality nor audible word fidelity is claimed. Transcript equivalence cannot prove what the audio sounds like. Device narration fallback remains available.

### Cumulative accounting and shutdown

The current [model prices](https://developers.openai.com/api/docs/models/gpt-realtime-2.1-mini) were fetched before testing: $0.60/M text input, $2.40/M text output and $20/M audio output. Each additional request retained the full **$0.079373** reservation before opening a connection: 2 x ((4,096 input-byte bound + 2,048 framing tokens) x $0.60/M + 1,800 maximum output tokens x $20/M). All output is conservatively priced as audio, including reasoning. Both requests retained 15-second wall deadlines, 30-second/240,000-byte audio caps, bounded wire/events, empty input context, no audio input and no automatic retries. The actual approved input was only eight words. A local standalone harness set its daily/monthly ceilings to exactly the prior cumulative reservations plus the next reservation; app defaults, `.dev.vars` ceilings and provider/global settings were unchanged.

- Original reservations **$0.249831** + new **$0.158746** = **$0.408577** cumulative, below the single **$0.50** authorization.
- **10 reserved attempts** total: **8 provider inference requests** (3 text, 5 speech), plus the original 2 local transport failures. No new catalog/configuration probes. All receipts are done; no reservation was refunded or erased.
- **$0.091423** arithmetic allowance remains, but the two-request follow-up authorization is exhausted. No further paid request is authorized by this test.
- Successful new speech usage estimates **$0.0012402** at listed rates. The first new failure lacks completed usage; its full reservation remains. Actual cumulative provider billing is still **unknown**, not $0.408577 or the sum of known estimates.

`npm run check` passed: types, **171 tests**, production build. Four new regressions cover the isolated request, fragmented stream/ordering, boundary-specific rejection and observed enclosing quotes. Existing engine/replay, durable caps/cache, Workers and cancellation tests pass. `git diff --check` passed. No game rules, identity, replay data or UI implementation changed.

Evidence remains outside Git in `C:/Users/mexic/.t3/scratch/painted-realms-qa/live-20261105/`: updated `record.json` (original summary retained), `speech-followup-trace.json`, `speech-followup-final-trace.json`, `speech-followup.wav`, `speech-live-browser-results.json`, `speech-live-*` screenshots and `speech-followup-check.log`. Scripts remain in the parent scratch directory. Original receipts and the new cached clip remain in ignored `.wrangler/state`.

Final flags were verified unchanged: `AI_MODE=fixture`, `AI_ENABLE_PAID=DISABLED`, `AI_ENABLE_AUDIO=DISABLED`. Installed key preserved. Task-owned browser contexts, Miniflare runtimes and localhost server were stopped; port 5347 has no listener. Paid speech stays disabled by default. One playable short sample is established; general reliability, acoustic fidelity and fresh production-route playback remain unverified.
## Windows release validation (November 6, 2026)

This section supersedes earlier readiness/accounting statements above. Work began on clean `feature/conservative-ai-integration` at `523f9b0`. No deployment, access change, PR or GitHub push was performed. Parent publication and hosted verification remain required before push.

### Changes and review

- Reauthorize the seat after awaiting speech or a suggestion, before returning its result. A revoked seat is rejected even if a future revocation path does not change the room version. A regression covers both asynchronous paths.
- Explain local narration fallback in Storyteller and replace its obsolete claim that no live testing occurred with the actual transcript/acoustic limitation.
- Add a native Workers test of application create/start routes, runtime secret bindings, both D1 migrations, missing bearer rejection, bounded quota-error fallback, durable receipt retention and idempotent retry. It disables external networking and uses a fake provider; it is not live hosted evidence.
- Reviewed authoritative actions, transcript gates, budgets, D1 compare-and-swap/cache, stale result protection, timeout/abort paths, build configuration and migrations. No engine or paid default changes. No broader semantic guarantee for generated flavor is implied.

### Actual application and browser evidence

Node 26.13.0, built Worker served at `http://127.0.0.1:5347`, existing local D1. Browser plugin not available; used installed regular Microsoft Edge through Playwright, as explicitly requested. No T3 preview, T3 desktop control or user-owned browser profile. Agent-owned contexts were closed.

| Check | Evidence / result |
| --- | --- |
| Live text through application HTTP routes | Two Luna campaign/narration pairs accepted, human names/classes preserved; legal guard suggestion accepted for active seat. |
| Fresh speech through Storyteller | Actual POST `/api/rooms/:code/assist`, no route interception or fake provider. Caption: `The first shard waits somewhere nearby.` Realtime returned accepted transcript and a 3.05-second, 48,844-byte mono 8 kHz WAV. |
| Native playback | Edge Audio decoded, advanced time, replayed to `ended`, had no media error; Stop paused, volume changed from 0.75 to 0.35, rate 0.95. Native Audio was observed, not mocked. No audio listening occurred. |
| Shared durable cache | Twelve browser audio requests produced one new receipt. Guest read the same cached clip after server restart with generation disabled; no new reservation. Non-host fresh generation returned fallback without spending. |
| Desktop/mobile Paint and Pixel | 1440x900 and 390x844. Page identity, meaningful content, no framework overlay, no console/page errors or horizontal overflow. Screenshots saved and representative desktop/mobile screenshots inspected. |
| Two seats, real HTTP/D1 | Join request retry retained the seat; rejoin after start worked for that request, new join rejected. Both seats took legal guard/end turns. Out-of-turn commands and invalid bearer rejected. Concurrent same-version actions returned one 200 and one 409. Non-host narration rejected. |
| Presentation/persistence | Both browser seats opened the same game, switched Paint/Pixel and 2D/2.5D, used light/dark settings, reloaded and opened replay. Server game and identity unchanged; reconstructed replay exactly matched game. |
| Fixture fallback | With paid flags disabled, campaign/narration stayed fixture-sourced and playable. Shared audio remained readable. Ledger unchanged throughout fixture multiplayer/browser run. |
| Cancellation/provider failure | Automated fake-transport coverage: timeout, abort, late socket closure, stream caps, transcript rejection, provider categories, cache/dedup and budget exhaustion. Prior browser delayed-response cancellation test remains applicable. No new paid cancellation/failure experiment was needed. |

The first two-seat script incorrectly requested a suggestion for the host when the guest owned the turn; HTTP 400 correctly prevented spending. That harness had not saved its new session credentials before failing. A second, recorded two-seat experiment saved sessions first and used the actual active seat. The first campaign/narration receipts remain retained. No failed receipt was cleared or retried to force generation. No browser backend recovery/fallback was required.

### Accounting

Official [Luna pricing](https://developers.openai.com/api/docs/models/gpt-6-luna) and [Realtime Mini pricing](https://developers.openai.com/api/docs/models/gpt-realtime-2.1-mini) were rechecked before calls: Luna $0.125/M cache-write input and $0.50/M output; Realtime $0.60/M text input and $20/M audio output. Existing reservations use byte/framing bounds and 2x margin; speech charges all 1,800 output tokens at the audio rate before opening its connection, with the existing 15-second deadline and 30-second audio cap. No unbounded retries, tools, microphone, Terra inference or billing changes.

| Actual new inference | Retained microdollars | Reported input / output tokens |
| --- | ---: | ---: |
| First plan | 2,737 | 493 / 174 |
| First narration | 1,587 | 464 / 27 |
| Second plan | 2,737 | 503 / 184 |
| Second narration | 1,587 | 474 / 25 |
| Active-seat suggestion | 1,896 | 1,063 / 15 |
| Fresh route speech | 79,373 | 73 / 94 |
| **Phase total (six calls)** | **89,917 ($0.089917)** | |

Prior retained $0.408577 + this phase $0.089917 = **$0.498494 cumulative**, below the user's $5 total and this phase's $1.50 additional allowance. The operational monthly ceiling was only $0.508577, admitting at most $0.10 additional against the intact existing ledger. All six new receipts completed; no refund/reset. Text usage estimates $0.0005122 at Standard input rates or $0.000587125 pricing all input as cache writes. Speech modality breakdown was not retained; pricing all 94 output tokens as audio gives a conservative $0.0019238 usage estimate. Neither these estimates nor retained reservations are confirmed billing; historical unknown usage remains unknown. **$4.501506** remains against the total cap for the parent, subject to all later reservations elsewhere.

Durable phase evidence: `C:/Users/mexic/.t3/scratch/painted-realms-qa/release-20261106/record.json`, `browser-results.json`, `multiplayer-results.json`, `route-speech.wav`, screenshots and check logs. Temporary scripts reside in the parent scratch directory; credentials/session records/local DB are not committed or packaged. Earlier evidence/ledger preserved. The denied Temp cleanup folder was untouched.

Final local flags: `AI_MODE=fixture`, `AI_ENABLE_PAID=DISABLED`, `AI_ENABLE_AUDIO=DISABLED`; campaign/day/month ceilings restored to 100000/250000/250000. Key and original D1 retained. Owned server and browser sessions stopped. Final `npm run check`: types, **173 tests**, production build. Secret-content scans of tracked source/build output and `git diff --check` also pass.

Readiness: ready for the parent's existing-Site publication and bounded hosted checks, not a claim of hosted release success. Sites runtime had no configured values (revision 0); see AI-SETUP.md for key names, safe caps, migrations and build requirements. Validate actual hosted secret delivery, routes, persistence and speech before GitHub push. Audible quality, physical devices, Safari, assistive technology and a full campaign playthrough remain outside this evidence. Keep paid defaults off.


## Hosted release checkpoint (November 6, 2026)

The reviewed release was deployed as Site version 7 and PR #3 merged to main (`d064da0`, same source tree as `2696d91`). Hosted Luna campaign/character planning, persisted narration and legal suggestions passed. A fresh hosted 3.3-second WAV played in native Chrome, with Stop, volume and rate controls; cached playback still worked after paid flags were disabled in environment revision 4. Desktop/mobile Paint and Pixel passed without overflow or browser errors. No acoustic-fidelity claim. Conservative cross-machine test accounting was at most $0.598494 ($0.498494 retained Windows reservations plus the entire $0.10 hosted allowance), not confirmed provider billing.

## Team access checkpoint (November 6, 2026)

Added a password verifier, opaque remembered-device cookie and D1 authorization check before all paid-capable application routes. A device defaults to enabled after the first password entry and retains the on/off choice across visits; enabling again needs no password. Forgetting the device removes access. Cookie expiry is one year, and replacing the verifier revokes previous grants. Additive migrations `0002` and `0003` preserve existing rooms and spend history. Credentials/passwords are absent from source and fixtures; the password helper emits only a salted verifier.

`npm run check` passes 176 tests, types and production build. Added native Workers/D1 route coverage with fake credentials and external networking disabled: missing/forged/incorrect/expired/revoked access, disabled-device memory/re-enable, no-provider locked start/narration/assist, existing seat authentication, password attempt limits, origin rejection, cookie flags, session storage bounds and configured cap bounds. No paid inference is needed for these tests.

Regular installed Chrome via Playwright was used because the Browser plugin is unavailable. Local desktop 1440×900 and mobile 390×844 in Paint and Pixel passed the settings flow: incorrect password, unlock, reload, disable, reload still disabled, enable without password, forget, and keyboard tab navigation. No horizontal document/dialog/content overflow or unexpected console/page errors. Screenshots/results are outside Git in `/Users/richie/.t3/scratch/painted-realms-team-ai-20261106/`. The isolated local server used a fake provider key and a separate temporary D1 database; the browser made no generation requests.

The owner authorized a public game with password-gated paid AI and $25/month shared reservations, with $2/day and $0.50/campaign safeguards. Publication and hosted team-access checks are recorded in the PR after deployment; these local checks alone do not verify hosted configuration. Actual OpenAI billing remains unconfirmed. Local developer ledgers are independent of the hosted allowance.

## Guided adventure validation (November 6, 2026)

Branch: `feature/guided-ai-adventures`. This section supersedes the earlier browser-unavailable status and the previous phase's accounting/shutdown snapshots. Local credentials support API testing, so the user's conditional hosted publication was unnecessary. No hosted runtime or hosted release is certified here. The three-judge panel completed on commit `36631e2`; the tenth and final correction round is recorded below. No post-correction rescore is claimed.

### Player experience and integration

- Home's Continue adventure card wraps at narrow widths. Setup presents hero, story, then review; joining uses hero and invite steps. Rules, seed and other fine-tuning stay optional.
- Settings → Table → AI adventures selects the default for new quests; setup overrides it for one quest. AI solo creates a saved server room and starts directly; a failed start retains recoverable party camp. Local solo remains playable without credentials.
- Quest suggestions are optional. Dictation records visibly for at most 60 seconds, sends verified mono 16 kHz PCM only after stopping, and offers editable transcript review before insertion. Cleanup preserves exclusions, names and deliberate repetition; pending permission, capture and transcription can be cancelled. Unapplied transcripts require use or discard before leaving the step.
- Short, standard and long select 1, 3 and 5 playable chapters, not guaranteed minutes. Explicit host controls save creative direction, request shorter narration, or end at the current chapter's gateway after its encounter and shard objective. Keep going cancels an early ending. Ordinary turns, combat and movement remain engine-owned.
- Pip is available from the board. The Paint and Pixel avatars blink and animate during speech, respect reduced motion, and stop with playback. Guidance makes no moves; story changes are explicit, persisted and replayed.
- AI plans the custom premise and companion recipes. Saved identities, chapter memories, creative direction and legal choices inform later narration. AI quests save tellings at chapter boundaries and the ending; polling, replay and presentation changes do not generate. A planned story resolution becomes a committed story event only at legal victory, when it can close the custom premise.
- Character art derives from validated class/color recipes shared by the paired SVG libraries. Trees, paths and common scenery reuse existing artwork. This phase adds no novel raster-image generation or unconstrained map generation. Existing movement, attack and dice animations remain in use.

### Implementation and review rounds

1. Implementation: types and 180 tests passed, including legal full playthroughs, 1/3/5-chapter endings, authorization and exact replay.
2. Integration: 190 tests and a production build passed. Mock transcription covered WAV duration/format, response byte limits, reservation before transmission, duplicate caching, retained failures and no paid retries. Real local application routes accepted planning, guidance and narration; instructions were repaired when the initial plan underused the custom premise.
3. Live quality: the corrected planner preserved the missing lighthouse keeper and coastal mystery, and accepted three character recipes. The HTTP short quest reached victory through 12 legal commands and companion turns and reconstructed exactly from replay. Synthetic speech transcription retained “no spiders.” A response-wrapping defect was fixed; duplicate transcription then reused its durable cache.
4. Initial independent review: Sol and Terra inspected implementation and sanitized runtime evidence at extra-high reasoning. They found the ending-dialog handoff, unsuccessful steering shown as success, early-ending reversal, per-quest preferences leaking into defaults, and dictation permission/review lifecycle problems.
5. Regression: those supported findings were addressed. The victory dialog displays the accepted farewell; failed steering retains input; Keep going reverses an early ending; setup has a local override; dictation blocks navigation during unapplied review and stops late microphone streams. At that checkpoint `npm run check` passed type checking, 197 tests and a production build; `git diff --check` passed.
6. Approved browser workflows: desktop/phone Paint/Pixel flows exercised setup, defaults, narration help, reversible endings, game actions, style identity, rename, Continue and resume. Visual review caught and fixed the blank mobile narrator icon.
7. Live browser and voice behavior: synthetic microphone audio reached GPT Transcribe and editable review. Live planning, help, narration and a legal 12-command UI victory passed; a planned payoff resolves the custom premise only after engine-owned victory. Early endings preserve the shorter conclusion; future payoff text is withheld from model context until committed. Deterministic speech events verified actual UI talking/Stop state and motion preferences, without claiming audible fidelity.
8. Final art and production regression: sixteen biome/style/view/viewport scenes matched the actual party. A production-build two-human session passed readiness, start, turn transfer, save/reconnect and replay navigation. Final **`npm run check` passed types, 200 tests and production build**; `git diff --check` passed. Focused lint on the new UI files has no errors and two lifecycle-ref warnings; the broad repository lint still has pre-existing debt and is not claimed passing.
9. Final three-model judging: completed after the above fixes and browser evidence on commit `36631e2`. Scores and findings are below.
10. Final supported corrections: story timing now changes only for complete explicit commands, with typographic apostrophes normalized. Creative requests such as “Finish the story with a dragon appearing” remain story direction; “Please don’t end the story yet” and “No early ending, please” cannot accidentally shorten the game and can cancel a selected early ending. Pending dictation now guards header navigation, brand, browser Back and unload, in addition to setup controls. Four desktop/phone Paint/Pixel browser regressions preserved transcripts and restored navigation after discard (`round10-results.json`). The human-name finding was not reproducible at the application boundary: `GameAI.plan` already rejects changed human names. A new mocked-provider regression verifies rejected human renaming and accepted companion renaming. Final `npm run check` passed type checking, **204 tests**, and the production build. `git diff --check` passed; the final staged-source/build scan excludes credentials and generated output. The final audit also corrected pre-quest dictation accounting: recordings use independent scopes rather than one lifetime pool, while global day/month ceilings remain enforced. A regression verifies two distinct recordings fit their independent caps and a third is blocked by the shared global ceiling. This is the last quality round; scores are not inflated or resampled beyond the ten-round allowance.

The initial browser attempt used T3 preview, where two snapshots and an evaluation timed out. Its fallback to ChatGPT's built-in browser reported “The browser access host is unavailable.” The user subsequently explicitly approved further browser recovery. Local Playwright with an isolated **Chrome Headless Shell** then succeeded. These are separate browser sessions; no user-owned profile or sign-in was claimed.

### Approved browser follow-up

URL: `http://127.0.0.1:5347/`. The agent-owned local browser used 1440×900 and 390×844 viewports, both Paint and Pixel. The current evidence files are outside Git at `C:/Users/mexic/.t3/scratch/painted-realms-qa/`.

| Check | Evidence / result |
| --- | --- |
| Responsive setup and Continue card | All four viewport/style workflows passed; screenshots cover home, Continue, hero, story and table screens. |
| Horizontal overflow and console errors | `browser-results.json` records no horizontal overflow and zero console errors in all four cases. |
| Help, ending reversal, ordinary action, style identity, resume | Passed in all four workflows in `browser-results.json`. |
| Dictation lifecycle | Desktop Paint exercised pending cancellation, late stream cleanup, fake-device recording cancellation and mocked transcript review. These lifecycle cases were not repeated in every viewport/style. |
| Real synthetic microphone → server → GPT Transcribe → review | Passed. `live-dictation-review.png` and `live-browser-results.json` show editable transcription retaining “no spiders.” The looping fake microphone repeated the prompt and ended with a partial sentence; the user can edit the review. |
| Real AI quest through visible controls | `live-browser-results.json` records accepted OpenAI plan/guidance/ending, 12 legal UI commands to victory, visible farewell, preserved failed-steering input and no unexpected console errors. Intentional 503 fault injection is excluded from unexpected errors. The victory resolution brings the missing keeper and friends home. |
| Talking avatar, Stop and reduced motion | `voice-results.json` records talking on the board, modal continuity, Stop resetting the avatar, caption agreement, paired Paint/Pixel animation styles and reduced-motion suppression. Speech events were deterministic stubs. |
| Biome and party art | `art-results.json` records 16 coast/ruins × Paint/Pixel × 2D/2.5D × desktop/phone scenes, matching landmarks and actual party class/color recipes, without overflow or runtime errors. A blank mobile Pip button was caught visually and fixed; its icon dimensions and visibility were then checked in all four workflows. |
| Production multiplayer and replay | `party-production-results.json` records a desktop Paint host and phone-sized Pixel guest: join/readiness gates, both seats starting, a turn passing between humans, save/reconnect and replay step navigation. No overflow or console errors. |
| Final transcript navigation guard | `round10-results.json` records four desktop/phone Paint/Pixel regressions: recording/review lock, brand/Camp/Adventures and browser Back preservation, and navigation restored after discard. No overflow or console errors. |

These checks establish browser capture and recorder lifecycle with a synthetic microphone. They do not establish human microphone quality, acoustic fidelity, or audible avatar synchronization. Physical devices, Safari and assistive-technology sessions remain untested. The successful local fallback resolved the earlier browser blocker; it is not hosted browser or hosted AI evidence.

### Spending and temporary configuration

The existing local ledger retained **$0.498494** before this run. Its final local total is **$0.599941**, an increase of **$0.101447 in conservative app reservations**. Receipts were retained, including failures; no historical receipt was deleted or refunded. Actual provider billing is unknown. Judge/orchestration costs are outside this app ledger and cannot be certified as a dollar total from these tools.

The installed secret remains server-side. Paid text and dictation were temporarily enabled for the authorized local checks, within the app's $0.10/campaign, $0.25/day and $1/month default ceilings. The original local flags are now restored, the test server stopped, all owned browser contexts closed, and the temporary credential backup removed. Paid voice generation stayed off. No provider account billing limit was changed, and checked-in defaults remain fixture-only.

### Independent judging checkpoint

Rubric: UI 60%, gameplay 25%, AI behavior 15%. The initial reviews identified missing browser evidence instead of assuming those checks passed.

| Initial judge | UI | Gameplay | AI behavior | Weighted score |
| --- | ---: | ---: | ---: | ---: |
| GPT-6.1 Sol, extra-high | 80 | 90 | 84 | 83.1 |
| GPT-6.1 Terra, extra-high | 78 | 88 | 86 | 81.7 |

The initial two-judge mean was **82.4**, before the supported fixes and approved browser follow-up. GPT-6.1 Astra was absent from the catalog; the user approved **`gpt-6-astra` at high reasoning** as the third judge, with Sol and Terra at extra-high.

| Final panel on `36631e2` | UI | Gameplay | AI behavior | Weighted score |
|---|---:|---:|---:|---:|
| GPT-6.1 Sol, extra-high | 93 | 92 | 89 | 92.15 |
| GPT-6.1 Terra, extra-high | 90 | 91 | 86 | 89.65 |
| GPT-6 Astra, high | 91 | 92 | 88 | 90.80 |

The three-judge mean is **90.87/100** using unrounded category weights. Terra reported its score rounded to 89.7; averaging that rounded number yields 90.88, as stated in the interim update. **The aspirational 95% target was not achieved.** The final correction round addressed supported findings without inventing a higher score. No new judging round was run beyond the ten-round allowance.

Sol identified typographic negation; Terra identified creative direction being mistaken for an early-ending control; Astra identified “No early ending” and global navigation bypassing transcript protection. These are covered by final-round fixes and regression evidence. Terra's human-name report did not account for the existing `GameAI.plan` human-name check; the new adapter-boundary regression confirms rejection before installation or narration context. This disposition leaves the judges' original scores intact.

The earlier standalone phase report was copied unchanged to `C:/Users/mexic/.t3/scratch/painted-realms-qa/validation.md` as historical working evidence. This existing document is the canonical repository validation record.

## Guided adventure publication reconciliation (November 6, 2026)

The existing Site source had advanced to `ce6cb14` with remembered team AI access and shared budget configuration. The guided adventure release merges that history without changing the existing public audience, project identity, password verifier, provider key or runtime limits. Dictation now requires the same remembered/enabled access as campaign generation and uses the shared `aiCaps` configuration. Native Workers tests cover absent, forged and disabled cookies without provider calls, plus successful unlock, transcription and cache reuse.

`npm run check` passed type checking, all 207 tests and the production build after reconciliation. Previously recorded desktop/narrow Paint/Pixel evidence remains applicable to the guided flow; publication reconciliation did not repeat human microphone or audible-quality checks. Deployment outcome is reported separately after Sites returns its result.

## Story-first adventure creator

Branch: `feature/story-first-creator`. New-adventure setup now follows idea, narrator, story, character and final game settings. The existing Site's published version 9 is unchanged by this local feature work.

`npm run check` passed type checking, **220 tests** and the production build. New coverage includes strict narrator/story/hero recipes, category-fit feedback, bounded histories and option counts, editable incomplete drafts, whitespace normalization, reviewed story installation without regeneration, exact replay, team-access/player opt-out/origin gates, provider failure, commentary/final-answer separation, fresh speech requests and short-audition storage boundaries. Dice and legal actions remain in the existing engine.

Local production UI checks at **1440×1000** and **390×844** passed in Paint/light and Pixel/dark. All four workflows reached play and resumed without recreating setup. The generated-choice path selected offered narrators/heroes. The custom path changed narrator traits and conversation, story synopsis/timeline/world/location, hero name/class/background/palette, and final settings. Returning to edit the story preserved the customized hero. No document overflow or unexpected console/page errors occurred. AI-off setup made zero creation API requests.

Recovery checks verified cancelled requests and failed generation retain the draft, release header navigation, and offer an explicit switch to built-in drafts. Recording controls remain operable while recording, and cancellation releases the navigation lock. Synthetic microphone cancellation was exercised; human dictation quality was not re-evaluated.

Live browser checks used the existing server key behind a temporary local team unlock. The final complete run made eleven successful live creation requests, with no fallback or retry, and reached gameplay through both generated and customized paths. The custom run refined the narrator, rejected a misplaced food/personality value, accepted a custom vocal-texture value, refined a story, edited it directly and generated a custom knight. The selected narrator names/avatar models appeared in play. Separate live checks generated and played three distinct auditions, including two successive presses for one narrator and a sample for another; WAV outputs and sample text differ. Captured audio and playback-head advancement establish delivery/playback, not human-rated voice fidelity.

Earlier live checks exposed overly narrow trait classification, prose-boundary failures, commentary preceding final JSON, and provider unavailability. Fixes clarify category meaning, constrain lengths/counts in generation schemas, normalize prose whitespace, validate only a single final answer, and retain the player's draft/request on failure. Short audition clips remain in the browser; durable charge/delivery receipts preserve deduplication without filling the reusable story-audio cache. Four completed local test audition caches were compacted to delivery receipts with every reservation retained; no uncertain receipt was deleted or refunded.

App reservation accounting: baseline **$0.599941**, final **$1.305679**, incremental **$0.705738** for this feature's live work, including failed attempts and diagnostic calls. These are conservative app reservations, not verified provider billing or host-agent/judging costs. There are no pending receipts. The original local configuration was restored to fixture/paid-disabled mode, and the temporary password verifier was removed. Hosted keys, audience and spending settings were not changed.

Browser routing: T3 preview opened the page, but snapshot and evaluate each timed out after 15 seconds. The previously authorized fallback, isolated Playwright Chrome Headless Shell, completed the checks; the T3 tab was closed. Production screenshots, JSON evidence, three audition WAVs and logs are outside Git at `C:/Users/mexic/.t3/scratch/painted-realms-qa/story-first/`. Safari, physical devices, assistive-technology execution and human-rated audio remain unverified.
