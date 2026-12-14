import type {StoryBlueprint} from './creation.ts';
import {isWorldColor} from './world-color.ts';

/** The art director supplies materials, not drawing code or game rules. The
 * motif selects a local silhouette family while the subject can be anything. */
const motifs=['candy','reef','tech','haunted','toys','crystal','wild'] as const;
type Motif=typeof motifs[number];
export interface WorldTheme {
 name:string; motif:Motif;
 ground:string; water:string; accent:string; highlight:string;
 tree:string; wall:string; rock:string; chest:string;
}
const assets=['tree','wall','rock','chest'] as const;
const colors=['ground','water','accent','highlight'] as const;
const hex='^#[0-9a-fA-F]{6}$';
const isHex=new RegExp(hex);
const color={type:'string',pattern:hex};
const text=(max:number)=>({type:'string',pattern:'^[^<>\\u0000-\\u001f\\u007f]{1,'+max+'}$'});
const prop=text(80);
const properties={name:text(40),motif:{type:'string',enum:motifs},ground:color,water:color,accent:color,highlight:color,tree:prop,wall:prop,rock:prop,chest:prop};
export const worldThemeSchema={type:'object',properties,required:Object.keys(properties),additionalProperties:false};

// Keep the board darker than its pieces, even when a model returns four
// near-white paints. Preserve the proposed hue and use only opaque HEX.
function shade(value:string,min:number,max:number){
 const rgb=[1,3,5].map(i=>parseInt(value.slice(i,i+2),16));
 const y=(rgb[0]*299+rgb[1]*587+rgb[2]*114)/1000;
 if(y>=min&&y<=max)return value;
 const blend=y<min?(min-y)/(255-y):(y-max)/y;
 return '#'+rgb.map(c=>Math.round(c*(1-blend)+(y<min?255:0)*blend).toString(16).padStart(2,'0')).join('');
}

export function parseWorldTheme(value:unknown):WorldTheme|null{
 if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).length!==worldThemeSchema.required.length)return null;
 const v=value as WorldTheme;
 const line=(s:string,max:number)=>typeof s==='string'&&s.trim().length>0&&s.length<=max&&!/[<>\u0000-\u001f\u007f]/.test(s);
 if(!worldThemeSchema.required.every(key=>Object.hasOwn(v,key))||!motifs.includes(v.motif)||!line(v.name,40)
   ||!assets.every(key=>line(v[key],80))||!colors.every(key=>typeof v[key]==='string'&&isHex.test(v[key])))return null;
 return {...v,ground:shade(v.ground,34,86),water:shade(v.water,62,134),accent:shade(v.accent,135,210),highlight:shade(v.highlight,188,255)};
}

/** Also usable when the player opts out of image generation. */
const looks:Record<Motif,WorldTheme>={
 candy:{name:'Candy',motif:'candy',ground:'#603956',water:'#bd6b3d',accent:'#ff7299',highlight:'#fff0ca',
  tree:'swirled peppermint lollipop on a candy cane stem',wall:'chocolate block with dripping strawberry icing',rock:'cluster of sugared gumdrops',chest:'ribboned candy box with a peppermint clasp'},
 reef:{name:'Underwater',motif:'reef',ground:'#164659',water:'#16768a',accent:'#fc8c75',highlight:'#99f3d9',
  tree:'branching fan coral',wall:'stacked nacre shells and barnacles',rock:'coral-encrusted reef stone',chest:'giant scallop coffer with pearl clasp'},
 tech:{name:'Futuristic',motif:'tech',ground:'#27304e',water:'#324c89',accent:'#37d9f4',highlight:'#fee57d',
  tree:'slender neon antenna spire',wall:'modular alloy barrier with light strips',rock:'scrap metal battery cluster',chest:'illuminated circuit-lock case'},
 haunted:{name:'Haunted',motif:'haunted',ground:'#392c4e',water:'#4f4375',accent:'#ffa158',highlight:'#c4f4bc',
  tree:'twisted leafless tree with ghost lights',wall:'misty iron cemetery fence',rock:'weathered crooked headstone',chest:'cursed coffer with a spectral lock'},
 toys:{name:'Toys',motif:'toys',ground:'#374268',water:'#397bb1',accent:'#ff6d63',highlight:'#ffe678',
  tree:'wind-up pinwheel on a wooden spool',wall:'stacked painted toy blocks',rock:'pile of wooden tops',chest:'toy box with a wind-up key'},
 crystal:{name:'Crystal',motif:'crystal',ground:'#353459',water:'#465795',accent:'#c17ee7',highlight:'#9ff1fa',
  tree:'branching amethyst spires',wall:'faceted quartz rampart',rock:'cluster of translucent gems',chest:'cut geode coffer with crystal clasp'},
 wild:{name:'Overgrown',motif:'wild',ground:'#23443d',water:'#257588',accent:'#e8a454',highlight:'#e6f5b8',
  tree:'towering curled frond',wall:'braided living roots',rock:'giant seed pod',chest:'flower bud coffer bound in vines'},
};

// These cues are a fallback for fixtures and past saves. Live proposals
// describe their own shapes, materials and palette through worldThemeSchema.
const cues:Record<Motif,RegExp>={
 candy:/\b(?:candy(?:land)?|candies|peppermint|gumdrops?|lollipops?|chocolate|gingerbread|confectionery|sweets|sugarcane)\b/i,
 reef:/\b(?:underwater|undersea|subaquatic|coral|deep sea|submerged)\b/i,
 tech:/\b(?:futuristic|cyberpunk|sci fi|science fiction|robotic|high tech|neon)\b/i,
 haunted:/\b(?:haunted|spooky|halloween|ghostly|gothic)\b/i,
 toys:/\b(?:toys?|toyland|dolls?|dollhouse)\b/i,
 crystal:/\b(?:crystals?|gemstones?|crystalline|geode|amethyst)\b/i,
 wild:/\b(?:overgrown|botanical|floral|mushrooms?|fungal)\b/i,
};
const setting=/^(?:(?:themed|inspired|based|style) )?(?:world|land|kingdom|setting|realm|city|civilization|planet|universe|landscape|environment|theme|assets|scenery|wonderland|island|forest|board)\b/;
const worldBefore=/\b(?:(?:world|realm|everything|landscape|assets|setting|theme|board) |(?:make|turn|set) it )(?:(?:an?|the|entirely|all|purely|completely|should be|is|to be|of|out of|made (?:out )?of|made from|full of|be|into|themed around|inspired by|based on) ){0,6}$/;
const negative=/\b(?:no|not|never|avoid|without|don't|don’t|isn't|isn’t|remove|stop|instead of)\b/;
export const resetsTheme=(brief:string)=>/\b(?:reset|remove|clear|drop|restore|default|normal|original)\s+(?:(?:the|world|visual|art|board)\s+)*(?:theme|theming|scenery|assets|visuals)\b/i.test(brief);

/** A material without a dedicated motif still gives the painter a coherent
 * brief when the story came from a fixture. Live art direction takes priority. */
function materialTheme(words:string){
 const subject=/\b([a-z]{3,24}) themed(?: (?:world|realm|environment|assets|board)\b|$)/.exec(words)?.[1]
  ??/\b(?:world|realm|everything|landscape|assets) (?:is |are |to be |entirely |all |completely )*made (?:of|from) ([a-z]{3,24})(?:$| and | with )/.exec(words)?.[1];
 if(!subject||isWorldColor(subject)||/^(?:grey|golden|the|themed|all|new|more|less|very|not|another|different|also)$/.test(subject))return;
 const name=subject[0].toUpperCase()+subject.slice(1);
 return {...looks.wild,name,tree:'branching '+subject+' tree',wall:'wall built of '+subject,
  rock:'cluster of '+subject,chest:subject+' treasure box with a bright clasp'};
}

function requestedTheme(brief:string){
 let wanted:WorldTheme|undefined;
 for(const sentence of brief.toLowerCase().split(/[.,;!?\n]|\bbut\b/)){
  const words=sentence.split(negative)[0].replace(/[-\s]+/g,' ').trim();
  if(!words)continue;
  if(/\bhaunted toy (?:store|shop|factory)\b/.test(words)){
   wanted={...looks.toys,name:'Haunted toys',ground:looks.haunted.ground,highlight:looks.haunted.highlight,
    tree:'haunted wind-up pinwheel with a ghost face',rock:'abandoned rag doll',chest:'spooky wind-up jack-in-the-box'};
   continue;
  }
  for(const motif of motifs){
   const match=cues[motif].exec(words);
   if(!match)continue;
   const before=words.slice(0,match.index),after=words.slice(match.index+match[0].length).trim();
   if(setting.test(after)||/^(?:themed|inspired|based)(?:$| with | and )/.test(after)
     ||worldBefore.test(before)&&/^(?:$|with |and |everywhere)/.test(after)||!before&&!after){
    wanted=looks[motif];break;
   }
  }
 }
 return wanted;
}

/** Old saves had no plan. Only infer one from an explicit world direction
 * or matching clues in both the geography and the prose, never one prop. */
export function themeForStory(story?:StoryBlueprint):WorldTheme|undefined{
 if(!story||story.defaultScenery)return;
 if(story.visualTheme)return parseWorldTheme(story.visualTheme)??undefined;
 const places=[story.title,story.world,...(story.locations??[])].filter(Boolean);
 const prose=[story.landscape,story.synopsis].join(' ');
 const motif=motifs.find(m=>places.some(p=>cues[m].test(p))&&
  (cues[m].test(prose)||new Set(places.filter(p=>cues[m].test(p))).size>1));
 if(motif)return looks[motif];
 if(places.some(p=>/\b(?:candyland|(?:candy|peppermint|lollipop|gumdrop|chocolate|gingerbread) (?:fen|plains|valley|marsh|isles|wastes|mountains))\b/i.test(p)))return looks.candy;
 return requestedTheme(story.world??'')??requestedTheme(prose);
}

/** A local description must not replace an entire established style. */
export function chooseWorldTheme(brief:string,proposed?:WorldTheme,previous?:StoryBlueprint|null):WorldTheme|undefined{
 const wanted=requestedTheme(brief);
 if(wanted&&proposed?.motif!==wanted.motif){
  // A matching custom recipe can use the wrong fallback family. Keep the
  // requested details, e.g. chocolate trees, when correcting the silhouettes.
  if(proposed&&cues[wanted.motif].test([proposed.name,...assets.map(key=>proposed[key])].join(' ')))return {...proposed,motif:wanted.motif};
  return {...wanted};
 }
 if(previous&&!wanted&&!/\b(?:theme|themed|art|assets|scenery|environment|materials?|buildings?|trees?|rocks?|chests?|walls?|landscape|ground|water|palette|visuals?|world|realm|everything|setting|planet|city|universe|reimagine|turn it into|set it in)\b/i.test(brief))return themeForStory(previous);
 if(!proposed&&!negative.test(brief.toLowerCase())){
  const generic=materialTheme(brief.toLowerCase().replace(/[-\s]+/g,' ').replace(/[.?!]+$/,'').trim());
  if(generic)return generic;
 }
 return proposed??(previous?themeForStory(previous):undefined);
}
