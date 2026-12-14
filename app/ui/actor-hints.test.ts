import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createGame} from '../../game/engine.ts';
import {DEFAULT_OPTIONS} from '../../game/types.ts';
import {HEROES} from '../../game/presets.ts';
import {actorEffects,actorHint,guardText} from './actor-hints.ts';
import {heroGestures,heroStance} from './hero-poses.ts';

function fixture(){
 const game=createGame([{id:'you',name:'Talen',heroClass:'ranger',color:'#abc',bot:false},{id:'pal',name:'Elowen',heroClass:'bard',color:'#cba',bot:true}],{...DEFAULT_OPTIONS,companions:1,rules:'simple'});
 const [hero,friend]=game.actors.filter(a=>!a.enemy);
 const foe=game.actors.find(a=>a.enemy)!;
 Object.assign(friend,{x:hero.x+1,y:hero.y,guarding:true});
 game.tactics=7;
 return {game,hero,friend,foe};
}

test('guard, cover and interception follow the chosen rules and distance',()=>{
 const {game,hero,friend}=fixture();
 assert.match(actorHint(game,friend),/Guarding.*lower die.*half damage.*\+2 armour/);
 hero.guardedBy=friend.id;
 assert.deepEqual(actorEffects(game,hero).map(e=>e.label),['Protected','Cover']);
 friend.x++;
 assert.deepEqual(actorEffects(game,hero),[]);
 game.options.rules='classic';
 assert.doesNotMatch(guardText(game),/half damage/);
 assert.doesNotMatch(guardText(game,true),/allies/);
 delete game.tactics;
 assert.doesNotMatch(guardText(game),/allies/);
});

test('effects, powers and intent stay meaningful for allies and enemies',()=>{
 const {game,hero,foe}=fixture();
 hero.inspired=true;
 assert.match(actorHint(game,hero),/Inspired.*higher/);
 assert.match(actorHint(game,hero),/Aimed shot · 2 uses left.*7 tiles/);
 Object.assign(foe,{rooted:true,exposed:true,intent:{kind:'strike',targetId:hero.id}});
 assert.match(actorHint(game,foe),/Rooted.*Cannot move[^]*Exposed.*3[^]*Next · Strikes Talen/);
 hero.hp=0;
 assert.deepEqual(actorEffects(game,hero).map(e=>e.label),['Down']);
 assert.doesNotMatch(actorHint(game,hero),/Aimed shot|Guarding/);
});

test('gestures follow committed actions once, including misses, support powers and victory',()=>{
 const {game,hero,friend,foe}=fixture();
 const before=structuredClone(game);
 game.events.push({id:++game.eventSequence,actorId:hero.id,kind:'roll',text:'miss',attack:{targetId:foe.id,action:'attack',hit:false,critical:false,damage:0}});
 friend.abilityUses--;friend.guarding=false;
 const snapshot=structuredClone(game);
 const actions=heroGestures(before,game);
 assert.equal(actions.find(g=>g.actorId===hero.id)?.kind,'attack');
 assert.equal(actions.find(g=>g.actorId===friend.id)?.kind,'power');
 assert.deepEqual(game,snapshot);
 assert.deepEqual(heroGestures(game,game),[]);
 assert.deepEqual(heroGestures(game,before),[]);
 game.status='victory';
 assert.ok(heroGestures(before,game).every(g=>g.kind==='celebrate'));
 game.scene++;
 assert.deepEqual(heroGestures(before,game),[]);
 hero.guarding=true;
 assert.equal(heroStance(hero,false),'guard');
 assert.equal(heroStance(hero,true),'step');
 hero.hp=0;
 assert.equal(heroStance(hero,true,actions[0]),'down');
});

test('each playable preset has the complete set of pose layers',()=>{
 for(const hero of HEROES){
  const art=readFileSync(new URL('../../public'+hero.art,import.meta.url),'utf8');
  for(const key of ['base','body','head','leg1','leg2','left','right']){
   assert.equal(art.split('id="'+key+'"').length,2,hero.name+' '+key);
  }
 }
});
