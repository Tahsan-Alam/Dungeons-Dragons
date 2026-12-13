# Roadmap

Keep this as the short checkpoint overview. Use GitHub issues for individual tasks and pull requests for the actual changes. Put a teammate's name on a task when starting it.

## v0.1.0-alpha.1 — current playable prototype

- [x] Solo adventures with scripted companions and seeded encounters.
- [x] Online rooms for up to ten heroes, turn handling and reconnection.
- [x] Streamlined rules and a Classic SRD-inspired subset.
- [x] Hand-drawn art, 2D/2.5D views, dark/light modes and responsive controls. (The Pixel art style was later removed.)
- [x] Saved adventures, replay, configurable shortcuts and local audio.
- [x] Automated engine/server tests and shared repository checks.

## Next alpha checkpoints

- [x] Add tactical terrain, waystones, landmarks, relics, ally follow-ups and shared decisions. New adventures support Game Master skill checks and remember choices in later chapters and the ending.

- [x] Replace the five-step creator with a story-or-narrator-first workspace, an animated guide, confirmed synchronized chat/trait proposals, bounded GPT-Live conversation and independent audio controls. Remove the dictation interface and endpoint. Reuse six generated Paint/Pixel narrator forms; arbitrary per-prompt image generation remains future work.

- [ ] Have every teammate run the project and complete a first small pull request.
- [ ] Playtest solo and a full multiplayer session; record and fix reproducible bugs.
- [x] Add optional prompts and saved bounded campaign facts/character recipes.
- [x] Implement guided hero/story/review setup, a wrapping Continue adventure card, optional quest ideas, and a Settings default with per-quest AI override.
- [x] Replace new-adventure setup with a story-first, five-step creator: categorized/custom traits, conversational refinement, three narrator profiles with paired models and fresh auditions, editable story elements, story-linked heroes and settings last. Preserve reviewed choices in play and replay.
- [x] Add server-backed AI solo with direct start and recoverable camp, plus 1/3/5-chapter adventure lengths.
- [x] Add Pip's help, saved creative direction, brisk narration, early gateway endings, chapter memories and boundary/ending tellings while preserving legal actions and replay.
- [x] Add post-recording dictation with a visible 60-second cap, conservative cleanup, editable review and durable spend/cache boundaries; validate the route with synthetic speech.
- [x] Reuse validated AI character class/palette/personality recipes across the existing Paint/Pixel SVG libraries, retaining hero identities across chapters.
- [x] Implement server-only model roles, durable spend reservations/cache and fixture fallback; verify with mocks.
- [x] Verify bounded Luna planning/narration/legal-choice access with budgeted live experiments (small samples; broader quality remains a playtest task).
- [x] Add bounded cached narrator audio with transcript validation and device fallback; fresh local application-route generation and native Edge playback passed. Earlier hosted generation/playback passed; the guided update is awaiting publication and audible quality remains unverified.
- [x] Publish the earlier reviewed Windows changes and pass hosted runtime/AI checks.
- [x] Add password-free AI access by default, optional password mode and repeatable local team setup.
- [x] Publish the guided adventure update as existing-Site version 9. The subsequent story-first creator is a separate local change awaiting publication authorization.
- [x] Verify the new setup, Continue card, Pip, ordinary actions, style identity and resume at desktop/narrow sizes in both Paint and Pixel through the explicitly approved local browser fallback; synthetic microphone capture/transcription/review and stubbed speech animation also passed. Human microphone/audio and physical devices remain unverified.
- [x] Complete the three-model UI/gameplay/AI panel and fix supported findings within ten quality rounds; measured mean 90.87/100 before final corrections, below the aspirational95 target.
- [x] Match or optionally paint scenes, creatures and hero images. Confirm identity and quality with a separately authorized live image test before a public demo of generation.
- [x] Add optional enterable structures with narrator plans, cached fixtures, nested local boards and shared party traversal.
- [ ] Improve encounter variety and balancing using human playtest feedback; longer adventures currently reuse the validated encounter families.
- [x] Shorten Quick start, add editable story heroes, preview paths and attack odds, and make shared rolls faster. Cover responsive creation, full parties and solo resume with an isolated browser check.
- [ ] Run the [demo rehearsal](DEMO.md) on two phones, check the installed app and collect feedback from a first-time player and a tabletop regular.

### The Lantern Marches

- [x] Name the shared setting of the built-in tales, keep the region names, and lead chapter openings with each region's visible clue (Waylantern wording; older saves keep their text).
- [x] Between-chapters map: the route relights after each gateway, and the next chapter opens beside it.
- [x] Bring the approved chapter I board art into the game: Starfall Market, the broken arch, the lantern pier.
- [x] Design and build the remaining six chapter places (forest road, shrine, ridge road, keep, glassmakers' row, vaults).
- [x] Sealed notes: each built-in hero's secret with the chosen Game Master, opened privately as the quest begins and kept in the hero sheet.
- [x] The board at night: in dark colour mode the board is moonlit and lit only by the lights already on it (lamps, torches, the shrine, the crown, the district lamp, the sea door).
- [x] Replace the chapter card panoramas with the regional day and dusk scenes (the chapter opening and Ask follow Time of day).
- [x] The full relight at victory: the whole road to the Waylantern beside the recap.
- [x] The road during play: the road map from the table (The road beside Journal, or the lantern shards).
- [x] Long runs: five distinct places per built-in tale (two new middle places per region) with a new creature each.
- [x] Use the lantern’s light and the waymarks to guide the party along the road.
- [x] Give new adventures one guide, The Ever-Speaking One, with a player-selected name and personality and one world prompt and review flow. Personality applies deterministic gameplay effects, and approved worlds carry into solo, rooms and replay.

### Sound

- [x] Optional chapter SFX infrastructure: fixture-first preparation, host-shared manifests, durable fal jobs and R2 assets, browser cue overrides and recorded fallbacks. Provider quality and paid listening remain unverified.

- [x] Sound design (SOUND.md): CC0 music per region by day and after dusk, Keeper, camp, road, victory and defeat themes; surroundings; dice, steps, blows, spells, creature voices, Keeper warnings, chests, shards and the road; table sounds; Sound settings.
- [ ] Listen-through in a playtest: confirm each region's pair of themes, the levels and the loops.
- [ ] Listen to checked narration clips and a live creation session on real devices. Decide whether to prepare additional built-in readings in advance.

These are proposed next tasks, not promises that every feature lands in alpha.2. Choose a small scope together for each checkpoint.

## Later

- [ ] Broader content and rule coverage.
- [ ] Support for using the AI narrator alongside a physical tabletop game.

The prototype does not implement the full D&D ruleset. Optional server-side paid AI is implemented behind explicit server configuration and conservative spending controls; checked-in defaults use fixtures. See [AI-VALIDATION.md](AI-VALIDATION.md) for current evidence and remaining checks. Hosted publication and hosted AI verification remain separate from successful local API tests.
