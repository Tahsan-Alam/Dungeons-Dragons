# AI setup

AI is password-free by default. The owner requested open access for collaboration. Server credentials, paid text/audio opt-ins, durable reservations, request limits and game rules still apply. Open access does not expose keys or grant control of other players' rooms.

See [Team development](TEAM-DEVELOPMENT.md) for setup, [AI usage limits](AI-USAGE-LIMITS.md) for current caps, and [AI validation](AI-VALIDATION.md) for historical evidence and limitations. Historical records describe settings at the time of those tests, not the current access policy.

## Server configuration

Keep OPENAI_API_KEY in an ignored root .dev.vars locally or a secret binding on the host, never frontend code or Git. The server requires all of:

- A persistent D1 DB binding with the ledger schema.
- AI_MODE=openai.
- AI_ENABLE_PAID=I_ACCEPT_SMALL_API_CHARGES.
- A server-side OPENAI_API_KEY.
- Remaining player and site allowances.

Paid voice additionally requires AI_ENABLE_AUDIO=I_ACCEPT_PAID_AUDIO. Keys alone enable no paid work. AI_MODE=fixture disables paid OpenAI requests while retaining adventures and receipts. The fal switches are independent. Tests use mocks/fixtures; npm run check needs no provider key.

AI_ACCESS_MODE=open (also the default when unset) allows visitors to use configured AI without unlocking a device. An old AI_ACCESS_PASSWORD_HASH is ignored in this mode, so existing deployments become password-free when this code is published. Enable AI / Disable AI saves a browser preference in an HttpOnly, SameSite cookie. Disabling prevents new paid work from that browser, not other visitors. Clearing browser data restores default open access. Already-running work may finish.

An optional gate remains: set AI_ACCESS_MODE=password and supply a valid AI_ACCESS_PASSWORD_HASH from node scripts/team-password.mjs. It uses hashed opaque sessions and a PBKDF2 verifier. Missing/invalid verifier or an unknown access mode fails closed. Password mode is not required for normal team development.

## Painting heroes and Game Masters

With the paid OpenAI setup above, add these server settings to enable images. Keep the existing `OPENAI_API_KEY` server-side. Apply the D1 migrations with `npm run local:setup` for local testing.

```ini
AI_IMAGE_PROVIDER=openai
AI_ENABLE_IMAGES=I_ACCEPT_PAID_IMAGES
```

OpenAI uses `gpt-image-2.6-flare` with a small style sample from the game's artwork. To use the team's trained fal style instead, select `AI_IMAGE_PROVIDER=fal` and supply both `FAL_KEY` and `FAL_LORA_URL` as private server settings. Both providers require the image switch. When the provider is omitted, paid OpenAI takes priority over a legacy fal configuration. Failed requests never trigger a second provider.

With live adventures and **Character painting** available, the Game Master’s **Generate** includes one new painting. **Generate hero** uses built-in art by default. Switch off **Reuse character art** to include a new painting. In the full editor, use **Generate portrait** to request a new image after describing the hero. Players can disable character painting in Game settings → AI Features. Presets, browsing, typing and loading a saved portrait never request a new painting. **Paint portrait** changes an existing Game Master's look. When painting fails, players can retry or keep the character with built-in art.

D1 stores pictures in `painted_images`. Each attempt reserves $0.04 in the shared ledger. Hero and Game Master portraits draw from the same provider budget. Set `AI_IMAGES_PER_PLAYER_DAY` only for an additional count limit (up to 12). Tests use fixtures and need no keys.

## World art

Approving a world first checks the `world_assets` library for matching scenery, scenes and creatures. The game can always use curated art. Painting missing pieces requires the same server settings as character painting, AI access and the player's **World art** switch in Game settings → AI Features (off by default).

The approved brief controls the subject, shape and colors. OpenAI uses an art sample for style. The fal option uses the team's LoRA. The browser grades the colors and checks each creature's cutout and requested silhouette. If it cannot use a figure, the game substitutes curated art and reports the unusable painting to the library.

Each approval can request up to four paintings, reserving $0.04 each or up to $0.16 total. A themed world prioritizes one square sheet of four objects (tree, wall, rock and chest), then the landscape and creatures. A world without a sheet can paint one landscape and three creatures. The browser splits each sheet once, removes white margins and uses illustrated pieces if the layout fails validation. Only the painting ID goes into a save. Reuse is free. `AI_WORLD_IMAGES_PER_PLAYER_DAY` optionally sets an extra daily count limit per browser (up to 30). Run `npm run local:setup` after pulling to update the library. Apply the additive `0007_world_art_reuse.sql` migration to each hosted database before publishing this code.

The library checks each painting separately. A chest change can replace the four-object sheet while keeping the scene and creatures. Matching honors explicit differences in colors, counts and exclusions. New adventures vary the choice among equally suitable alternatives and favor less-used versions. Saves keep the selected IDs. World creation can receive a small list of generic material labels and a matching built-in or current-world recipe. It never includes other players’ prompts or names. The list is optional and drops out when the request is near its size limit.

Simultaneous requests for the same painting share a short D1 lease. Only the owner uses an image allowance. Followers wait up to two minutes and fall back to illustrated pieces if the painting fails. Abandoned leases expire after three minutes. A failed download does not remove artwork from the shared library.

The browser keeps up to 24 recent entries or an estimated 24 MiB of prepared art, with an exception for images still on screen. After painting, the server can prune up to 32 unused library entries older than 90 days beyond the 2,000 most recent entries. Images in `painted_images` remain addressable because local saves and replays can refer to them without appearing in the server database.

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

The spending settings are in microdollars, with 1,000,000 equal to one US dollar. Each text or generated speech request reserves enough for its maximum output. The game counts no separate daily token quota. When a validated OpenAI response includes reliable token counts, the game releases unused allowance. A changed output budget uses a separate cache key, so a manual retry may reserve more allowance.

## Structure generation

The game keeps an approved story when the adventure starts. It skips a second campaign rewrite. A plan for optional rooms can be requested separately when needed. Required structures keep their reviewed recipes. The current Game Master profiles fill optional gaps with seeded recipes. AI requests count toward the player and site allowances. Fixture mode, unavailable allowance and invalid output have built-in fallbacks. Entering rooms and replaying the adventure use the saved plan.

## Spending boundaries

Each browser has up to **$5/day for OpenAI** and **$2/day for FAL** across quests. The shared site limits remain $8/day and $25/month. Local defaults are $1/day and $4/month, with fixtures enabled. Player requests no longer have a separate campaign cap. The game tracks pending reservations and conservative estimates for completed requests. See [AI usage limits](AI-USAGE-LIMITS.md) for guest identity, resets and provider accounting.

The shared ledger keeps recently generated narration clips for reuse. When
space runs low, the oldest audio is removed first. The receipt and its
recorded cost stay in place, so requesting an evicted clip cannot charge the
team again. The written caption and device voice remain available.

Each database has a separate ledger. Local testing does not consume or obey the hosted ledger's $25 cap; agree on a combined budget. A shared billing project does not make separate app ledgers global. Provider billing controls are separate and are not changed by local setup.

D1 reserves allowance atomically before outbound calls. Failures retain reservations; uncertain calls are not automatically retried. Cached results and duplicate requests avoid regeneration. Session duration, idle, token, payload, concurrency and storage limits remain enforced. Do not clear receipts to obtain more allowance.

Text uses the bounded Responses adapter and validated structured outputs. Narration uses committed events; dice, actions, combat and maps stay engine-owned. Character recipes preserve identity across the supported 2D/2.5D views. Voice uses a server relay without exposing the provider credential; see [live voice](server/live-voice.md). Removed dictation is not part of current setup.

## fal sound effects

MMAudio has a separate server key and explicit opt-in; see [FAL-SETUP.md](FAL-SETUP.md). Its requests use the existing D1 spending ledger and caps. Adding a key does not enable paid generation, and no OpenAI settings or spending ceilings are changed.

## Hosted publishing

Keep the existing Site identity and DB binding in .openai/hosting.json. Pushes and merges do not deploy. The release coordinator publishes after the user asks, preserving the audience. Local .dev.vars is never packaged; deployed credentials stay in the host's secret store. Open access shares the configured allowance among all visitors who can reach the Site.
