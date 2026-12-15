import {HEROES} from './presets.ts';
import {hash,random} from './seed.ts';
import {HERO_CLASSES,HERO_COLORS,type HeroClass,type PlayerSpec,type RoomPlayer} from './types.ts';

type Member=PlayerSpec&{heroId?:string};
const spareNames=['Clover','Wren','Moss','Bramble','Fern','Otto','Cricket','Rue','Juniper','Orla'];

/** Full names in camp and short names on the board must refer to the same hero and class. */
export function rosterHero(player:Pick<Member,'name'|'heroClass'>){
 const name=player.name.trim().toLowerCase();
 return HEROES.find(h=>h.profile.heroClass===player.heroClass&&(h.name.toLowerCase()===name||h.short.toLowerCase()===name));
}

/** New local and shared parties draw from the same roster. Keep the class the table requested
    even when both of that class's heroes are already playing. */
export function companion(players:readonly Member[],heroClass:HeroClass,id:string):Member{
 const names=new Set(players.map(p=>p.name.trim().toLowerCase()));
 const free=(name:string)=>!names.has(name.toLowerCase());
 const hero=HEROES.find(h=>h.profile.heroClass===heroClass&&free(h.short)&&free(h.name)&&!players.some(p=>p.heroId===h.id));
 const name=hero?.short??spareNames.find(free)??`Companion ${players.length}`;
 const color=HERO_COLORS.find(c=>!players.some(p=>p.color===c))??HERO_COLORS[players.length];
 return {id,name,heroClass,color,bot:true,...(hero?{heroId:hero.id}:{})};
}

// Active tabs check in at least every 15 seconds. Give delayed polls a little slack.
// The server alone decides whether a turn can be skipped.
export const HEARTBEAT_MS=15_000,OFFLINE_AFTER=45_000;
export type Presence='Online'|'Away'|'Offline'|'Bot'|'Unknown';
export function seatPresence(player:Pick<RoomPlayer,'bot'|'lastSeen'>,checkedAt?:number):Presence{
 if(player.bot)return 'Bot';
 if(checkedAt===undefined)return 'Unknown';
 const age=checkedAt-player.lastSeen;
 return age>=OFFLINE_AFTER?'Offline':age>=HEARTBEAT_MS+5_000?'Away':'Online';
}

/** A quick party complements the player's class. Keep the first companion a support. */
export function quickCompanions(seed:string,hero:HeroClass):HeroClass[]{
 const rng={rng:hash(seed)},classes=HERO_CLASSES.filter(c=>c!==hero);
 const pick=(pool:HeroClass[])=>pool[Math.floor(random(rng)*pool.length)];
 const first=pick(classes.filter(c=>c==='cleric'||c==='bard'||c==='druid'));
 const second=pick(classes.filter(c=>c!==first));
 return [first,second,pick(classes.filter(c=>c!==first&&c!==second))];
}

/** Seconds of inactivity before someone else can call for a timer. */
export const REMINDER_MS=60_000;
export const TURN_TIMERS=[0,30,60,90];
export const DEFAULT_TIMER=60;
