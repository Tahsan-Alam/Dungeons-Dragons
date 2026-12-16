import {characterName,nameAfterCue} from './creator-rolls.ts';
import {hash} from './seed.ts';

const given=['Tamsin','Rook','Wynn','Odalys','Bram','Sorrel','Iris','Orin','Juniper','Ash','Elowen','Kit','Venn','Remy','Mira','Caspian','Linden','Arden','Nell','Corin'];
const families=['Farrow','Vale','Bell','Quill','Thorn','Finch','Wayfarer','Hawthorn','Wren','Goodwin','Fairweather','Lark','Briar','Aster','Fable','Kestrel'];
const themes:[RegExp,string[]][]=[
 [/\b(?:sea|ocean|water|river|rain|tide|sail|pirate|wave|coast|mermaid|pearl)\w*/i,['Saltwind','Tidewell','Reef','Rainwater']],
 [/\b(?:snow|winter|ice|icy|frost|glacier)\w*/i,['Frost','Wintermere','Snowfall']],
 [/\b(?:fire|flame|ember|dragon|lava|burn|phoenix)\w*/i,['Cinder','Emberfall','Ashenwing']],
 [/\b(?:forest|wood|tree|leaf|leaves|moss|green|druid|garden|plant|ivy|vine)\w*/i,['Oakheart','Greenbriar','Fernwood']],
 [/\b(?:moon|night|star|sky|cosmic|astral|constellation|celestial)\w*/i,['Starglass','Moonvale','Nightfall']],
 [/\b(?:ghost|shadow|haunt|death|undead|bone|dark|skull|necroman)\w*/i,['Hollow','Shade','Graves']],
 [/\b(?:storm|thunder|lightning|wind|cloud)\w*/i,['Gale','Stormbell','Thunderwing']],
 [/\b(?:book|scholar|scribe|story|stories|ink|librar|wizard|mage|wise)\w*/i,['Inkwood','Quill','Spellwright']],
 [/\b(?:jester|clown|funny|prank|playful|music|sing|bard|song)\w*/i,['Bells','Lyre','Merrysong']],
 [/\b(?:forge|smith|iron|steel|stone|knight|mountain)\w*/i,['Stonehand','Ironwood','Flint']],
 [/\b(?:gold|sun|light|bright|yellow|dawn)\w*/i,['Goldleaf','Dawn','Suncrest']],
 [/\b(?:silver|grey|gray|white|pale)\w*/i,['Silvermist','Whitethorn','Greyvale']],
];

// Suggestions are local and never advance the campaign's replay seed.
export function suggestName(previous='',description='',limit=24){
 const brief=description.trim();
 const label=/^name\s*:\s*(.+)$/im.exec(brief);
 const explicit=label?nameAfterCue(label[1]):brief.split(/\r?\n/).map(characterName).find(Boolean);
 if(explicit&&explicit.length<=limit&&!/[\r\n\t]/.test(explicit))return explicit;
 const matches=brief?themes.filter(([pattern])=>pattern.test(brief)).flatMap(([,names])=>names):[];
 const surnames=matches.length?matches:families;
 // Give each brief a distinct pool, even when it doesn't match a theme.
 const start=brief?hash(brief):0;
 const pool=brief?6:given.length;
 const count=pool*surnames.length;
 const name=(i:number)=>given[(start+i%pool)%given.length]+' '+surnames[Math.floor(i/pool)];
 const pick=Math.floor(Math.random()*count);
 return name(pick)===previous?name((pick+1)%count):name(pick);
}
