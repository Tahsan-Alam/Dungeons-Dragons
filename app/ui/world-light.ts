import type {GameState} from '../../game/types';
import {hash} from '../../game/seed.ts';

const hours=['Dawn','Morning','Noon','Afternoon','Dusk','Night'] as const;
const cues=[
 /\b(dawn|sunrise|daybreak|first light)\b/i,/\bmorning\b/i,/\b(noon|midday|daytime)\b/i,
 /\bafternoon\b/i,/\b(dusk|twilight|sunset|evening)\b/i,/\b(midnight|night|nightfall|moonlit|starlit)\b/i,
];
/** Presentation only. Explicit world cues take priority. Otherwise the same quest,
 * chapter and round always have the same light on every device and in replays. */
export function worldLight(game:Pick<GameState,'sceneName'|'scene'|'options'|'round'>){
 const story=game.options.creation?.story;
 for(const text of [game.sceneName,story?.timeline,story?.synopsis]){
  if(!text)continue;
  const matches=cues.flatMap((pattern,index)=>pattern.test(text)?[index]:[]);
  if(matches.length===1)return hours[matches[0]];
 }
 return hours[(hash(game.options.seed)+game.scene*2+Math.floor((game.round-1)/4))%hours.length];
}
