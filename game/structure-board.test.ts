import assert from 'node:assert/strict';
import test from 'node:test';
import {cellKey, connectedCells, distance, walkable} from './board-map.ts';
import {applyAction, canUsePassage, createGame, encounterCleared, getQuestAction, getReachable, getValidTargets, runBots} from './engine.ts';
import {appendReplay, newReplay, reconstructReplay} from './replay.ts';
import {boardKey, boardName, CHAPTER_ENTRY, installChapterStructure, passagesFor, PREVIOUS_CHAPTER} from './structure-board.ts';
import {localActors, playerBoard} from './travel.ts';
import {structureFixture} from './structure-fixtures.ts';
import {parseStructurePlan, parseStructureRecipe, type StructureRecipe} from './structure-recipe.ts';
import {DEFAULT_OPTIONS, type Cell, type GameAction, type PlayerSpec} from './types.ts';

const players: PlayerSpec[] = [{id:'you', name:'Ada', heroClass:'ranger', color:'#a3bbf0', bot:false}];
const recipe: StructureRecipe = {name:'The Lantern House', rooms:[
 {name:'Timber Hall', description:'Soot coats the beams.', parent:-1, entrance:'door', terrain:'timber', guarded:false},
 {name:'Deep Hollow', description:'A spring echoes in the dark.', parent:0, entrance:'trapdoor', terrain:'cavern', guarded:true},
 {name:'Inner Vault', description:'Old stones are cut with runes.', parent:1, entrance:'cave', terrain:'stone', guarded:false},
 {name:'Side Study', description:'A loose bookcase hid this space.', parent:0, entrance:'secret', terrain:'stone', guarded:false},
]};

test('structure plans are seed-stable and accept only bounded, connected recipes', ()=>{
 assert.deepEqual(parseStructureRecipe(recipe),recipe);
 assert.deepEqual(parseStructurePlan({chapters:[recipe,null,recipe]},3),{chapters:[recipe,null,recipe]});
 assert.equal(parseStructurePlan({chapters:[recipe]},3),null);
 assert.equal(parseStructureRecipe({...recipe,rooms:[...recipe.rooms,recipe.rooms[3]]}),null);
 for(const broken of [{parent:1},{parent:-1},{x:15},{terrain:'volcano'},{entrance:'teleport'},{description:'<svg>'},{guarded:'true'},{name:' timber hall '}]){
  assert.equal(parseStructureRecipe({...recipe,rooms:[recipe.rooms[0],{...recipe.rooms[1],...broken}]}),null);
 }
 for(const biome of ['woodland','ruins','coast'] as const){
  const fixtures=Array.from({length:30},(_,i)=>structureFixture(`seed-${i}`,biome,i%5));
  assert.ok(fixtures.includes(null));
  assert.ok(new Set(fixtures.flatMap(p=>p?[p.name]:[])).size>1);
  fixtures.forEach((fixture,i)=>{
   assert.deepEqual(structureFixture(`seed-${i}`,biome,i%5),fixture);
   if(fixture)assert.deepEqual(parseStructureRecipe(fixture),fixture);
  });
 }
});

test('nested exploration survives a saved game and replay without changing chapter progression or replenishing resources', ()=>{
 let game=createGame(players,{...DEFAULT_OPTIONS,seed:'nested-structure',companions:0});
 installChapterStructure(game,recipe);
 const entry=passagesFor(game)[0];
 const hero=game.actors.find(a=>a.playerId==='you')!;
 assert.throws(()=>applyAction(game,'you',{type:'passage',passageId:0}),/Defeat the guardians/);
 for(const foe of game.actors.filter(a=>a.enemy)){foe.hp=0;foe.defeated=true;}
 assert.throws(()=>applyAction(game,'you',{type:'passage',passageId:0}),/Move next/);
 hero.x=entry.at.x;hero.y=entry.at.y;
 hero.hp-=3;hero.potions=1;hero.abilityUses=1;hero.actionUsed=true;
 game.chest.opened=true;game.relics=1;
 const start=structuredClone(game), archive=newReplay(game);
 const active=()=>game.actors.find(a=>a.id===game.activeActorId)!;
 const apply=(action:GameAction)=>{
  game=runBots(applyAction(game,'you',action));
  archive.commands=appendReplay(archive,{type:'action',playerId:'you',action}).commands;
 };
 const travel=(goal:Cell,radius=1)=>{
  for(let step=0;distance(active(),goal)>radius&&step<25;step++){
   const move=getReachable(game,active()).sort((a,b)=>distance(a,goal)-distance(b,goal))[0];
   if(move&&distance(move,goal)<distance(active(),goal))apply({type:'move',...move});
   else apply({type:'end'});
  }
  assert.ok(distance(active(),goal)<=radius,`Could not reach ${goal.x},${goal.y} in ${boardName(game)}`);
 };
 const use=(passageId:number)=>{
  const passage=passagesFor(game).find(p=>p.id===passageId)!;
  travel(passage.at);
  assert.ok(canUsePassage(game,active(),passage));
  apply({type:'passage',passageId});
 };
 assert.throws(()=>applyAction(game,'wrong-player',{type:'passage',passageId:0}),/turn/);
 use(0);
 assert.equal(boardName(game),'Timber Hall');
 assert.equal(game.rng,start.rng);
 assert.equal(active().hp,hero.hp);
 assert.equal(active().potions,1);
 assert.equal(active().abilityUses,1);
 assert.equal(active().actionUsed,true);
 assert.equal(getQuestAction(game,active()),null);
 assert.throws(()=>applyAction(game,'you',{type:'advance'}),/Return to the chapter/);
 assert.throws(()=>applyAction(game,'you',{type:'interact'}),/Return to the chapter/);
 assert.throws(()=>applyAction(game,'you',{type:'passage',passageId:2}),/Choose a passage/);
 const hall=game.tiles;
 assert.deepEqual(passagesFor(game).map(p=>p.id),[-1,1,3]);
 use(1);
 const guarded=game.tiles;
 assert.equal(boardName(game),'Deep Hollow');
 assert.throws(()=>applyAction(game,'you',{type:'passage',passageId:0}),/Defeat the guardians/);
 for(let i=0;!encounterCleared(game)&&i<30;i++){
  const actor=active(), target=getValidTargets(game,actor)[0], foe=game.actors.find(a=>a.enemy)!;
  if(target)apply({type:'attack',targetId:target.id});
  else if(!actor.actionUsed&&actor.hp<actor.maxHp/2&&actor.potions)apply({type:'potion'});
  else {
   const move=getReachable(game,actor).sort((a,b)=>distance(a,foe)-distance(b,foe))[0];
   if(move&&distance(move,foe)<distance(actor,foe))apply({type:'move',...move});
   else apply({type:'end'});
  }
 }
 assert.ok(encounterCleared(game));
 use(2);
 game=JSON.parse(JSON.stringify(game));
 assert.equal(boardName(game),'Inner Vault');
 assert.equal(game.scene,0);
 assert.equal(game.relics,1);
 use(1);
 assert.deepEqual(game.tiles,guarded);
 assert.ok(encounterCleared(game),'Cleared guardians stay defeated');
 use(0);
 assert.deepEqual(game.tiles,hall);
 use(3);use(0);use(-1);
 assert.equal(boardName(game),start.sceneName);
 assert.deepEqual(game.tiles,start.tiles);
 assert.deepEqual(game.chest,start.chest);
 assert.deepEqual(game.exit,start.exit);
 assert.equal(game.relics,1);
 assert.deepEqual(game.turnOrder.filter(id=>!id.startsWith('guardian-')),start.turnOrder);
 const frames=reconstructReplay(JSON.parse(JSON.stringify(archive)));
 assert.deepEqual(frames.at(-1),game);
 const halls=frames.filter(frame=>boardKey(frame)==='0:0');
 assert.ok(halls.length>1);
 assert.ok(halls.every(frame=>frame.tiles===halls[0].tiles));
 assert.notDeepEqual(halls[0].tiles,frames[0].tiles);
});

test('passages stay connected with ten players, and pre-structure replays keep their boards', ()=>{
 const fullParty=Array.from({length:10},(_,i)=>({...players[0],id:String(i),name:`Hero ${i}`}));
 for(const biome of ['woodland','ruins','coast'] as const){
  for(let i=0;i<12;i++){
   let game=createGame(fullParty,{...DEFAULT_OPTIONS,biome,seed:`full-party-${i}`});
   installChapterStructure(game,recipe);
   const entrance=passagesFor(game)[0];
   const actor=game.actors.find(a=>a.id===game.activeActorId)!;
   assert.ok(walkable(game,entrance.at.x,entrance.at.y));
   for(const enemy of game.actors.filter(a=>a.enemy)){enemy.hp=0;enemy.defeated=true;}
   Object.assign(actor,entrance.at);
   game=applyAction(game,actor.playerId!,{type:'passage',passageId:0});
   const cells=new Set(connectedCells(game,passagesFor(game)[0].at).map(p=>cellKey(p.x,p.y)));
   assert.deepEqual(localActors(game).map(a=>a.id),[actor.id]);
   assert.ok(cells.has(cellKey(localActors(game)[0].x,localActors(game)[0].y)));
   assert.ok(passagesFor(game).every(p=>cells.has(cellKey(p.at.x,p.at.y))));
  }
 }
 const game=createGame(players,DEFAULT_OPTIONS);
 delete game.structure;
 delete game.travel;
 game.chest.opened=true;
 const actor=game.actors.find(a=>a.id===game.activeActorId)!;
 Object.assign(actor,game.exit);
 for(const enemy of game.actors.filter(a=>a.enemy)){enemy.hp=0;enemy.defeated=true;}
 const next=applyAction(game,'you',{type:'advance'},false);
 assert.equal(next.scene,1);
 assert.equal(next.structure,undefined);
 assert.equal(passagesFor(next).some(p=>p.id>=0),false);
});

test('heroes take separate turns in nested rooms and on the main board', ()=>{
 let game=createGame([...players,{...players[0],id:'guest',name:'Wren',heroClass:'cleric'}],DEFAULT_OPTIONS);
 installChapterStructure(game,recipe);
 const hero=(id:string)=>game.actors.find(a=>a.playerId===id)!;
 game.activeActorId=hero('you').id;
 game.turnOrder=[hero('you').id,hero('guest').id,...game.turnOrder.filter(id=>id.startsWith('enemy-'))];
 for(const foe of game.actors.filter(a=>a.enemy)){foe.hp=0;foe.defeated=true;}
 const entrance=passagesFor(game)[0].at;
 Object.assign(hero('you'),entrance);
 const guestStart={x:hero('guest').x,y:hero('guest').y};
 game=applyAction(game,'you',{type:'passage',passageId:0});
 assert.equal(boardName(playerBoard(game,'guest')),game.sceneName);
 assert.deepEqual({x:hero('guest').x,y:hero('guest').y},guestStart);
 const guest=hero('guest');
 Object.assign(hero('you'),passagesFor(game).find(p=>p.id===1)!.at);
 game=applyAction(game,'you',{type:'passage',passageId:1});
 const guardian=localActors(game).find(a=>a.enemy)!;
 assert.equal(boardName(game),'Deep Hollow');
 assert.throws(()=>applyAction(game,'guest',{type:'end'}),/your turn/);
 game=runBots(applyAction(game,'you',{type:'end'}));
 assert.equal(game.activeActorId,guest.id);
 assert.equal(boardKey(game),'0:-1');
 Object.assign(hero('guest'),{x:hero('you').x,y:hero('you').y});
 hero('you').hp--;
 assert.ok(!getValidTargets(game,hero('guest'),true).some(a=>a.id===hero('you').id));
 assert.throws(()=>applyAction(game,'guest',{type:'attack',targetId:guardian.id}),/valid target/);
 Object.assign(hero('guest'),game.chest);
 game=applyAction(game,'guest',{type:'interact'});
 assert.equal(game.relics,1);
 assert.equal(boardName(playerBoard(game,'you')),'Deep Hollow');
 assert.equal(localActors(playerBoard(game,'you')).find(a=>a.enemy)?.id,guardian.id);
});

test('chapter gateways let heroes advance and backtrack independently without repeating rewards', ()=>{
 let game=createGame([...players,{...players[0],id:'guest',name:'Wren'}],DEFAULT_OPTIONS);
 const hero=(id:string)=>game.actors.find(a=>a.playerId===id)!;
 for(const foe of game.actors.filter(a=>a.enemy)){foe.hp=0;foe.defeated=true;}
 game.activeActorId=hero('you').id;
 Object.assign(hero('you'),game.chest);
 game=applyAction(game,'you',{type:'interact'});
 Object.assign(hero('you'),game.exit);
 const start=structuredClone(game);
 game=applyAction(game,'you',{type:'advance'});
 assert.equal(game.scene,1);
 assert.equal(playerBoard(game,'guest').scene,0);
 assert.equal(hero('you').boonOffer?.length,3);
 assert.equal(hero('guest').boonOffer,undefined);
 const guest=hero('guest');
 const oldEnemies=playerBoard(game,'guest').actors.filter(a=>a.enemy);
 let archive=appendReplay(newReplay(start),{type:'action',playerId:'you',action:{type:'advance'}});
 // The first arrival is by the return passage, even while this chapter's guardians are alive.
 assert.deepEqual({x:hero('you').x,y:hero('you').y},CHAPTER_ENTRY);
 game=applyAction(game,'you',{type:'passage',passageId:PREVIOUS_CHAPTER});
 archive=appendReplay(archive,{type:'action',playerId:'you',action:{type:'passage',passageId:PREVIOUS_CHAPTER}});
 assert.equal(game.scene,0);
 assert.deepEqual(game.actors.filter(a=>a.enemy),oldEnemies);
 assert.deepEqual(hero('guest'),guest);
 assert.equal(game.chest.opened,true);
 assert.equal(game.relics,1);
 assert.throws(()=>applyAction(game,'you',{type:'interact'}),/shard is collected/);
 assert.deepEqual(reconstructReplay(JSON.parse(JSON.stringify(archive))).at(-1),game);
 game=JSON.parse(JSON.stringify(game));
 hero('you').hp-=3;
 hero('you').potions=0;
 hero('you').abilityUses=0;
 delete hero('you').boonOffer;
 const hp=hero('you').hp;
 game=applyAction(game,'you',{type:'advance'});
 assert.equal(game.scene,1);
 assert.equal(hero('you').hp,hp);
 assert.equal(hero('you').boonOffer,undefined);
 assert.equal(hero('you').potions,0);
 assert.equal(hero('you').abilityUses,0);
 assert.equal(game.relics,1);
});

test('a legacy replay keeps its party traversal and can continue with independent travel', ()=>{
 const game=createGame([...players,{...players[0],id:'guest',name:'Wren'}],DEFAULT_OPTIONS);
 delete game.travel;
 installChapterStructure(game,recipe);
 const active=game.actors.find(a=>a.id===game.activeActorId)!;
 for(const foe of game.actors.filter(a=>a.enemy)){foe.hp=0;foe.defeated=true;}
 Object.assign(active,passagesFor(game)[0].at);
 const enter={type:'action',playerId:active.playerId!,action:{type:'passage',passageId:0}} as const;
 const archive=newReplay(game);
 archive.commands.push(enter); // Written before personal locations were introduced.
 const legacy=reconstructReplay(archive).at(-1)!;
 assert.equal(boardName(legacy),'Timber Hall');
 assert.equal(legacy.travel,undefined);
 const leave={type:'action',playerId:active.playerId!,action:{type:'passage',passageId:-1}} as const;
 const continued=applyAction(legacy,leave.playerId,leave.action);
 const other=game.actors.find(a=>!a.enemy&&a.id!==active.id)!;
 assert.equal(boardName(continued),game.sceneName);
 assert.equal(boardName(playerBoard(continued,other.playerId!)),'Timber Hall');
 assert.deepEqual(reconstructReplay(appendReplay(archive,leave)).at(-1),continued);
});
