# Painted Realms · The system pipeline

Unzip the [video kit](../../public/system-pipeline/Painted-Realms-System.zip) and open **Present.html** in a browser. The five views work offline. Use the left and right arrows, click the picture to advance, or press 0–4 to jump to a view. Press H to hide the controls for recording. Escape brings them back.

All frames are 16∶9. Use the 4K PNGs for a full-screen shot and the 8K overview for close-ups. Each SVG has outlined lettering so the diagrams scale without installing fonts.

## One-minute walkthrough

**0 · [Overview](../../public/system-pipeline/00-System-Pipeline.svg) · 0–10 seconds**

Follow Pip across the top. A player picks a quest. The rules engine decides what happens, and the browser turns the result into pictures and sound.

**1 · [Setup](../../public/system-pipeline/01-Setup.svg) · 10–22 seconds**

Follow the two paths in the middle. Quick start runs in this browser. If I bring friends or choose the AI storyteller, a server runs the game. Both paths use the same rules.

**2 · [Turns](../../public/system-pipeline/02-Turns.svg) · 22–35 seconds**

Watch the gold cards. Say I attack a guardian. The engine checks whose turn it is and whether I can reach the target. Then it rolls the dice and the board shows the result.

**3 · [Rooms](../../public/system-pipeline/03-Rooms.svg) · 35–48 seconds**

Follow the arrows back from the database. My browser sends the move. The server checks my seat and saves the turn. Everyone else checks for updates, so we all see the same outcome.

**4 · [Saves](../../public/system-pipeline/04-Saves.svg) · 48–60 seconds**

Compare the two rows. Resume takes me straight back to the current turn. Replay starts at the opening board and runs the recorded moves again, leaving the live adventure untouched.

## Where to look in the project

- `app/ui/QuestSetup.tsx` and `app/ui/useSession.ts` choose built-in solo or a server room. Optional AI can draft content for review.
- `game/engine.ts` creates the first board from the adventure settings and seed. It validates actions, rolls dice, runs companion and enemy turns, and checks objectives.
- `server/rooms.ts` handles room commands. The browser sends the action, room version and a request ID with its seat credential. The server checks the version before committing a change to Cloudflare D1.
- `app/ui/GameApp.tsx` presents the board and game events. Switching between the 2.5D scene and the tactical map changes the camera. The underlying game stays the same.
- `game/library.ts` stores browser records in IndexedDB. For an online game the browser saves its seat and a local copy, while D1 holds the shared game.
- `game/replay.ts` rebuilds frames from a starting state and accepted commands, including saved narration. It can recreate bot turns without asking an AI service for new content.
