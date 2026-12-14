# AI models for Painted Realms

The December 12 [validation notes](AI-VALIDATION.md) cover live local tests of Luna, Terra, Realtime mini and conversational voice. The model and price comparison below is the November 5, 2026 snapshot. Check provider prices before changing caps.

| Role | API model and endpoint | Listed Standard price |
| --- | --- | --- |
| Campaign/character recipes (default), narration, intent | [gpt-6-luna](https://developers.openai.com/api/docs/models/gpt-6-luna), POST /v1/responses | $0.10/M input, $0.50/M output; 30-minute cache writes $0.125/M |
| Optional campaign planner | [gpt-6.1-terra](https://developers.openai.com/api/docs/models/gpt-6.1-terra), same endpoint | $1/M input, $5/M output; 30-minute cache writes $1.25/M |
| Spoken narration default | Device speech | No OpenAI API charge |
| Optional paid speech | [gpt-realtime-2.1-mini](https://developers.openai.com/api/docs/models/gpt-realtime-2.1-mini), /v1/realtime WebSocket | Text: $0.60/M input, $0.06/M cached input, $2.40/M output. Audio: $10/M input, $0.30/M cached input, $20/M output. Image: $0.80/M input, $0.08/M cached input (audio/image input unused). |

The [current catalog](https://developers.openai.com/api/docs/models) and [pricing](https://developers.openai.com/api/docs/pricing) confirm Luna and Terra. Both support [Structured Outputs](https://developers.openai.com/api/docs/guides/structured-outputs). The text adapters use strict schemas, Standard service, no reasoning and no paid tools. Speech uses minimal reasoning within its output-token cap. This coding session's Astra/Fast settings do not select the game's model or tier.

The [deprecation register](https://developers.openai.com/api/docs/deprecations) marks tts-1, tts-1-hd and gpt-4o-mini-tts for January 6, 2027 retirement, with Realtime mini as successor. The temporary Speech API adapter has been replaced. No retirement is listed for the selected Realtime mini model as of this verification. Paid audio remains off by default. GPT-5.4 nano is also deprecated, scheduled for April 1, 2027 removal. No retirement was listed for selected Luna/Terra models when checked; recheck before live use.

The [Speech guide](https://developers.openai.com/api/docs/guides/text-to-speech) explicitly says the replacement is **not** supported on /v1/audio/speech. No durable exact-transcript Speech endpoint was established by current official documentation. This implementation uses the [Realtime WebSocket protocol](https://developers.openai.com/api/docs/guides/voice-websockets?api=realtime): wss://api.openai.com/v1/realtime?model=gpt-realtime-2.1-mini (Workers uses HTTPS Upgrade). [Client events](https://developers.openai.com/api/reference/resources/realtime/client-events) establish session.update, disabled VAD/transcription, minimal reasoning, empty tools, output audio/pcmu, marin, response.create with conversation:none and max_output_tokens. [Server events](https://developers.openai.com/api/reference/resources/realtime/server-events) establish audio deltas, transcripts and completed response usage. The [cost guide](https://developers.openai.com/api/docs/guides/voice-latency-cost?api=realtime) describes per-response input/output accounting. This is conversational Realtime, not duration-billed GPT-Live. It is not an exact-verbatim speech guarantee; both reported transcripts are checked before any playback. Live access and one short accepted/playable clip were established; this is not a general voice-quality, fidelity or provider-billing guarantee.

One project credential can route all roles subject to permissions. Separate dev/prod projects and keys isolate spending; a key per model is unnecessary. See [authentication](https://developers.openai.com/api/reference/overview#authentication), [permissions](https://developers.openai.com/api/docs/guides/rbac), and [spend limits](https://developers.openai.com/api/docs/guides/spend-limits). Alerts alone are not hard limits. Even enforced provider limits can overshoot slightly; this app reserves allowance before requests.

The engine owns maps, dice, damage, chapter goals, turns and legal actions. The party needs one shard for each of its one, three or five chapters. Text models produce bounded data for the player and game to review. Character recipes select supported classes and colors. No generated code or SVG is executed. Optional art can supply raster portraits, creatures and scenes. Companions and foes stay scripted. A hint can lead to a preview, but only a player action can commit the suggested move.

See [AI-SETUP.md](AI-SETUP.md) for local setup, secure provisioning, explicit opt-in, cost estimates, persistence and limits, and [AI-VALIDATION.md](AI-VALIDATION.md) for tests.

## Narrator voice

**Free (default): device speech.** The narrator reads with the most natural English voice the device offers (neural and online voices such as Edge's “Natural” voices are preferred over older system voices). Each Game Master personality has its own pace and pitch, leaning to a lower voice for Steady and Severe and a higher one for Compassionate and Mischievous. Lines are read in sentence-sized pieces with dice notation and abbreviations turned into words. **Settings › Sound › Narrator voice** lets the player choose any English voice on the device. None of this costs anything.

**Paid read-aloud.** When enabled on the server, **Read with AI** requests a checked clip for a written caption. The default voice is marin. With `AI_SPEECH_VOICES=personality`, Steady uses cedar, Compassionate uses marin, Severe uses ash and Mischievous uses verse. The server reuses cached lines per voice. Clips use 8 kHz G.711 to fit the cache, which limits fidelity. Keep device voice and captions available.

**Live creation.** [Conversational voice](server/live-voice.md) uses `gpt-live-1` for an optional, bounded microphone session in world creation. A requested edit returns to the same review flow as typing. Keep the call muted or ended when you do not want to send audio. Check names and constraints before approval.

**Listening test (not yet run).** Before switching personality voices on for players, a host should:
1. Confirm on the current [voice list](https://developers.openai.com/api/docs/guides/realtime-conversations) that cedar, ash and verse are offered for gpt-realtime-2.1-mini. An unsupported voice fails the session setup and the game falls back to device speech.
2. Set `AI_ENABLE_AUDIO=I_ACCEPT_PAID_AUDIO` and `AI_SPEECH_VOICES=personality` on a development deployment with low caps.
3. Play the opening of one chapter with each of the four personalities and press **Listen** once per line, about eight lines in all. At $20 per million audio output tokens, a ten-second line costs roughly half a cent; the whole test should stay well under ten cents, and repeat listens come from the cache.
4. Compare with device speech, and keep whichever the table prefers.

## Painted heroes (images)

With live adventures and character painting enabled, generating a hero or Game Master also requests one portrait. OpenAI [GPT Image 2.6 Flare](https://developers.openai.com/api/docs/models/gpt-image-2.6-flare) receives a small style sample and the player’s brief. The team’s fal LoRA remains available as an alternative. The server uses one painter per request. The game checks descriptions, reserves allowance and saves the result by ID in D1. See [AI setup](AI-SETUP.md) for the switches and limits.

World proposals can carry a landscape description and a short description for each creature. These appear in the review before painting and let players correct names, colours, body shapes and other details. The painter uses the approved descriptions, checks for matching earlier work and falls back to the game’s own pictures when custom art is unavailable. No additional model call is needed to extract these details.

The LoRA is trained on FLUX.1 [dev], whose model licence is non-commercial; read [BFL's terms](https://bfl.ai/legal/non-commercial-license-terms) before any commercial release. A hero’s class supplies visual defaults when the player leaves their look open. Each picture belongs to one hero and has no effect on the rules.
