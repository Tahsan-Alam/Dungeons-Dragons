import assert from 'node:assert/strict';
import test from 'node:test';
import {applyAction,createGame,runBots} from './engine.ts';
import {currentRoom,installChapterStructure,passagesFor} from './structure-board.ts';
import {guidanceFixture,suggestTurn} from './guidance.ts';
import {DEFAULT_OPTIONS,HERO_CLASSES,HERO_COLORS,type Biome,type HeroClass} from './types.ts';

const hero=(heroClass:HeroClass)=>({id:'you',name:'Ren',heroClass,bot:false,color:HERO_COLORS[0]});

test('a next step is legal on the current board and never rolls dice or mutates the encounter',()=>{
 let steps=0;
 for(const heroClass of HERO_CLASSES)for(const biome of ['woodland','ruins','coast'] as Biome[]){
  for(const rules of ['simple','classic'] as const){
   const options={...DEFAULT_OPTIONS,biome,rules,seed:`advice-${heroClass}-${biome}-${rules}`};
   let game=runBots(createGame([hero(heroClass)],options));
   for(let i=0;i<7&&game.status==='playing';i++){
    const before=structuredClone(game);
    const step=suggestTurn(game,'you');
    assert.deepEqual(game,before);
    assert.equal(suggestTurn(game,'observer'),null);
    if(!step)break;
    assert.equal(guidanceFixture(game,'What should I do next?','you'),step.advice);
    game=runBots(applyAction(game,'you',step.action));
    steps++;
   }
  }
 }
 assert.ok(steps>=140,`Expected a variety of legal recommendations, got ${steps}`);
});

test('an injured hero can heal, a spent action cannot be offered twice, and the guide waits for a turn',()=>{
 const game=runBots(createGame([hero('knight')],DEFAULT_OPTIONS));
 const ren=game.actors.find(a=>a.playerId==='you')!;
 ren.hp=3;
 assert.equal(suggestTurn(game,'you')?.action.type,'potion');
 const after=applyAction(game,'you',{type:'potion'});
 assert.equal(suggestTurn(after,'you')?.action.type,'end');
 assert.match(guidanceFixture(after,'What next?','you'),/End turn/);
 assert.match(guidanceFixture(after,'What next?','observer'),/Ren.*turn/);
 after.status='victory';
 assert.equal(suggestTurn(after,'you'),null);
 assert.match(guidanceFixture(after,'What next?','you'),/complete/);
});

test('a hint in a cleared side room can walk back to the quest instead of looping through a nearby child room',()=>{
 let game=runBots(createGame([hero('ranger')],DEFAULT_OPTIONS));
 installChapterStructure(game,{name:'Inn',rooms:[
  {name:'Timber Hall',description:'A lantern waits.',parent:-1,entrance:'door',terrain:'timber',guarded:false},
  {name:'The Cellar',description:'Shelves of old ink.',parent:0,entrance:'trapdoor',terrain:'stone',guarded:false},
 ]});
 for(const foe of game.actors.filter(a=>a.enemy)){foe.hp=0;foe.defeated=true;}
 const ren=()=>game.actors.find(a=>a.playerId==='you')!;
 Object.assign(ren(),passagesFor(game)[0].at);
 game=runBots(applyAction(game,'you',{type:'passage',passageId:0}));
 const child=passagesFor(game).find(p=>p.id===1)!;
 Object.assign(ren(),child.at);
 assert.equal(currentRoom(game)?.name,'Timber Hall');
 const actions:string[]=[];
 for(let i=0;currentRoom(game)&&i<20;i++){
  const step=suggestTurn(game,'you');
  assert.ok(step);
  actions.push(step.action.type);
  if(step.action.type==='passage')assert.equal(step.action.passageId,-1);
  game=runBots(applyAction(game,'you',step.action));
 }
 assert.ok(actions.includes('move')&&actions.includes('end')&&actions.includes('passage'));
 assert.ok(!currentRoom(game));
 assert.equal(game.relics,0);
});
