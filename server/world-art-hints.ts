import {artWords,artThemeKey,isSheetAsset,libraryTheme,type LibraryAsset} from '../game/world-art.ts';
import {chooseWorldTheme,type WorldTheme} from '../game/world-theme.ts';

// The catalog is shared. Never send another player's text, names, image IDs
// or arbitrary tags to a model. Generic labels come from this fixed vocabulary.
const vocabulary=artWords('dawn moon night village tower reef island forest tree river cave sea castle lake mountain desert bridge stone wooden glass crystal candy sugar peppermint lollipop chocolate caramel gumdrop icing chest lantern autumn snow ice summer rain swamp harbor harbour ship cloud floating sky underwater coral shell clockwork robot metal circuit neon haunted ghost spooky toy block doll garden flower vine leaf fire water light shadow dragon wolf imp bird crab owl cat fox bat knight slime spirit moth jelly giant golem serpent flying winged golden silver');
export interface ArtHints {scenery?:WorldTheme;examples:string[]}
export function catalogHints(brief:string,library:LibraryAsset[],existing?:WorldTheme):ArtHints|undefined{
 const theme=existing??chooseWorldTheme(brief);
 const requested=new Set(artWords(brief));
 const examples=new Set<string>();
 let scenery:WorldTheme|undefined;
 for(const row of library){
  const candidate=libraryTheme(row);
  if(isSheetAsset(row)){
   // Only echo a locally authored recipe or the current player's own plan.
   if(theme&&candidate&&artThemeKey('sheet',candidate)===artThemeKey('sheet',theme))scenery=theme;
   continue;
  }
  if(candidate&&candidate.motif!==theme?.motif)continue;
  const tags=vocabulary.filter(term=>row.tags.includes(term));
  if(tags.length<2||!tags.some(term=>requested.has(term)))continue;
  if(examples.size<3)examples.add(row.kind+' · '+tags.slice(0,5).join(', '));
 }
 return scenery||examples.size?{scenery,examples:[...examples]}:undefined;
}

/** Suggestions are optional. Drop them before exceeding the existing request
 * size budget, never truncate the player's own instructions or draft. */
export function withArtHints(payload:{input:string},hints:ArtHints,limit:number){
 const inventory={...hints,usage:'Optional artwork for gaps only. Reuse matching material descriptions when appropriate. Preserve all player requests and vary the world.'};
 const input=JSON.stringify({...JSON.parse(payload.input),availableArt:inventory});
 if(new TextEncoder().encode(JSON.stringify({...payload,input})).length<=limit)payload.input=input;
}
