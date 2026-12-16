# Painted Realms

**Status: `0.1.0-alpha.1` — playable prototype.** Features, rules and saved-game formats may change during alpha.

[Play the hosted game](https://painted-realms.richie-r9.chatgpt.site/) · [Contribute](CONTRIBUTING.md) · [Roadmap](ROADMAP.md) · [Changelog](CHANGELOG.md) · [Demo guide](DEMO.md)

A playable cooperative browser adventure with hand-drawn artwork in 2D and 2.5D. Both views render the same game state without restarting the room, turn or character. Changing world view reframes the camera. Local stories work without credentials; optional server-side AI adds quest planning, companion identities, narration, guidance and live voice. AI is password-free by default and still requires server configuration and remaining shared allowance. Each teammate can run an independent local copy; see [Team development](TEAM-DEVELOPMENT.md).

## Play

**Install on a phone.** Open the game over HTTPS. On Android, open Chrome’s menu and choose **Install app** or **Add to Home screen**. On iPhone, use Safari’s **Share → Add to Home Screen**, enable **Open as Web App** if shown, then tap **Add**. Open the new icon while connected to the internet. Start and resume your solo playtest from that icon, since the installed app can have its own local saves.

- **Quick start** rolls a hero, Game Master, built-in story and fresh map without live AI. Use **Change guide** to pick a different Game Master and personality while keeping the hero, story and map. Choose **Roll again** for a new party or **Use starter quest** for Corin on the Lantern Road. The default is one chapter and two companions. Your custom draft stays separate.
- **Mute** on the title screen silences music, effects and interface sounds. Unmute restores your mix. Use the sliders beside it for individual levels. Narration and live calls have separate controls.
- **Recent quests** starts with your pinned saves and most recently played adventures. Scroll down or choose **Browse all** to see **In progress**, **Finished** and **Archived**. Search by title, hero or party code. Choose a card to see your party, last saved board, replay and save options. Unavailable parties are listed separately. Quest covers show your hero in front of the party. Open the quest to see the full roster. Browsing never spends an image allowance.
- **Start a new tale** offers nine three-chapter adventures that work without AI. Use the left and right arrows or swipe to browse sets of three, then pick a tale and choose a hero. Camp shows the next set after you play one. Starting a tale leaves your custom draft alone.
- **Create your own** lets you choose **Game Master**, **World** and **Hero** in any order. Select a tab to switch sections. Check marks show what’s ready. **Set Out** unlocks when you have a Game Master, an approved world and a hero. **Back** leaves setup in one step. Reopening the creator or refreshing restores your draft on this device. Solo quests and hosted parties have separate drafts. **Reset** clears just the current tab, or choose **Start from scratch** to clear the whole draft. Neither changes saved adventures.
- **Game Master** accepts a name, a description, both or neither. **Generate** creates a character and includes a new portrait when live adventures and character painting are available. The note under the button tells you which art to expect. **Random preset**, the arrows and the collection let you choose an existing look for free. **Paint portrait** gives the same character a new look. If painting fails you can retry or keep the character with built-in art.
- **World** accepts a brief or **Surprise me**. Choose **Guide me** to answer two questions about a place and its trouble. Only the final answer submits the combined idea. **Browse starter worlds** opens the atlas. Pick a pin, then **Use this world** or **Add a twist**. You can switch paths without losing your original prompt. **Make changes** refines a draft and **Regenerate** tries another version. Acceptance sends the plan for artwork matching and moves to the next unfinished step unless there's a fallback notice.
- **Hero → Create your own hero** opens one editor for name, appearance, backstory and play style. Class symbols select abilities. Try “braided red hair, glasses and freckles” with **Reuse character art** on, or choose **Another look**. Renaming keeps the same drawing. For a fresh AI painting, turn reuse off and choose **Generate portrait** where available. **Generate from an idea** offers a quick alternative, and **Heroes from this world** suggests three backstories after world approval.
- **Saved heroes** keeps up to 48 distinct finished or generated heroes in this browser, shared across solo play, hosting and joining. Select one to edit a copy. Resetting a quest draft leaves these copies intact. Clearing site data removes them. Artwork references still require access to the original paintings.
- **Voice and captions.** When enabled, **Talk to …** starts a microphone conversation with OpenAI. Scroll through recent captions while reviewing a draft. **Latest** follows the newest line, **Clear** removes the local captions, and **End call** disconnects the microphone and switches off spoken comments. Transcripts are limited to the current creator visit.
- **AI adventures.** Enable these under **Game settings → AI Features** for model-assisted world creation, optional hero suggestions and server-backed play. If a connection check fails, choose **Check again** or use the built-in storyteller. Your unsent text stays in the editor. Without AI, the built-in storyteller can build and revise a world and understand simple chapter requests. Quick start always uses the built-in storyteller without changing your device preference.
- **Gather party** immediately opens camp for up to ten heroes, including companions. Share the invitation, then choose **Create quest**. Guests can build heroes while the host creates the world. Everyone can edit their own hero until play begins. Guests need to confirm readiness after changing heroes or after the host saves a new quest. Choose **Show QR** in Party camp or share the link or six-letter party code privately. Guests can make a hero or choose a free roster hero. Camp shows readiness separately from each player's connection. A diamond marks a bot. Humans show Online, Away after 20 seconds without a check-in, and Offline after 45 seconds. The host can then skip that player's turn. Once everyone is ready, the host starts the quest.
- **Return to your hero** from a saved quest card, reopen the invite, or enter the same code under **Play with friends → Join party**. Use the browser or installed app where you played. No game account is required.
- **Switch devices** moves one party hero. On your new device, open the invitation or enter the party code. Choose **Already playing on another device?** On the original device, open **Switch devices** from Party camp or the game menu. Scan the new screen’s QR or enter its eight digits. Approve the switch within three minutes. Keep the new tab open until the hero arrives. Local solo saves stay in the original browser.
- **Game & AI diagrams** beside **Watch trailer** opens two illustrated guides without requiring AI access. You can also open them from **Game settings → AI Features → How AI works**. Switch from **AI pipeline** to **Game system** to explore quest setup, turns, online rooms, saves and replay. Click a diagram to zoom, download its 4K PNG or SVG, or use **Download all** for the selected guide’s video kit. **Present** hides the menus. Use the arrow keys, click to advance, or press 0–4 to choose a diagram. Use **Exit** to return.
- **Game settings** shows estimated OpenAI and FAL usage for this browser, including pending reservations. The daily limits reset at midnight UTC. The whole site also shares a daily and monthly allowance.
- **Game Master → Voice** appears after you choose or generate a guide. Auto uses the description and portrait preset. You can select a different delivery and save it with the guide. **Device sample** uses a voice on your device. The OpenAI reading can sound different.
- **Music and voice** in an AI adventure lets you opt into OpenAI chapter readings for this visit. **Device voice** uses the browser. Quick start stays local.
- **Create your world** accepts directions like “make the world entirely pink” or “give everything bubble sound effects.” You can also ask for thunder, laser, retro, ghost, metal, drum, water drops, splashes, fire, cat, bell or fart sounds. Use the **Sound effects** selector and **Preview sound** to check or change the choice. Open **Customize individual sounds** to preview and override individual effects. Try “water drops for footsteps and thunder for attacks.” Use “restore normal sounds” to reset the theme and overrides. Review the palette and sound in the preview before approving. Try “a candy-themed world with candy assets” for lollipops, icing, gumdrops and gummy foes. Open **Board art** in the preview to review the materials. The illustrated board works with paid painting off. **World art** in AI Features requests a fresh landscape first when you approve a custom world, then fills in missing board pieces and creatures within the same four-image limit. New custom adventures match playable maps to place names such as a library, observatory, market or cove.
- **Game settings → At the table → Other turns** changes how the table shows confirmed rolls and movement. Fast gives extra time to critical hits and falls. Watch lets each turn play out slowly. Skip jumps to the latest confirmed state. You can pause a result, continue or skip the current playback. The Journal keeps the recent rolls at every speed.
- **Abilities** shows range, remaining uses, recharge times and why an action might be unavailable. **Pack** shows supplies, gear, shared shards, lantern light and what happens if your hero falls. The action bar offers choices you can make now.
- Click a chest, gateway or marked door to see what it needs. Confirm movement to approach it, then select it again to loot or enter. If figures overlap, the target list puts eligible allies or foes first.
- **Turn timer** in camp or **Pack** lets the host pick 30, 60 or 90 seconds, or switch countdowns off. After one idle minute, another player can start the timer. Play or choose **I’m here** to clear it. At zero a bot guards if possible and ends just that turn.
- Select a foe from the turn order and open **To hit** for the odds and damage dice before committing to an attack. Choose a hero to inspect their story and class abilities. The action bar tells you when you can take the shard or finish the adventure.
- Defeat the enemies, move beside the chest and open it, then reach the gateway. Short, Standard and Long adventures contain **1, 3 and 5 chapters** respectively, with one shard per chapter. These are chapter counts, not promised play times.
- **Explore structures:** Defeat the chapter guardians, move beside a marked entrance and choose **Enter**. Each player can explore rooms while others stay on the main board. Defeat any room guardians before using its passages. Everyone shares one turn order and sees their own board. The Party panel shows where other heroes are.
- **Revisit chapters:** A chapter's glowing gateway takes your hero forward after the shard is collected. From Chapter 2 onward, the **Previous chapter** passage near the starting area takes you back. Chests stay open and defeated guardians stay down when you revisit.
- **Game Master chat** shares the last 40 questions and replies with the party. Expand it for reading or open **Dialogue Log**. On supported devices, new replies play aloud by default. Mute, volume, pause and stop affect your own playback. Solo games keep chat history on this device.
- **Your narrator.** Open **Ask [your Game Master’s name] → What should I do next?** for help with a legal move or target. Preview the route or inspect the target, then decide what to do. The host can also use **Guide the story** to save direction, request shorter narration or end at the current chapter’s gateway after completing its objective.
- **Camp** shows your selected playable quest. **Adventures** takes you to the saved quests in Camp. Choose **Camp** or press Escape to return to the top.
- Game settings offers appearance, accent and motion preferences. The title, creator and table keep their dark framing. Terrain and character colours adapt to the selected appearance. Preferences persist locally across visits.
- The three built-in tales share one setting, the Lantern Marches: Lanternwood, the Hollow Reach and Saltreach Harbour, joined at Threeway Crossing where the Waylantern broke. Each chapter opens on a clue you can see. See DESIGN.md (World).
- Game settings → The look → View switches between the Scene (2.5D, the default) and the Tactical map (2D, from above). The scene faces the board from the front, with heroes and creatures standing upright as their illustrated art. Live games, previews, portraits, chapter scenes and replays share the preference. Other players can use a different view in the same room. Switching uses local SVG components, with no new generation calls.
- Adventures saves multiple local adventures and server seats in this browser. Pin, rename, archive, restore, or delete entries independently. Local solo games pause when you return to Adventures; server rooms, including AI solo, retain their room behavior and friends can continue their turns. Rooms remain available for 30 days after the last active visit or game change. Keep your browser data to recover your character. Room codes let a friend claim an open seat; they are not passwords.
- **Game settings → Controls** lets you change shortcuts. On touchscreens, drag the board to pan or pinch to zoom. At narrow widths, use the party button for the roster and **Menu** for help and settings.
- Arrow keys move your hero by one legal tile outside the tile grid; Shift + arrows pan the camera. When a reachable tile has keyboard focus, arrows preview destinations and Enter/Space commits the move. Only one destination is in the Tab order, so Tab leaves the grid promptly. Hover or focus a reachable tile to preview its path and cost. Movement follows the path smoothly, with reduced motion available. Compact layouts frame the hero at a readable size; Fit board shows the full map. Dark mode also darkens terrain while keeping paths, markers and characters legible.
- Replays contain a starting state and accepted inputs, including scripted turns and departures. Scrub a replay without changing the saved adventure. When an ending features a memorable hit, **See this roll** jumps straight to it. Older imported games start at their imported save. Downloaded replays stay available after the room expires.

## Run locally

Use **Node.js 26**, matching `.nvmrc` and the automated checks. Node 22.13+ is supported, but the tests also require `node:sqlite`.

```sh
git clone https://github.com/Tahsan-Alam/Dungeons-Dragons.git
cd Dungeons-Dragons
npm ci
npm run dev -- --port 5347 --hostname 127.0.0.1
```

Open the address printed by the server. Start with built-in solo play. No AI keys are required. Multiplayer and AI solo need the local database initialization below. Live AI requires both server-only credentials and explicit paid flags.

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

The engine and server tests use Node 22.13+ (Node 26 recommended for `node:sqlite`). They require no provider credentials. For the optional browser check, install Chromium with `npx playwright install chromium` and run `npm run test:browser` after the build. It uses isolated profiles and an in-memory database. See [Demo guide](DEMO.md) for a rehearsal.

## What is here

- Adventures of one, three or five chapters using seeded connected maps, eight hero classes, ranged/melee attacks, limited powers, guard, healing, inventory and party objectives. Longer adventures reuse the validated encounter families.
- Streamlined rules and **Classic (SRD subset)**. Classic adds initiative, Armor Class, advantage, critical hits and death saves. It is not full D&D: complete classes, species, spells, progression, reactions, conditions and many other rules remain future work. See [RULES.md](RULES.md).
- Server-owned dice and game state, optimistic concurrency, ten-seat room cap, readiness, reconnection, host transfer, disconnected-turn recovery, request retry protection and D1 persistence. See [MULTIPLAYER.md](MULTIPLAYER.md).
- SVG sprites, terrain and illustrations, with shared 2D/2.5D identity; projected movement paths and hit areas; board pan/zoom; accessible HTML controls; responsive party/story drawers; reduced-motion support.
- Game settings is an options menu with five pages: The look, Sound, Controls, At the table and AI Features. Sound has music (a theme per region by day and after dusk, the Keepers, the camp, victory and defeat), sounds of play (dice, steps, blows, spells, creature voices, chests, the road) with surroundings (birds, wind, crickets, waves, fire), table sounds (pages, switches, the Hex Settlers hover/click samples) and device narration, each with its own level. Choices persist on the device; nothing sounds before the first press or key, and narration starts only when chosen each visit. See [SOUND.md](SOUND.md). Browser/device voices vary. AI Features groups Team AI access, AI adventures, AI voice, character painting and generated effects.
- Validated campaigns, companion profiles, chapter memories, creative direction, narration and guidance. Fixture mode makes no paid requests. See [AI setup](AI-SETUP.md) for spending controls, [AI validation](AI-VALIDATION.md) for test evidence, and [model options](AI-OPTIONS.md) for the adapters.

Optional MMAudio effects prepare as chapters open, share cached sound packs among party members and play through the existing sound engine with recorded fallbacks. Generated effects are on by default outside Quick start. Turn them off under **AI Features** to avoid new sound requests. Existing saved choices are preserved; fixture mode uses local recordings without provider calls. See [fal setup](FAL-SETUP.md) for the queue, storage and unchanged spending controls.

## Architecture

`game/engine.ts` is a pure, validated state machine shared by solo and online play. `game/types.ts` defines the serializable commands/state. Online routes delegate to `server/rooms.ts`; `server/room-store.ts` persists rooms using versioned atomic updates. The client never supplies authoritative health, inventory or dice values.

The presentation layer in `app/ui/` consumes state and sends actions. Theme state lives separately from game/session state. `Art.tsx` holds the prebuilt vector artwork. `board-projection.ts` maps canonical coordinates into either view, and `DepthArt.tsx` derives dimensional surfaces from the same asset families. No images are downloaded during a view switch. A later physical-tabletop interface can reuse the same commands, rules, adventure state and storyteller, with its own input adapter.

The game combines bundled illustrations and SVG components. Optional painting requires separate server configuration. Music and sound effects are credited in [audio credits](public/audio/CREDITS.md). Provider credentials stay in the Worker. See [AI setup](AI-SETUP.md) for the opt-ins and limits.

## Limits

This alpha implements a subset of tabletop rules. Rooms use polling for turn-based play, and invite codes admit anyone with the code to an open seat. The engine bounds encounters, maps, classes and legal actions. Free-form model output still needs human review. Human microphone quality, the sound mix and physical-device behaviour need playtesting. See [AI validation](AI-VALIDATION.md) for evidence and limits.

See [CREDITS.md](CREDITS.md) for SRD attribution.
