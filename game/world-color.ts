/** Only a whole-world direction changes the palette. A single pink tower, a
 * pink creature or a colour in a generated place name is local to that art. */
const colors=['pink','red','orange','yellow','gold','green','teal','blue','purple','violet','lavender','magenta','cyan','black','white','gray'] as const;
export type WorldColor=typeof colors[number];
export const isWorldColor=(value:unknown):value is WorldColor=>colors.some(color=>color===value);

const colorWord='('+[...colors,'grey','golden'].join('|')+')';
const scope='(?:world|realm|landscape|environment|planet|universe|kingdom|setting|everything|palette)';
const shade='(?:(?:entirely|completely|totally|mostly|all|100%|(?:in )?shades of|bright|neon|pastel|hot|light|dark|deep|baby|bubblegum) ){0,4}';
const mixed=new RegExp('\\b'+colorWord+' (?:and|or) '+shade+colorWord+'\\b');
const direction=new RegExp(
 '\\b'+scope+' (?:(?:should be|has to be|needs to be|is|be|into|to|to be|look|looks|painted|colored|coloured) )?'+shade+colorWord+'\\b'+
 '|\\b'+colorWord+' (?:themed )?'+scope+'\\b'+
 '|\\b'+colorWord+' everywhere\\b'+
 '|^(?:all|entirely|completely) '+shade+colorWord+'$','g');

export function worldColor(brief:string):WorldColor|undefined{
 let result:WorldColor|undefined;
 for(const clause of brief.toLowerCase().split(/[.,;!?\n]|\b(?:but|instead|then|and (?=make|paint|turn))\b/)){
  const words=clause.trim().replace(/[-\s]+/g,' ');
  if(mixed.test(words))continue;
  for(const match of words.matchAll(direction)){
   if(/\b(?:no|not|never|avoid|without|don't|don’t|isn't|isn’t)\b/.test(words.slice(0,match.index)))continue;
   const name=match.slice(1).find(Boolean);
   const color=name==='grey'?'gray':name==='golden'?'gold':name;
   if(isWorldColor(color))result=color;
  }
 }
 return result;
}
