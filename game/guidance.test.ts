import assert from 'node:assert/strict';
import test from 'node:test';
import {applyAction,createGame,runBots} from './engine.ts';
import {currentRoom,installChapterStructure,passagesFor} from './structure-board.ts';
import {approachTarget,guidanceFixture,suggestTurn} from './guidance.ts';
import {distance} from './board-map.ts';
import {threatsAt} from './keepers.ts';
import {DEFAULT_OPTIONS,HERO_CLASSES,HERO_COLORS,type Biome,type HeroClass} from './types.ts';

const hero=(heroClass:HeroClass)=>({id:'you',name:'Ren',heroClass,bot:false,color:HERO_COLORS[0]});

function field(){
 const game=createGame([hero('knight')],DEFAULT_OPTIONS);
 const [ren,foe]=game.actors;
 game.actors=[ren,foe];
 game.activeActorId=ren.id;
 game.width=7;game.height=5;
 game.tiles=Array.from({length:35},(_,i)=>({x:i%7,y:Math.floor(i/7),kind:'grass'}));
 Object.assign(ren,{x:1,y:2,movement:6});
 Object.assign(foe,{x:5,y:2});
 return {game,ren,foe};
}

test('a route ends in range and avoids resting on a marked tile, including across turns',()=>{
 const {game,ren,foe}=field();
 foe.keeper='wolf';
 foe.plan={move:'hunt',tiles:[{x:4,y:2},{x:3,y:2}],round:1};
 const before=structuredClone(game);
 const plan=approachTarget(game,ren,foe)!;
 assert.ok(plan.reaches);
 assert.equal(plan.steps,5);
 assert.equal(threatsAt(game,plan.step).length,0);
 assert.deepEqual(before,game);
 const moved=applyAction(game,'you',{type:'move',...plan.step});
 assert.doesNotThrow(()=>applyAction(moved,'you',{type:'attack',targetId:foe.id}));
 ren.movement=2;
 const leg=approachTarget(game,ren,foe)!;
 assert.ok(!leg.reaches);
 assert.equal(threatsAt(game,leg.step).length,0);
 assert.ok(leg.steps<=ren.movement);
 ren.actionUsed=true;
 assert.equal(approachTarget(game,ren,foe),undefined);
});

test('an archer can step around a wall to regain sight without spending an attack',()=>{
 const {game,ren,foe}=field();
 ren.heroClass='ranger';
 game.tiles[17].kind='wall';
 const plan=approachTarget(game,ren,foe)!;
 assert.ok(plan.reaches);
 const moved=applyAction(game,'you',{type:'move',...plan.step});
 assert.equal(approachTarget(moved,moved.actors[0],foe),undefined);
 assert.doesNotThrow(()=>applyAction(moved,'you',{type:'attack',targetId:foe.id}));
});

test('the guide saves an action for rescue and stays on a charging lantern stone',()=>{
 const {game,ren,foe}=field();
 foe.x=2;
 const at=[{x:1,y:0}];
 game.goal={kind:'rescue',at,progress:4,need:5,done:false};
 const rescue=suggestTurn(game,'you')!;
 assert.match(rescue.advice,/last round/);
 const moved=applyAction(game,'you',rescue.action);
 const freed=applyAction(moved,'you',suggestTurn(moved,'you')!.action);
 assert.ok(freed.goal?.done);
 game.goal={kind:'hold',at,progress:1,need:3,done:false};
 ren.actionUsed=true;
 const stay=suggestTurn(game,'you')!;
 assert.ok(stay.action.type==='move'&&!distance(stay.action,at[0]));
 Object.assign(ren,at[0],{actionUsed:false});
 assert.equal(suggestTurn(game,'you')?.action.type,'guard');
});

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
