# Painted Realms · The AI pipeline

Start on the [overview](../../public/ai-pipeline/00-AI-Pipeline.svg). The numbered illustrations below are separate 16:9 shots. Each uses the overview’s colors and symbols. All five SVGs include their lettering as paths so they can scale without installed fonts.

## Suggested voiceover · about one minute

**[Overview](../../public/ai-pipeline/00-AI-Pipeline.svg) · 0–8 seconds**

Imagine a forest where goblins stole the moon. How does Painted Realms turn that idea into a quest?

**[Creation](../../public/ai-pipeline/01-Creation.svg) · 8–21 seconds**

We can type our idea or talk to the Game Master through GPT-Live. Either way, Luna drafts the world. The game checks it, and we can revise it before we approve it.

**[Illustrations](../../public/ai-pipeline/02-Illustrations.svg) · 21–33 seconds**

The game looks for a forest and goblins in its art library. If a picture is missing, GPT Image or FLUX can paint it for us.

**[Gameplay](../../public/ai-pipeline/03-Gameplay.svg) · 33–47 seconds**

We choose a move. The engine checks the rules, rolls the dice and decides what happens. Luna can describe the result and suggest another move. We decide whether to take it.

**[Audio](../../public/ai-pipeline/04-Audio.svg) · 47–60 seconds**

Realtime mini reads the chapter caption. The server checks the words before playback. Meanwhile, MMAudio can make a goblin’s grunt, and the game decides when we hear it.

## Model references for the presenter

| Role | Model used by the project | How the paths connect |
| --- | --- | --- |
| Live conversation | OpenAI `gpt-live-1` | A spoken edit goes through the same creation and review process as a typed request. |
| Creation and gameplay text | OpenAI `gpt-6-luna` | One language model handles multiple jobs. It drafts characters, worlds and optional structures, narrates confirmed events, answers questions and matches requests to legal choices. The game validates structured replies. |
| Optional campaign planning | OpenAI `gpt-6.1-terra` | Only the separate campaign planner can use Terra. Starting a quest with a reviewed world reuses it and skips this planning call. |
| Painting checks | OpenAI `omni-moderation-latest` | If the server has an OpenAI key, it screens descriptions before new paintings. |
| Images | OpenAI `gpt-image-2.6-flare` or fal `fal-ai/flux-lora` | One configured painter handles each request. A portrait can be requested during character creation. World approval triggers matching and optional painting for the scene, creatures and board props. |
| Chapter readings | OpenAI `gpt-realtime-2.1-mini` | The host can request a reading. The server checks the transcript against the saved caption. A cached reading can be shared, and device speech is available as a fallback. |
| Chapter effects | fal `fal-ai/mmaudio-v2/text-to-audio` | Chapter details select sound prompts. The service queues clips, stores job and pack data in D1 and saves audio in R2. Confirmed events trigger the clips. Recorded effects cover gaps. Music comes from the game’s library. |

Live features require configuration and opt-in. The server checks access and reserves spending allowance before paid calls. The built-in storyteller, scripted turns, bundled artwork and recorded sounds support play without live AI.

These diagrams describe the code at `60e34bc` on December 14, 2026. They do not indicate which features are enabled on a particular server. The figures are the game’s Pip, Wanderer and moss goblin. Display lettering uses Cinzel and EB Garamond from the project.

## Implementation

- [Creation and text roles](../../server/ai-service.ts), [creator validation](../../app/api/quest/create/route.ts) and [live conversation](../../server/live-voice.md)
- [Image routing and moderation](../../server/ai-image.ts), [OpenAI painting](../../server/openai-paint.ts) and [world artwork](../../server/world-art.ts)
- [Game engine](../../game/engine.ts), [room actions and narration](../../server/rooms.ts) and [suggestion previews](../../app/ui/ask-game-master.ts)
- [Speech checks](../../server/ai-speech.ts), [sound planning](../../game/sound-pack.ts), [sound packs](../../server/sfx-service.ts) and [fal audio model](../../server/fal-audio.ts)
- [Access](../../server/ai-access.ts), [spending ledger](../../server/ai-ledger.ts) and [project credits](../../CREDITS.md)
