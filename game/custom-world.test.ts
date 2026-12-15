import {test} from 'node:test';
import assert from 'node:assert/strict';
import {creationFixture,parseStory,worldPresentation,type CreationRequest,type StoryBlueprint} from './creation.ts';
import {connectedCells} from './board-map.ts';
import {createGame} from './engine.ts';
import {INSPIRATIONS} from './creator-rolls.ts';
import {gameMasterProfile} from './game-master.ts';
import {setPieceFor} from './set-pieces.ts';
import {DEFAULT_OPTIONS} from './types.ts';

const narrator=gameMasterProfile('mischievous');
const hero={name:'Aster',heroClass:'ranger' as const,background:'A guide.',color:'#edcf75',personality:['Patient']};
const input:CreationRequest={scope:'test',requestId:'draft',enabled:false,action:'story',prompt:'',message:'',history:[],traits:{},narrator};
const begin=(story:StoryBlueprint,size=1)=>createGame(
 Array.from({length:size},(_,i)=>({...hero,id:String(i),bot:i!==0})),
 {...DEFAULT_OPTIONS,duration:'short',biome:story.biome,seed:'same',creation:{story,narrator,hero}});

test('two world directives survive independent revisions, serialization, and explicit resets',()=>{
 const pink=creationFixture({...input,prompt:'Make the world entirely pink.'}).story!;
 const edited=creationFixture({...input,action:'guide',focus:'story',draftVersion:2,story:pink,message:'Make all the sounds effects farts.'}).guide!.proposal!.story!;
 const saved=parseStory(JSON.parse(JSON.stringify(edited)))!;
 assert.equal(saved.worldColor,'pink');
 assert.equal(saved.soundTheme,'fart');
 assert.equal(parseStory({...saved,worldColor:'url(fake)'}),null);
 assert.equal(parseStory({...saved,soundTheme:'unapproved'}),null);
 const changed=worldPresentation(pink,'Make the world entirely purple.',saved);
 assert.equal(changed.worldColor,'purple');
 assert.equal(changed.soundTheme,'fart');
 const reset=worldPresentation(changed,'Reset the colors and restore the music.',changed);
 assert.equal(reset.worldColor,undefined);
 assert.equal(reset.soundTheme,undefined);
});

test('all eight local rolls offer different opening boards and encounters at the same seed',()=>{
 const games=INSPIRATIONS.map((_,roll)=>begin(creationFixture({...input,roll}).story!));
 assert.equal(new Set(games.map(g=>JSON.stringify(g.tiles))).size,games.length);
 assert.equal(new Set(games.map(g=>g.actors.find(a=>a.enemy)?.name)).size,games.length);
});

test('each themed place has a connected board for a full party and old saves keep their maps',()=>{
 const story=creationFixture({...input,roll:1}).story!;
 for(const place of ['Observatory','Library','Cove','Steps','Market','Forge','Vault','Pier','Bridge','Moonwell','Shrine','Ridge','Castle','Ruins','Forest']){
  const plan={...story,locations:[place]};
  const game=begin(plan,10);
  const cells=connectedCells(game,game.actors[0]);
  const occupied=new Set<string>();
  for(const cell of [...game.actors,game.chest,game.exit]){
   assert.ok(cells.some(p=>p.x===cell.x&&p.y===cell.y),place+' inaccessible at '+cell.x+','+cell.y);
   const key=cell.x+','+cell.y;
   assert.ok(!occupied.has(key),place+' overlap at '+key);
   occupied.add(key);
  }
  const layouts=new Set(Array.from({length:5},(_,scene)=>setPieceFor({...game,scene})));
  assert.equal(layouts.size,5,place);
  assert.ok(!layouts.has(undefined));
  assert.equal(setPieceFor({...game,lore:6}),undefined);
  assert.deepEqual(begin(plan,10).tiles,game.tiles);
 }
});

test('a sound direction never becomes a quest objective or changes a reviewed story',()=>{
 const prompt='Follow the fox through the hollow. Water drops for footsteps and thunder for attacks.';
 const story=creationFixture({...input,prompt}).story!;
 assert.doesNotMatch(story.synopsis,/water drops|thunder/i);
 assert.match(story.synopsis,/follow the fox/i);
 const edited=creationFixture({...input,story,message:'Make doors sound like lasers.'}).story!;
 assert.deepEqual(edited.soundOverrides,{steps:'droplets',attacks:'thunder',doors:'laser'});
 assert.deepEqual({...edited,soundOverrides:undefined},{...story,soundOverrides:undefined});
});
