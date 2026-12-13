# Rehearsing Painted Realms

## Recorded showcase

[Watch the five-round Brinefall adventure](showcase/Painted-Realms-Showcase.mp4) or use the [silent cut](showcase/Painted-Realms-Silent.mp4) with the [music and effects track](showcase/Painted-Realms-Music-and-Effects.m4a). Both cuts run 4 minutes 51 seconds. The [voice-over guide](showcase/Painted-Realms-Voiceover.md) includes timing, recording details and credits.

Use a fictional prompt and a fresh adventure. The steps below describe this branch. Check the build you will show before going on stage.

## Pick a route

| Goal | Start here | What you need |
| --- | --- | --- |
| Get to the board quickly | **New quest → Quick start → Begin adventure** | A local solo save with built-in stories and artwork. Use **Use starter quest** for the original Corin demo. |
| Show a complete encounter | **Short**, **Story**, **Streamlined**, two companions | One chapter. Set **Game settings → At the table → Other turns** to Fast or Skip. |
| Demonstrate tactics | **Classic**, a ranger or rogue, **Watch** | An enemy in range. Compare rolls, a class power and enemy intent. |
| Show collaborative creation | **Game settings → AI Features → AI adventures**, then **New quest → Create your own** | A configured server and enough shared allowance. A player never enters a provider key. |
| Demonstrate two devices | **Play with friends → Gather party** | A shared HTTPS address, two browser profiles or devices, and one open seat. |

## Run the story demo

1. Choose a Game Master personality. In **Create your world**, try the following request.

   > On the fogbound coast a lighthouse has gone dark. Search for the missing keeper Mira and save a ferry. Chapter one has a flooded signal tower with two rooms and one door. Include Flint, a clever gull. No spiders. A hopeful ending.

2. Read the preview. Check the requested place, cast, boundaries and the two rooms. Ask “Rename the ferry Dawnstar. Leave the people and tower untouched.” Review the result before choosing **Approve world**. A spoken name may come back with a different spelling. Typing is the dependable way to specify one.
3. Open **Heroes from this world**. Three built-in ideas are available for free. If paid creation is available and authorized, try **Suggest three with AI** using “All three owe a debt to keeper Mira. Use a mix of classes.” Edit one and choose **Save story hero**, then **Play as …**.
4. Choose **Short** for a single chapter. If you requested later chapters, look at **Review the shorter route** before starting. A longer setting preserves more locations and events. For a first playthrough, keep the two companions shown beside **Advanced options**. They can help with healing and enemy groups.
5. **Begin adventure**. Show the chapter objective and the narrator’s words. **Device voice** uses the browser. **Read with AI** requests a checked spoken caption from the game server when available. A reading and a conversation are different features.
6. Open **Ask The Ever-Speaking One** or your named guide. Choose **What should I do next?** Show the source label and **Preview route** or **Inspect** if offered. The player makes the move. Select a foe from the turn order and choose **To hit** to compare the attack and class power. Commit a roll, then show it in **Journal**.
7. To keep your own roll on screen while explaining it, focus **Continue** with the keyboard. Return to the title and use **Continue quest**. Finish by taking the shard and entering the gateway. **See this roll** opens a highlight when the recap has one. **Watch replay** starts at the beginning without changing the save.

For a short presentation, prepare a second quest near its ending and identify the switch. Keep an already-loaded non-AI quest ready. A home-screen install still needs a network connection to launch.

## Add a second player

In Party camp, share the QR or code privately. A second player chooses **Join party**, picks a hero, then selects **Ready**. The host can remove a companion to free a seat and starts the quest. Make one move and compare the same character, distance and log entry on both screens. A reload on the guest’s original browser should return to that hero.

For an online seat change, open the invitation on the new device and choose **Move my hero here**. On the original, open **Move my hero**, enter the eight digits from the new device and approve. The old device gives up control. Keep the codes and invitations out of public recordings. Local solo saves live in that browser’s IndexedDB. Installed and browser copies may use separate storage.

## Explain what the models do

| Stage | Input and result | Player or engine check |
| --- | --- | --- |
| World and revision | A brief and optional follow-up produce structured places, encounters and room recipes. | The server validates the shape. The player reviews the story and approves the draft. |
| Hero ideas | The approved world and a direction produce three editable profiles. | The game checks classes, identity and appearance. The player chooses a hero. |
| Guidance and narration | A committed board position, recent events and legal options ground the response. | Game code determines movement, rolls, damage and turn order. A suggestion cannot submit a turn. |
| Read-aloud | The caption becomes a short audio clip. | Transcript checks run before playback. Text remains available if the clip fails. |
| Live creation | An optional microphone session streams speech and captions. A requested world edit returns to the same proposal flow. | Get consent before using a mic. Mute or end the call. Review every change. |

The scripted storyteller and device voice work without provider keys. Approval of a custom world can send the brief and plan to the game server to find existing art. A matched image can be a bundled illustration or a previously painted asset. Only claim fresh generation when it actually happened.

## Repeat the playthrough study

From the project root, run these with Node 26. Both use a scripted player that follows the built-in guide. They send no prompts, need no account and write no saves.

```sh
node --experimental-strip-types scripts/playthrough.ts 36
node --experimental-strip-types scripts/playthrough.ts 100 --starter
```

The first command tries 36 seeds for every combination of party size (one or three), length, difficulty and rules. It rotates hero classes and regions. The second compares one and three chapters in the starter world with Corin, a cleric and a ranger, on Story and Adventurer. Both report JSON with wins, losses, player actions and sampled replays. They stop on a missing suggestion, illegal move, quest over 420 actions or replay mismatch. Supply a smaller seed count for a quick check.

A player action can be a move, an attack or ending a turn. These counts help compare routes. They cannot predict how long a person will spend choosing a hero, reading the story or planning a move.

## Hosting and rehearsal checks

Use the existing hosted game with its Worker and D1 database. The laptop can be shut down once the hosted build is published. Local development has a different database. No game account is required for this demo. A room code admits new players to open seats, so share it with your intended group only.

- Inspect **AI Features** on the presenting browser before recording. If the access check fails, choose **Check again**. This reads the server settings without sending the draft or starting a paid request. If the server is unavailable or out of allowance, choose **Use built-in for this quest**, or turn AI adventures off and start fresh. Keep the source label visible.
- Use synthetic names and prompts. Do not record secrets, room links, move codes or anyone’s voice without permission. Spoken calls send microphone audio to OpenAI. Use captions and typed prompts as alternatives.
- Paid text, generated speech and live creation use a server-side OpenAI credential and separate settings. Optional painting and generated effects use fal. See [AI setup](AI-SETUP.md), [voice](server/live-voice.md), [allowances](AI-USAGE-LIMITS.md) and [validation](AI-VALIDATION.md).
- Run `npm run check`, then `npx playwright install chromium` once per test machine and `npm run test:browser`. The browser check uses the built Worker, a temporary database, fresh profiles, fixtures and disabled external Worker fetches. It also simulates a failed access check and tests the original draft after recovery. It does not read `.dev.vars` or publish anything. To test another installed Playwright engine, pass `-- firefox` or `-- webkit` after the npm command.
- Before a public showing, check the actual room link on a second phone, landscape and portrait, sound through the venue speakers, and save/resume from the installed icon. An automated test cannot check these conditions.
