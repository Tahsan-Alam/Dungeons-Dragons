# AI usage limits

## Spending

The game reserves money before each paid request. These figures are conservative estimates. The provider invoices, account budgets and token rates are separate. Changing a limit keeps existing receipts.

| Scope | Maximum | What counts |
| --- | ---: | --- |
| OpenAI per guest per UTC day | $5 | Story, guidance, portraits, world art, live voice and readings |
| FAL per guest per UTC day | $2 | Generated effects and any images explicitly routed to fal |
| Site per UTC day | $8 | Everyone and both providers combined |
| Site per UTC month | $25 | Everyone and both providers combined |

The server applies both player and site limits to each new reservation. A player can run out of site allowance before using their full daily amount. Starting another quest, changing rooms or switching tabs does not reset the player allowance. Daily limits reset at midnight UTC. Monthly limits reset on the first of the month at midnight UTC.

The game uses a random, HTTP-only browser cookie for guests. The ledger stores a hash scoped to the provider. Players on the same Wi-Fi can have separate allowances. Without cookies, requests share a fallback based on the connection. Switching browsers, using another device or clearing cookies can create a fresh guest identity. A reliable cross-device personal cap would require identity verification. Keep the site limits in place.

In multiplayer the guest who triggers a request uses their allowance. The host prepares party sounds. Loading saved art, clips or other cached results does not create another reservation. Older receipts still count for the site, even when they have no guest identifier. Pending, failed and uncertain paid attempts retain their reservations.

`PLAYER_DAY` in `server/player-budget.ts` sets the two guest amounts in microdollars. `AI_DAY_MICRO_USD` and `AI_MONTH_MICRO_USD` configure site limits, with local defaults of $1/day and $4/month. Player requests replace the old per-adventure allowance. The legacy `AI_CAMPAIGN_MICRO_USD` amount still applies to standalone ledger calls without a player. Zero or invalid settings still block spending.

## Requests and generated speech

| Limit | Previous | New |
| --- | ---: | ---: |
| Simultaneous reserved AI requests, site-wide | 2 | 8 |
| Creation requests/live-voice starts per IP per minute, combined | 30 | 120 |
| Saved narration captions per adventure | 100 | 400 |
| Ledger receipts, subject to the existing byte ceiling | 2,000 | 8,000 |
| Planning/creation maximum output tokens | 1,600 | 6,400 |
| Narration/guidance/choice maximum output tokens | 500 | 2,000 |
| Text generation deadline | 15 seconds | 60 seconds |
| Generated speech maximum output tokens | 1,800 | 7,200 |
| Generated speech deadline | 15 seconds | 60 seconds |
| Generated narration clip | 30 seconds | 120 seconds |
| Narrator audition clip | 12 seconds | 48 seconds |
| Generated-speech stream event count / aggregate wire bytes | 2,000 / 1 MB | 8,000 / 4 MB |

Speech reservations are recalculated from the new output budget: $0.295373 per attempt, previously $0.079373. These are conservative allowances, not invoice amounts. Short clips remain reusable. Auditions and clips exceeding the 321,000-byte reusable cache are delivered once and retained in the browser; their durable delivery receipt prevents another charge for the same request. Replaying such a request cannot recover expired transient audio.

## Live voice

| Limit | Previous | New |
| --- | ---: | ---: |
| Short spoken comment | 18 seconds | 72 seconds |
| Maximum conversation | 90 seconds | 360 seconds (6 minutes) |
| Smaller funded conversation windows | 60 / 30 seconds | 240 / 120 seconds |
| Idle conversation cutoff | 30 seconds | 120 seconds |
| Delegated proposals per connection | 8 | 32 |
| Non-audio controls per connection | 60 | 240 |
| Provider stream events / aggregate wire bytes | 12,000 / 18 MB | 48,000 / 72 MB |

Reserved live allowances increase fourfold: comments $0.06 to $0.24; full calls $0.20 to $0.80; smaller windows $0.125/$0.075 to $0.50/$0.30. The server still selects the largest window the remaining allowance can fund. PCM stream totals follow the funded duration, and final usage accepts the entire funded lifetime, including connection/closure time.

## Retained safeguards

Room authentication, optional password-mode unlock throttling, game-action limits, validated text lengths, request/individual event sizes, legal game rules, model/voice allowlists, transcript matching, cache/ledger byte limits, connection-start and forced-close timeouts, and playback buffer sizes remain unchanged. They protect protocol validity, responsiveness and storage rather than allocate paid usage. Provider billing, account budgets, purchased credits and model limits are not modified. Automatic retries/reconnects remain disabled.

The ledger remains bounded to 600,000 serialized bytes; that storage safeguard can stop new reservations before the receipt-count or spending ceiling. Pending uncertain receipts continue occupying a concurrency slot until reconciled. No existing receipt is deleted or refunded automatically.

## Painted Game Masters and heroes

Each new image counts toward the selected provider's daily allowance. There is no separate picture count by default. An owner can optionally set `AI_IMAGES_PER_PLAYER_DAY` for characters (up to 12) or `AI_WORLD_IMAGES_PER_PLAYER_DAY` for world art (up to 30). Zero disables that type. World art is opt-in and can paint one scene and up to three creatures per world.

| Limit | Value |
| --- | ---: |
| Pictures per try | 1 at 768 × 1024 for a hero or 896 × 896 for a Game Master |
| Ledger reservation per try | $0.04 for either provider |
| Player description | 3 to 200 characters for Game Masters, 3 to 240 for heroes |
| Stored picture size | 1.2 MB |

Each try counts against the player and site allowances like text and speech. Failed or flagged tries keep their reservation and are never retried automatically.
