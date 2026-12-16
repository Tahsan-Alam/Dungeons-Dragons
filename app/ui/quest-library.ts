import type {SavedAdventure,SavedHero} from '../../game/library.ts';
import {HERO_COLORS} from '../../game/types.ts';

// Seat identity wins even when two people gave their heroes the same name.
export function questParty(g:SavedAdventure):SavedHero[]{
 const party=g.party??[];
 const me=party.find(p=>p.you)??party.find(p=>!p.bot&&p.name===g.heroName&&p.heroClass===g.heroClass)
  ??{name:g.heroName,heroClass:g.heroClass,color:HERO_COLORS[0],bot:false,you:true};
 const others=party.filter(p=>p!==me).sort((a,b)=>Number(a.bot)-Number(b.bot));
 return [me,...others];
}

export const shelves=['In progress','Finished','Archived'] as const;
export type Shelf=typeof shelves[number];
export type Refinement='all'|'pinned'|'turn';

export function shelfFor(g:SavedAdventure):Shelf|'Unavailable'{
 if(g.archived)return 'Archived';
 if(g.status==='unavailable')return 'Unavailable';
 if(g.status==='victory'||g.status==='defeat')return 'Finished';
 return 'In progress';
}

export function questName(g:SavedAdventure){
 return g.taleTitle&&g.title.startsWith(g.heroName+' · ')?g.taleTitle:g.title;
}

export function questStatus(g:SavedAdventure){
 if(g.status==='unavailable')return 'Party unavailable';
 if(g.status==='lobby')return 'Party camp';
 if(g.status==='victory')return 'Victory';
 if(g.status==='defeat')return 'Defeat';
 if(g.kind==='solo')return 'Solo';
 if(g.yourTurn)return 'Your turn';
 return g.turnOf?g.turnOf+'’s turn':'Waiting';
}

const roman=['I','II','III','IV','V','VI','VII','VIII','IX','X'];
export function chapter(g:SavedAdventure,short=false){
 if(g.status==='lobby')return 'Gathering players';
 if(g.status==='unavailable')return 'Last saved state';
 const total=g.chapters;
 return (short?'Ch. ':'Chapter ')+(roman[g.scene]??g.scene+1)+(total?(short?' / ':' of ')+(roman[total-1]??total):'');
}

// One ordered collection powers the first row, filters and cross-shelf search.
export function questLibrary(games:SavedAdventure[]){
 const sorted=games.slice().sort((a,b)=>Number(b.pinned)-Number(a.pinned)||b.updatedAt-a.updatedAt);
 const groups:Record<Shelf|'Unavailable',SavedAdventure[]>={'In progress':[],Finished:[],Archived:[],Unavailable:[]};
 for(const g of sorted)groups[shelfFor(g)].push(g);
 return {sorted,groups};
}

export function matchingQuests(library:ReturnType<typeof questLibrary>,shelf:Shelf,refine:Refinement,search:string|null){
 if(search!==null){
  const query=search.toLowerCase().trim();
  return library.sorted.filter(g=>[questName(g),g.title,g.heroName,g.taleTitle,g.roomCode,...(g.party??[]).map(p=>p.name)].join(' ').toLowerCase().includes(query));
 }
 const list=library.groups[shelf];
 if(refine==='pinned')return list.filter(g=>g.pinned);
 if(refine==='turn')return list.filter(g=>g.status==='playing'&&g.kind==='online'&&g.yourTurn);
 return list;
}
