/** Only drawing choices travel to the board. Appearance notes stay in the editor. */
export const PRESENTATIONS=['masculine','any','feminine'] as const;
export type Presentation=typeof PRESENTATIONS[number];
export const HAIR_STYLES=['short','swept','bob','long','bun','curly','ponytail','braids','spiky','shaved'] as const;
const hairColors=['black','brown','red','blond','silver','white','blue','green','purple','pink'] as const;
type Tint=typeof hairColors[number];
export interface Drawing {
 seed:number;style:Presentation;
 hair?:typeof HAIR_STYLES[number];tint?:Tint;skin?:'light'|'medium'|'dark';
 glasses?:boolean;freckles?:boolean;beard?:boolean;
}
export const validSeed=(n:unknown):n is number=>typeof n==='number'&&Number.isInteger(n)&&n>=0&&n<=0xffffffff;
export const validPresentation=(p:unknown):p is Presentation=>PRESENTATIONS.some(v=>v===p);
export function isDrawing(value:unknown):value is Drawing{
 if(!value||typeof value!=='object'||Array.isArray(value))return false;
 const v=value as Drawing;
 return validSeed(v.seed)&&validPresentation(v.style)&&Object.entries(v).every(([key,val])=>{
  switch(key){
   case 'seed':case 'style':return true;
   case 'hair':return HAIR_STYLES.includes(val);
   case 'tint':return hairColors.includes(val);
   case 'skin':return ['light','medium','dark'].includes(val);
   case 'glasses':case 'freckles':case 'beard':return typeof val==='boolean';
   default:return false;
  }
 });
}

/** A small vocabulary for the existing illustrations. Never infer presentation from a name. */
export function drawingFor({lookSeed=0,presentation='any',paintDescription=''}:{lookSeed?:number;presentation?:Presentation;paintDescription?:string}):Drawing{
 const text=paintDescription.toLowerCase();
 const masculine=/\b(?:masculine|male|man|boy|gentleman)\b/.test(text);
 const feminine=/\b(?:feminine|female|woman|girl|lady)\b/.test(text);
 const style=presentation!=='any'||masculine===feminine?presentation:masculine?'masculine':'feminine';
 const look:Drawing={seed:lookSeed,style};
 if(/\b(?:bald|shaved)\b/.test(text))look.hair='shaved';
 else if(/\b(?:braids?|braided|plaits?)\b/.test(text))look.hair='braids';
 else if(/\b(?:curls?|curly)\b/.test(text))look.hair='curly';
 else if(/\b(?:ponytail|bob|bun|spiky|swept)\b/.test(text))look.hair=HAIR_STYLES.find(key=>text.split(/\W+/).includes(key));
 else if(/\b(?:long|short)\b[^,.]{0,18}\bhair\b/.test(text))look.hair=/\blong\b/.test(text)?'long':'short';
 const color=text.match(/\b(black|brown|red|ginger|auburn|blonde?|silver|grey|gray|white|blue|green|purple|pink)(?:[- ](?:curly|braided|long|short|wavy))?[- ](?:hair(?:ed)?|braids?|curls?|locks|ponytail|bob|bun)\b/)?.[1];
 if(color)look.tint=hairColors.find(key=>key===color)??(color==='ginger'||color==='auburn'?'red':color==='blonde'?'blond':'silver');
 if(/\b(?:dark|deep brown|brown|dark brown)[ -]skin(?:ned)?\b/.test(text))look.skin='dark';
 else if(/\b(?:fair|light|pale)[ -]skin(?:ned)?\b/.test(text))look.skin='light';
 else if(/\b(?:tan|tanned|medium|olive)[ -]skin(?:ned)?\b/.test(text))look.skin='medium';
 if(/\b(glasses|spectacles)\b/.test(text))look.glasses=!/\b(?:no|without) (?:glasses|spectacles)\b/.test(text);
 if(/\bfreckle[sd]?\b/.test(text))look.freckles=!/\b(?:no|without) freckles\b/.test(text);
 if(/\b(beard(?:ed)?|clean[- ]shaven|beardless)\b/.test(text))look.beard=!/\b(clean[- ]shaven|beardless|(?:no|without) (?:a )?beard)\b/.test(text);
 return look;
}
