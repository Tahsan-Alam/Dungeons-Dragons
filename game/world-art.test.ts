import {test} from 'node:test';
import assert from 'node:assert/strict';
import {artWords,creaturePainting,parseWorldArt,plannedCreatures,selectWorldArt,styleSafeSubject,worldCreaturePrompt,worldScenePrompt,WORLD_STYLE,
 type LibraryAsset} from './world-art.ts';
import {parseStory,type StoryBlueprint} from './creation.ts';
import {createGame} from './engine.ts';
import {DEFAULT_OPTIONS} from './types.ts';

const id=(c:string)=>c.repeat(32);
const story:StoryBlueprint={title:'The Glass Harbour',synopsis:'A harbour of glass towers where the tide sings.',timeline:'After the storm',world:'Veyra',
 locations:['The Bellhouse','Glass Docks'],biome:'coast',
 encounters:[{chapter:1,enemies:[{name:'Glass Wolf',art:'wolf',role:'melee'},{name:'Tide Imp',art:'tide-imp',role:'ranged'}],event:null},
  {chapter:2,enemies:[{name:'Glass Wolf',art:'wolf',role:'melee'}],event:null}]};

test('words are content words, made singular, without filler',()=>{
 assert.deepEqual(artWords('The glass wolves of the harbours, and a chapter called Bells'),['glass','wolf','harbour','bell']);
 assert.deepEqual(artWords('tides caves foxes torches glasses houses faeries moss'),['tide','cave','fox','torch','glass','house','faery','moss']);
});

test('without a library the curated art for the region and the plan is chosen, and everything is marked missing',()=>{
 const {art,missing}=selectWorldArt({brief:'a coastal city of glass',story,personality:'steady',library:[]});
 assert.deepEqual(art.scene,{kind:'curated',key:'saltreach'});
 assert.deepEqual(art.creatures,{'Glass Wolf':{kind:'curated',key:'wolf'},'Tide Imp':{kind:'curated',key:'tide-imp'}});
 assert.deepEqual(missing,{scene:true,creatures:['Glass Wolf','Tide Imp']});
 assert.deepEqual(plannedCreatures(story).map(c=>c.name),['Glass Wolf','Tide Imp'],'each creature once, in chapter order');
});

test('the library is used when it fits the brief: a matching scene, and a creature whose name it carries',()=>{
 const library:LibraryAsset[]=[
  {id:id('a'),kind:'scene',tags:['glass','harbour','tower','tide'],personality:'severe'},
  {id:id('b'),kind:'scene',tags:['forest','lantern'],personality:'steady'},
  {id:id('c'),kind:'creature',tags:['glass','wolf','harbour'],personality:null},
  {id:id('d'),kind:'creature',tags:['wolf'],personality:null},
 ];
 const {art,missing}=selectWorldArt({brief:'a harbour of glass towers',story,personality:'steady',library});
 assert.deepEqual(art.scene,{kind:'painted',id:id('a'),fallback:'saltreach'});
 assert.deepEqual(art.creatures['Glass Wolf'],{kind:'painted',id:id('c'),fallback:'wolf'},'every word of the name must be in the tags');
 assert.deepEqual(art.creatures['Tide Imp'],{kind:'curated',key:'tide-imp'});
 assert.deepEqual(missing,{scene:false,creatures:['Tide Imp']});
 // A weak match (one shared word) is not good enough for the scene.
 const weak=selectWorldArt({brief:'a quiet forest',story:{...story,title:'Quiet',synopsis:'Quiet.',world:'Elm',locations:['A glade']},personality:'compassionate',library:[library[0]]});
 assert.equal(weak.art.scene.kind,'curated');assert.equal(weak.missing.scene,true);
});

test('the personality breaks ties between equally fitting paintings, and the choice is stable',()=>{
 const library:LibraryAsset[]=[
  {id:id('e'),kind:'scene',tags:['glass','harbour'],personality:'steady'},
  {id:id('f'),kind:'scene',tags:['glass','harbour'],personality:'severe'},
 ];
 assert.equal((selectWorldArt({brief:'glass harbour',story,personality:'severe',library}).art.scene as {id:string}).id,id('f'));
 assert.equal((selectWorldArt({brief:'glass harbour',story,personality:'steady',library}).art.scene as {id:string}).id,id('e'));
 assert.deepEqual(selectWorldArt({brief:'glass harbour',story,personality:'steady',library:[...library].reverse()}),selectWorldArt({brief:'glass harbour',story,personality:'steady',library}));
});

test('the player can describe the world but not the style: style words are removed before painting',()=>{
 assert.equal(styleSafeSubject('a photorealistic 3D render of a glass harbour, anime style, cinematic 8k'),'a of a glass harbour, style');
 assert.equal(styleSafeSubject('a glass harbour in the style of a famous painter with towers'),'a glass harbour');
 assert.equal(styleSafeSubject('towers by the river <b>bold</b>'),'towers by the river b bold /b');
 const scene=worldScenePrompt('a watercolour glass harbour',`severe`);
 assert.ok(scene.startsWith(WORLD_STYLE),'the style frame comes first and is fixed');
 assert.match(scene,/glass harbour/);assert.doesNotMatch(scene,/watercolou?r/);assert.match(scene,/cold light and long shadows/);
 const creature=worldCreaturePrompt('Glass Wolf','Veyra, The Bellhouse','mischievous');
 assert.ok(creature.startsWith(WORLD_STYLE));assert.match(creature,/Glass Wolf from Veyra/);assert.match(creature,/plain white background/);assert.match(creature,/playful/);
});

test('world art is validated like the rest of a story; anything unknown is refused',()=>{
 const art={scene:{kind:'painted',id:id('a'),fallback:'saltreach'},creatures:{'Glass Wolf':{kind:'painted',id:id('c'),fallback:'wolf'},'Tide Imp':{kind:'curated',key:'tide-imp'}}};
 assert.deepEqual(parseWorldArt(art),art);
 for(const bad of [
  {...art,scene:{kind:'painted',id:'https://example.com/x.png',fallback:'saltreach'}},
  {...art,scene:{kind:'curated',key:'moon'}},
  {...art,creatures:{'Glass Wolf':{kind:'curated',key:'unicorn'}}},
  {...art,creatures:{'<b>':{kind:'curated',key:'wolf'}}},
  {...art,extra:true},
 ])assert.equal(parseWorldArt(bad),null);
 assert.deepEqual(parseStory({...story,art})?.art,art,'a story keeps valid art');
 assert.equal(parseStory({...story,art:{scene:{kind:'curated',key:'moon'},creatures:{}}}),null,'a story with bad art is refused');
});

test('a painted creature reaches the board as a display-only painting; rules and dice are unchanged',()=>{
 const art={scene:{kind:'curated',key:'saltreach'},creatures:{'Glass Wolf':{kind:'painted',id:id('c'),fallback:'wolf'}}} as const;
 const players=[{id:'me',name:'Ada',heroClass:'ranger' as const,color:'#87bdcf',bot:false}];
 const options={...DEFAULT_OPTIONS,seed:'world-art',biome:'coast' as const,companions:0};
 const narrator={name:'Ever',persona:'Guide',personality:['Calm'],speakingStyle:['Plain'],appearance:['Tower'],model:'cleric' as const,color:'#87bdcf'};
 const hero={name:'Ada',background:'A ranger.',personality:['Brave'],heroClass:'ranger' as const,color:'#87bdcf'};
 const painted=createGame(players,{...options,creation:{narrator,story:{...story,art},hero}} as never);
 const plain=createGame(players,{...options,creation:{narrator,story,hero}} as never);
 const wolves=painted.actors.filter(a=>a.name.startsWith('Glass Wolf'));
 assert.ok(wolves.length>0);
 for(const wolf of wolves){assert.equal(wolf.portrait,id('c'));assert.equal(wolf.realmArt,'wolf');}
 assert.ok(painted.actors.filter(a=>a.name.startsWith('Tide Imp')).every(a=>a.portrait===undefined));
 const strip=(g:typeof painted)=>g.actors.map(({portrait:_p,...rest})=>{void _p;return rest;});
 assert.deepEqual(strip(painted),strip(plain),'positions, stats and initiative are the same with or without art');
 assert.equal(creaturePainting({art},'Glass Wolf'),id('c'));assert.equal(creaturePainting({art},'Tide Imp'),undefined);
});
