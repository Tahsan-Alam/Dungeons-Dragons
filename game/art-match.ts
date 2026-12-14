import {hash} from './seed.ts';
import type {AssetKind,LibraryAsset} from './world-art.ts';
import {parseWorldTheme,type WorldTheme} from './world-theme.ts';

/** Unlike search tags, a visual description needs its counts, negations,
 * modifiers and word order. Only fold wording with the same visual meaning. */
export function artPhrase(text:string){
 return text.normalize('NFKC').toLowerCase()
  .replace(/([a-z])-(?=[a-z])/g,'$1 ')
  .replace(/\b(?:the|an|a)\b/g,' ')
  .replace(/\s+/g,' ').trim().replace(/[.!?]+$/,'')
  .replace(/\b(col|harb)our(s?)\b/g,'$1or$2')
  .replace(/\bgrey\b/g,'gray')
  .replace(/\bmade from\b/g,'made of')
  .replace(/\bfrosting\b/g,'icing')
  .replace(/\bswirled\b/g,'swirl')
  .replace(/\bpeppermint swirl\b/g,'swirl peppermint')
  .replace(/\bcandy cane (trees?)\b/g,'peppermint $1')
  .replace(/\blollipop on (?=(?:candy cane )?(?:stem|stick)\b)/g,'lollipop with ')
  .replace(/\b(peppermint trees?|candy canes?) with stripes\b/g,'striped $1');
}

type ArtRole=AssetKind|'sheet';
/** Keep in step with worldSheetPrompt, worldScenePrompt and worldCreaturePrompt.
 * A new chest matters to the sheet only. A change to a wall also matters to
 * the landscape. A creature depends on the theme and palette, never its props. */
export function artThemeKey(kind:ArtRole,theme?:WorldTheme){
 if(!theme)return kind;
 const {name,motif,ground,water,accent,highlight,tree,wall,rock,chest}=theme;
 const props=kind==='creature'?[]:kind==='scene'?[tree,wall,rock]:[tree,wall,rock,chest];
 return JSON.stringify([kind,name.trim().toLowerCase(),motif,ground.toLowerCase(),water.toLowerCase(),
  accent.toLowerCase(),highlight.toLowerCase(),...props.map(artPhrase)]);
}

export const SHEET_TAG='sheet:2x2-v1';
export function isSheetAsset(asset:Pick<LibraryAsset,'kind'|'tags'>){
 return asset.kind==='scene'&&asset.tags.includes(SHEET_TAG);
}

/** The original full recipe is retained in older rows, even when their
 * subject field was truncated. Don't trust arbitrary tag payloads. */
export function libraryTheme(asset:Pick<LibraryAsset,'tags'>):WorldTheme|undefined{
 const tag=asset.tags.find(t=>t.startsWith('theme:'));
 if(!tag)return;
 try{
  const fields:unknown=JSON.parse(tag.slice(6));
  if(!Array.isArray(fields)||fields.length!==10)return;
  const [name,motif,ground,water,accent,highlight,tree,wall,rock,chest]=fields;
  return parseWorldTheme({name,motif,ground,water,accent,highlight,tree,wall,rock,chest})??undefined;
 }catch{return;}
}

/** Reject malformed or unknown sheet versions instead of treating them as
 * scenes. A broken theme tag must never turn a painting into plain art. */
export function compatibleArt(assets:LibraryAsset[],theme?:WorldTheme){
 const keys={sheet:artThemeKey('sheet',theme),scene:artThemeKey('scene',theme),creature:artThemeKey('creature',theme)};
 const matches:Record<ArtRole,LibraryAsset[]>={sheet:[],scene:[],creature:[]};
 // The same recipe can appear on many paintings. Parse it once per role.
 const checked=new Map<string,boolean>();
 for(const asset of assets){
  const sheetTags=asset.tags.filter(tag=>tag.startsWith('sheet:'));
  if(sheetTags.length&&(sheetTags.length!==1||!theme||!isSheetAsset(asset)))continue;
  const role=sheetTags.length?'sheet':asset.kind;
  const themed=asset.tags.filter(tag=>tag.startsWith('theme:'));
  if(themed.length!==(theme?1:0))continue;
  if(theme){
   const key=role+themed[0];
   if(!checked.has(key))checked.set(key,artThemeKey(role,libraryTheme(asset))===keys[role]);
   if(!checked.get(key))continue;
  }
  matches[role].push(asset);
 }
 return matches;
}

/** Vary only equally good matches. A saved painting has a fixed ID. For a
 * fresh adventure the seed breaks ties independently of database row order. */
export function chooseVariant(assets:LibraryAsset[],seed:string,score:(asset:LibraryAsset)=>number|undefined):LibraryAsset|undefined{
 let high=-Infinity;
 const tied:LibraryAsset[]=[];
 for(const asset of assets){
  const value=score(asset);
  if(value===undefined||value<high)continue;
  if(value>high){high=value;tied.length=0;}
  tied.push(asset);
 }
 if(tied.length<2)return tied[0];
 // Give fresh versions room to catch up. Never sacrifice a closer fit for novelty.
 const fewest=Math.min(...tied.map(asset=>asset.useCount??0));
 const pool=tied.filter(asset=>(asset.useCount??0)<=fewest+1).sort((a,b)=>a.id.localeCompare(b.id));
 const n=hash(seed);
 return pool[((n^(n>>>16))>>>0)%pool.length];
}
