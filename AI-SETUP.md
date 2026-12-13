# AI setup

AI is password-free by default. The owner requested open access for collaboration. Server credentials, paid text/audio opt-ins, durable reservations, request limits and game rules still apply. Open access does not expose keys or grant control of other players' rooms.

See [Team development](TEAM-DEVELOPMENT.md) for setup, [AI usage limits](AI-USAGE-LIMITS.md) for current caps, and [AI validation](AI-VALIDATION.md) for historical evidence and limitations. Historical records describe settings at the time of those tests, not the current access policy.

## Server configuration

Keep OPENAI_API_KEY in an ignored root .dev.vars locally or a secret binding on the host, never frontend code or Git. The server requires all of:

- A persistent D1 DB binding with the ledger schema.
- AI_MODE=openai.
- AI_ENABLE_PAID=I_ACCEPT_SMALL_API_CHARGES.
- A server-side OPENAI_API_KEY.
- Remaining campaign, day and month allowance.

Paid voice additionally requires AI_ENABLE_AUDIO=I_ACCEPT_PAID_AUDIO. Keys alone enable no paid work. AI_MODE=fixture disables new paid work while retaining adventures and receipts. Tests use mocks/fixtures; npm run check needs no provider key.

AI_ACCESS_MODE=open (also the default when unset) allows visitors to use configured AI without unlocking a device. An old AI_ACCESS_PASSWORD_HASH is ignored in this mode, so existing deployments become password-free when this code is published. Enable AI / Disable AI saves a browser preference in an HttpOnly, SameSite cookie. Disabling prevents new paid work from that browser, not other visitors. Clearing browser data restores default open access. Already-running work may finish.

An optional gate remains: set AI_ACCESS_MODE=password and supply a valid AI_ACCESS_PASSWORD_HASH from node scripts/team-password.mjs. It uses hashed opaque sessions and a PBKDF2 verifier. Missing/invalid verifier or an unknown access mode fails closed. Password mode is not required for normal team development.

## Painting heroes and Game Masters

Off unless all of these are set (locally in .dev.vars, on the host as secrets):

- AI_ENABLE_IMAGES=I_ACCEPT_PAID_IMAGES.
- FAL_KEY: the fal API key (fal.ai → Dashboard → Keys). Server-side only; never in frontend code or Git.
- FAL_LORA_URL: the trained LoRA's weights URL (the "Diffusers Lora File" link from fal's training result).
- A D1 binding with the painted_images table (drizzle/0004_painted_images.sql; npm run local:setup applies it).

Players also need AI and **Character painting** switched on for their device. Each explicit **Paint portrait with AI** request uses the same allowance as a hero painting. Local rolls and text suggestions do not request images. Each player gets AI_IMAGES_PER_PLAYER_DAY pictures shared across their heroes and Game Masters per day (default 4, one picture per try; at most 12), counted per connection; every try also reserves $0.04 in the shared ledger, so the campaign/day/month caps still bound total spend. Set a monthly limit in fal's billing settings as well. Tests use a fake fal and need no key.

## World art

When a player approves a world, the game gives it a scene (chapter openings, Ask, the world preview, set-out and the ending) and a figure for each named creature. `POST /api/ai/world-art` always **selects** first, at no cost: earlier paintings in the asset library (`world_assets`) are matched to the player's brief and the approved plan by their tags, with the Game Master's personality as a tie-breaker, and anything without a good match uses the curated art. It **paints** only when all of these hold: the player switched on **World art** in Game settings → AI Features (off by default), AI is on for the device, and painting is configured (`AI_ENABLE_IMAGES`, `FAL_KEY`, `FAL_LORA_URL`, the same settings as hero painting). It then paints what nothing fits: the scene and at most three creatures per world. Each new painting is filed in the library so later worlds reuse it free.

The player's request comes first in every generated picture (world scenes, world creatures and hero paintings): it decides the subject, body shape, features and any colours they name. The game keeps only colour treatment and light consistent: the prompt states that rule after the request, the team LoRA runs at reduced strength (scenes 0.7, creatures 0.55, heroes 0.8) so it carries palette and light rather than body shapes, and the browser applies the rule to the finished picture (a few flat colours, muted saturation, even light; `app/ui/art-grade.ts`). Only words about rendering technique or lighting effects are removed from the player's text. A body shape the player asks for is enforced: the prompt states it plainly ("one single rounded blob shape with no legs… not humanoid"), and when the world is approved the browser measures each creature's silhouette (`app/ui/shape-check.ts`); a creature that does not fit, for example a blob painted as an upright figure, is never kept, uses its curated art and leaves the library. A creature that cannot be cut cleanly from a plain background is handled the same way.

```dotenv
# World art uses the hero painting settings above, plus its own daily allowance per player (default 8, at most 30):
AI_WORLD_IMAGES_PER_PLAYER_DAY=8
```

Each painting reserves $0.04 in the shared ledger (about $0.035 billed), so a fully painted world is at most four paintings, about $0.14–0.16. Run `npm run local:setup` after pulling to add the `world_assets` table; without it worlds still get curated art.

## Local database and server

Run npm ci, then npm run local:setup, then npm run dev -- --port 5347 --hostname 127.0.0.1.

local:setup builds and applies missing local schema statements from drizzle/*.sql, including manually initialized older databases. It preserves rooms and AI reservations. Its planner stops on unsupported SQL or missing expected columns. Run it with servers stopped on Windows. npm run local:setup -- --skip-build skips building only when the existing build and bindings are current.

npm start -- --port 5347 runs the built application and explicitly loads the ignored root .dev.vars. Dev and built servers share .wrangler/state within that checkout. Separate clones have independent databases. Local setup never changes the hosted database or publishes code.

## Output tokens and spending in .dev.vars

Edit `AI_CREATE_MAX_OUTPUT_TOKENS` to change the output budget for world and character drafts. The other output budgets have their own settings. The values below are the defaults for omitted settings and for a fresh local setup.

```dotenv
AI_CREATE_MAX_OUTPUT_TOKENS=6400
AI_PLAN_MAX_OUTPUT_TOKENS=6400
AI_STRUCTURE_MAX_OUTPUT_TOKENS=4500
AI_NARRATE_MAX_OUTPUT_TOKENS=2000
AI_GUIDE_MAX_OUTPUT_TOKENS=2000
AI_CHOOSE_MAX_OUTPUT_TOKENS=2000
AI_SPEECH_MAX_OUTPUT_TOKENS=7200
AI_CAMPAIGN_MICRO_USD=400000
AI_DAY_MICRO_USD=1000000
AI_MONTH_MICRO_USD=4000000
```

Restart the local server after editing the file. The server caps text settings at 16,384 output tokens and generated speech at 7,200. Use whole numbers. Zero or an invalid token setting disables generation for that role. Voice calls use funded time windows and share the spending caps with text, generated speech, images, and sound effects.

The spending settings are in microdollars, with 1,000,000 equal to one US dollar. Text and generated speech reservations use the configured output budget. A changed output budget uses a separate cache key, so a manual retry may reserve more allowance.

## Structure generation

The game keeps an approved story when the adventure starts. It skips a second campaign rewrite. A plan for optional rooms can be requested separately when needed. Required structures keep their reviewed recipes. The current Game Master profiles fill optional gaps with seeded recipes. AI requests share the campaign, day and month allowances. Fixture mode, unavailable allowance and invalid output have built-in fallbacks. Entering rooms and replaying the adventure use the saved plan.

## Spending boundaries

The hosted configured ceiling remains **$25/month**, with $8/day and $2/campaign. Fresh local defaults are $4/month, $1/day and $0.40/campaign; fixture mode remains the initial setup. All are conservative reservation caps, not billing statements. Invalid/zero caps disable paid work. [AI-USAGE-LIMITS.md](AI-USAGE-LIMITS.md) lists the full inventory.

The shared ledger keeps recently generated narration clips for reuse. When
space runs low, the oldest audio is removed first. The receipt and its full
reservation stay in place, so requesting an evicted clip cannot charge the
team again. The written caption and device voice remain available.

Each database has a separate ledger. Local testing does not consume or obey the hosted ledger's $25 cap; agree on a combined budget. A shared billing project does not make separate app ledgers global. Provider billing controls are separate and are not changed by local setup.

D1 reserves allowance atomically before outbound calls. Failures retain reservations; uncertain calls are not automatically retried. Cached results and duplicate requests avoid regeneration. Session duration, idle, token, payload, concurrency and storage limits remain enforced. Do not clear receipts to obtain more allowance.

Text uses the bounded Responses adapter and validated structured outputs. Narration uses committed events; dice, actions, combat and maps stay engine-owned. Character recipes preserve identity across the supported 2D/2.5D views. Voice uses a server relay without exposing the provider credential; see [live voice](server/live-voice.md). Removed dictation is not part of current setup.

## fal sound effects

MMAudio has a separate server key and explicit opt-in; see [FAL-SETUP.md](FAL-SETUP.md). Its requests use the existing D1 spending ledger and caps. Adding a key does not enable paid generation, and no OpenAI settings or spending ceilings are changed.

## Hosted publishing

Keep the existing Site identity and DB binding in .openai/hosting.json. Pushes and merges do not deploy. The release coordinator publishes after the user asks, preserving the audience. Local .dev.vars is never packaged; deployed credentials stay in the host's secret store. Open access shares the configured allowance among all visitors who can reach the Site.
