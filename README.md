# Painted Realms

**Status: `0.1.0-alpha.1` — playable prototype.** Features, rules and saved-game formats may change during alpha.

[Play the hosted game](https://painted-realms.richie-r9.chatgpt.site/) · [Contribute](CONTRIBUTING.md) · [Roadmap](ROADMAP.md) · [Changelog](CHANGELOG.md)

A playable cooperative browser adventure with hand-drawn artwork in 2D and 2.5D. Both views render the same game state without restarting the room, turn or character. Changing world view reframes the camera. Local stories work without credentials; optional server-side AI adds quest planning, companion identities, narration, guidance and live voice. AI is password-free by default and still requires server configuration and remaining shared allowance. Each teammate can run an independent local copy; see [Team development](TEAM-DEVELOPMENT.md).

## Play

**Install on a phone.** Open the game over HTTPS. On Android, open Chrome’s menu and choose **Install app** or **Add to Home screen**. On iPhone, use Safari’s **Share → Add to Home Screen**, enable **Open as Web App** if shown, then tap **Add**. Open the new icon while connected to the internet. Start and resume your solo playtest from that icon, since the installed app can have its own local saves.

- **Create an adventure:** New quest follows **Personality → World → Hero → Set Out**. Name **The Ever-Speaking One** and choose how they guide the party. Submit a world brief with places, monsters, events or enterable structures, then refine the proposal in the same conversation and approve it before choosing a hero. Quick start uses the title and Steady personality with a starter world and hero.
- **Shape the world and hero:** The Game Master uses the available woodland, ruins and coast boards, creature artwork and encounter templates. You choose what belongs in the world. The Game Master’s personality affects delivery, encounter pressure, recovery, luck and when events occur. Choose a roster hero or make your own. The approved world, Game Master name and personality, and hero are saved for play and replay.
- **Read live speech:** short narrator comments and voice calls show captions below the creation scene. Recent speech stays readable when sound is muted or a call ends. Scroll or focus the transcript to review it, choose Latest to follow along again, or Clear to remove it. Captions keep only a bounded recent history for this visit; Controls include reduced-motion support and screen-reader announcements at pauses rather than every streamed character.
- **AI adventures:** With AI adventures enabled under **Table settings → AI Features**, the world conversation uses the configured text model. The offline storyteller can build a starter world, recognize straightforward chapter requests and revise it without credentials.
- **Gather party** creates a room for up to ten heroes, including companions. Choose **Show QR** in Party camp or share the link or six-letter party code. Once everyone is ready, the host starts the quest.
- **Return to your hero** from Saved adventures, reopen the invite, or enter the same code under **Play with friends → Join party**. Use the browser or installed app where you played. No game account is required.
- **Switch devices** while you still have your original device. Open **Move my hero** in Party camp or the game menu. On the new device, scan the invitation or enter the party code and select **Move my hero here**. Enter the eight digits on the original device and approve within three minutes. Keep the new tab open until the hero arrives. This moves control of one online hero. Solo saves stay local.
- Everyone at an open table sees other players', companions' and enemies' dice rolls, with the character, target and confirmed result. Rolls arriving together play in order: use Next roll, Pause auto-advance to read at your own pace, or Back to board to skip the queued presentations. Recent results remain in the adventure log. Rolls wait while you inspect a character or use a table dialog. Your own attack still starts with Roll d20. Opening a saved adventure does not replay old rolls.
- Turn guidance stays visible on phones. Targeting shows available choices and explains when to move or end your turn. Chest and gateway buttons become available when you are close enough; the final gateway shows Finish adventure.
- Defeat the enemies, move beside the chest and open it, then reach the gateway. Short, Standard and Long adventures contain **1, 3 and 5 chapters** respectively, with one shard per chapter. These are chapter counts, not promised play times.
- **Explore structures:** Defeat the chapter guardians, move beside a marked entrance and choose **Enter**. Each player can explore rooms while others stay on the main board. Defeat any room guardians before using its passages. Everyone shares one turn order and sees their own board. The Party panel shows where other heroes are.
- **Revisit chapters:** A chapter's glowing gateway takes your hero forward after the shard is collected. From Chapter 2 onward, the **Previous chapter** passage near the starting area takes you back. Chests stay open and defeated guardians stay down when you revisit.
- **Your narrator:** Open **Ask [your Game Master’s name]** from the board for objectives or help with your next move. Under **Guide the story**, the host can save creative direction, request shorter narration or end at the current chapter’s gateway after completing its objective. Story direction is applied through the game’s validated rules. Earlier adventures with the fixed tower guide display the title by default.
- Camp and Adventures use a neutral monochrome interface. Camp has an interactive example board; Adventures is a separate saved-game library. The same navigation, art controls, help, and settings remain available on every screen.
- Table settings provides independent Light, Dark, and System appearance, five accent colors and Full/Reduced/System motion. Light uses a white canvas; Dark uses black, including adventure creation. Narrator accents adapt to both modes; terrain, outfits, dice and narrator art soften in Dark. These preferences persist locally and sync across browser tabs.
- The three built-in tales share one setting, the Lantern Marches: Lanternwood, the Hollow Reach and Saltreach Harbour, joined at Threeway Crossing where the Waylantern broke. Each chapter opens on a clue you can see. See DESIGN.md (World).
- Table settings → The look → View switches between the Scene (2.5D, the default) and the Tactical map (2D, from above). The scene faces the board from the front, with heroes and creatures standing upright as their illustrated art. Live games, previews, portraits, chapter scenes and replays share the preference. Other players can use a different view in the same room. Switching uses local SVG components, with no new generation calls.
- Adventures saves multiple local adventures and server seats in this browser. Pin, rename, archive, restore, or delete entries independently. Local solo games pause when you return to Adventures; server rooms, including AI solo, retain their room behavior and friends can continue their turns. Rooms remain available for 30 days after the last active visit or game change. Keep your browser data to recover your character. Room codes let a friend claim an open seat; they are not passwords.
- Drag the dividers beside Party and the adventure log to resize; double-click a divider to reset it. Keyboard users can focus the divider and use arrows or Home. Table settings → Controls includes two shortcuts per action; Table contains optional unused-action confirmation and mouse edge reveal. Touch users can drag/pinch the board and open Party/log with buttons.
- Arrow keys move your hero by one legal tile outside the tile grid; Shift + arrows pan the camera. When a reachable tile has keyboard focus, arrows preview destinations and Enter/Space commits the move. Only one destination is in the Tab order, so Tab leaves the grid promptly. Hover or focus a reachable tile to preview its path and cost. Movement follows the path smoothly, with reduced motion available. Compact layouts frame the hero at a readable size; Fit board shows the full map. Dark mode also darkens terrain while keeping paths, markers and characters legible.
- Replays contain the starting state and every accepted input, including scripted turns and departures. Finished and in-progress games can be scrubbed without changing the saved game. Games made before replay support are labeled as starting at their imported save. Replay data already downloaded to this browser remains available after an online room expires.

## Run locally

Use **Node.js 26**, matching `.nvmrc` and the automated checks. Node 22.13+ is supported, but the tests also require `node:sqlite`.

```sh
git clone https://github.com/Tahsan-Alam/Dungeons-Dragons.git
cd Dungeons-Dragons
npm ci
npm run dev -- --port 5347 --hostname 127.0.0.1
```

Open the address printed by the server. Start with offline solo play; no AI keys are required. Multiplayer and AI solo need the local database initialization below. Live AI also needs server-only credentials and explicit paid flags; a key or player preference alone enables no paid requests.

For a complete local setup, including multiplayer and AI storage, run:

```sh
npm run local:setup
npm run dev -- --port 5347 --hostname 127.0.0.1
```

Setup builds the app, creates a fixture-only ignored `.dev.vars` if missing, and applies missing local schema changes. It is safe to rerun: existing settings, adventures and spending receipts are preserved. Stop running servers before setup/building on Windows. Each checkout owns its local database. If `npm run dev` reports that another vinext dev server is already running but nothing answers at its address, the server was stopped without cleaning up: delete `.vinext/dev/lock.json` and start again. `npm start -- --port 5347` runs the production build and loads the root `.dev.vars`.

Follow [Team development](TEAM-DEVELOPMENT.md) for individual server keys, AI opt-in, shared billing and the GitHub review workflow. [AI setup](AI-SETUP.md) documents server access modes. Local development does not require publishing to ChatGPT Sites.

## Verify

```sh
npm run check
```

The pure engine and server tests need Node 22.13+ (Node 26 recommended for `node:sqlite`). No provider credentials are needed. See test files for actual coverage rather than treating passing tests as full D&D compliance.

## What is here

- Adventures of one, three or five chapters using seeded connected maps, four custom classes, ranged/melee attacks, limited powers, guard, healing, inventory and party objectives. Longer adventures reuse the validated encounter families.
- Streamlined rules and **Classic (SRD subset)**. Classic adds initiative, Armor Class, advantage, critical hits and death saves. It is not full D&D: complete classes, species, spells, progression, reactions, conditions and many other rules remain future work. See [RULES.md](RULES.md).
- Server-owned dice and game state, optimistic concurrency, ten-seat room cap, readiness, reconnection, host transfer, disconnected-turn recovery, request retry protection and D1 persistence. See [MULTIPLAYER.md](MULTIPLAYER.md).
- SVG sprites, terrain and illustrations, with shared 2D/2.5D identity; projected movement paths and hit areas; board pan/zoom; accessible HTML controls; responsive party/story drawers; reduced-motion support.
- Table settings is an options menu with five pages: The look, Sound, Controls, At the table and AI Features. Sound has music (a theme per region by day and after dusk, the Keepers, the camp, victory and defeat), sounds of play (dice, steps, blows, spells, creature voices, chests, the road) with surroundings (birds, wind, crickets, waves, fire), table sounds (pages, switches, the Hex Settlers hover/click samples) and device narration, each with its own level. Choices persist on the device; nothing sounds before the first press or key, and narration starts only when chosen each visit. See [SOUND.md](SOUND.md). Browser/device voices vary. AI Features groups Team AI access, AI adventures, AI voice, hero painting and generated effects.
- Saved seeded campaigns, validated companion class/palette/personality recipes, chapter memories, creative direction and Pip's persisted narration and guidance. The existing SVG library renders each recipe, and common scenery is reused. Default fixture mode makes no API calls. See [AI-SETUP.md](AI-SETUP.md) for spending controls and secure local setup, and [AI-VALIDATION.md](AI-VALIDATION.md) for current tests and evidence limits. [AI-OPTIONS.md](AI-OPTIONS.md) records the earlier model evaluation.

Optional MMAudio effects prepare as chapters open, share cached sound packs among party members and play through the existing sound engine with recorded fallbacks. Generated effects defaults to Off under **AI Features**; fixture mode uses local recordings without provider calls. See [fal setup](FAL-SETUP.md) for the queue, storage and unchanged spending controls.

## Architecture

`game/engine.ts` is a pure, validated state machine shared by solo and online play. `game/types.ts` defines the serializable commands/state. Online routes delegate to `server/rooms.ts`; `server/room-store.ts` persists rooms using versioned atomic updates. The client never supplies authoritative health, inventory or dice values.

The presentation layer in `app/ui/` consumes state and sends actions. Theme state lives separately from game/session state. `Art.tsx` holds the prebuilt vector artwork. `board-projection.ts` maps canonical coordinates into either view, and `DepthArt.tsx` derives dimensional surfaces from the same asset families. No images are downloaded during a view switch. A later physical-tabletop interface can reuse the same commands, rules, adventure state and storyteller, with its own input adapter.

Visual assets are authored SVG components; music and sound effects are CC0 files bundled locally (credited in `public/audio/CREDITS.md`), with the two small interface samples. AI chooses validated character class/palette recipes shared by both art styles; it does not generate raster images, insert arbitrary SVG/HTML or overwrite game state. No browser API key field is included. The server-only OpenAI adapter uses bounded text requests, separately enabled bounded GPT-Live sessions; see [AI-SETUP.md](AI-SETUP.md) for explicit opt-in and safeguards.

## Limits

This is a first-playable adventure, not a finished commercial virtual tabletop. Multiplayer uses lightweight polling (roughly 1.2 seconds), appropriate for turn-based play. Room invite codes do not provide private campaign passwords. AI can shape a premise and tell a grounded story, while encounters, maps, classes, identities and legal actions stay within validated boundaries. Novel image generation, unconstrained campaigns, character leveling, full D&D and physical board input remain future work. Local browser workflows passed in desktop and narrow Paint/Pixel layouts, including a complete short AI quest. Human microphone quality, audible playback and physical-device behavior remain unverified; [AI-VALIDATION.md](AI-VALIDATION.md) records the evidence and limits.

See [CREDITS.md](CREDITS.md) for SRD attribution.
