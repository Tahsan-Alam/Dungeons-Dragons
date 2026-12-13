import {test} from 'node:test';
import assert from 'node:assert/strict';
import {companion,rosterHero,seatPresence,quickCompanions} from './party.ts';
import {createGame} from './engine.ts';
import {GAME_MASTERS,HEROES,TALES} from './presets.ts';
import {DEFAULT_OPTIONS,HERO_COLORS,type PlayerSpec} from './types.ts';
import {newReplay,reconstructReplay} from './replay.ts';

const owner:PlayerSpec={id:'owner',name:'Talen Ashby',heroClass:'ranger',color:HERO_COLORS[3],bot:false};
test('full names, short names and guest aliases reserve roster slots even in a ten-seat party',()=>{
 const party=[owner];
 for(let i=0;i<9;i++)party.push(companion(party,'ranger',String(i)));
 assert.equal(party[1].name,'Mira');
 assert.equal(rosterHero(party[1])?.id,'mira');
 assert.equal(new Set(party.map(p=>p.name)).size,10);
 assert.equal(new Set(party.map(p=>p.color)).size,10);
 assert.ok(party.every(p=>p.heroClass==='ranger'));
 assert.equal(companion([{...owner,name:'  TaLeN '}],'ranger','a').heroId,'mira');
 assert.equal(companion([{...owner,name:'Star',heroId:'talen'}],'ranger','b').heroId,'mira');
 assert.equal(rosterHero({...owner,heroClass:'rogue'}),undefined);
});

test('the host, a guest and both kinds of companions have their own stories across replay',()=>{
 const hero={...HEROES[0].profile,name:'Rowan',personality:['Loyal'],background:'I was the last keeper of an ivory bell.'};
 const creation={hero,narrator:GAME_MASTERS[0].profile,story:TALES[0].story};
 const party=[{...owner,heroClass:hero.heroClass,name:hero.name}, {...owner,id:'guest'}];
 for(let i=0;i<2;i++)party.push(companion(party,'ranger',String(i)));
 const initial=createGame(party,{...DEFAULT_OPTIONS,creation,characterPrompt:hero.background});
 const characters=initial.story!.campaign.characters;
 assert.ok(characters[0].personality.includes(hero.background));
 assert.ok(characters[1].personality.includes(rosterHero(party[1])!.intro));
 assert.ok(characters[2].personality.includes(rosterHero(party[2])!.intro));
 assert.ok(!characters.slice(1).some(c=>c.personality.includes(hero.background)));
 assert.ok(characters.every(c=>c.personality.length<=160));
 assert.equal(new Set(characters.map(c=>c.personality)).size,4);
 assert.deepEqual(reconstructReplay(newReplay(initial))[0].story?.campaign.characters,characters);
});

test('presence follows server time, with separate away and skip thresholds',()=>{
 const p={bot:false,lastSeen:100_000};
 assert.equal(seatPresence(p),'Unknown');
 assert.equal(seatPresence(p,119_999),'Online');
 assert.equal(seatPresence(p,120_000),'Away');
 assert.equal(seatPresence(p,144_999),'Away');
 assert.equal(seatPresence(p,145_000),'Offline');
 assert.equal(seatPresence({...p,bot:true},190_000),'Bot');
});

test('quick parties vary by seed, include support and keep different classes',()=>{
 const parties=new Set<string>();
 for(let i=1;i<=20;i++){
  const seed='quick-'+i,party=quickCompanions(seed,'cleric');
  assert.deepEqual(party,quickCompanions(seed,'cleric'));
  assert.equal(new Set(['cleric',...party]).size,4);
  assert.ok(['druid','bard'].includes(party[0]));
  parties.add(party.join());
 }
 assert.ok(parties.size>1);
});
