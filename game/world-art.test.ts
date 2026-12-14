import {test} from 'node:test';
import assert from 'node:assert/strict';
import {artWords,COLOUR_RULE,creaturePainting,creatureRequest,creatureShape,parseWorldArt,plannedCreatures,sceneSubject,selectWorldArt,SHAPE_BODY,styleSafeSubject,worldCreaturePrompt,worldScenePrompt,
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
  {id:id('c'),kind:'creature',tags:['shape:quadruped','glass','wolf','harbour'],personality:null},
  {id:id('d'),kind:'creature',tags:['shape:quadruped','wolf'],personality:null},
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

test('the player decides what is painted; only rendering and lighting words are the game\'s',()=>{
 // Colours, features and shape styles the player asks for stay; rendering technique and lighting effects go.
 assert.equal(styleSafeSubject('an iridescent anime slime, photorealistic 3D render, cinematic lighting, 8k'),'an iridescent anime slime');
 assert.equal(styleSafeSubject('a moss golem, 8k, hdr, with glowing green eyes'),'a moss golem, with glowing green eyes');
 assert.equal(styleSafeSubject('a red cartoon crab in watercolour with HDR bloom'),'a red cartoon crab in with');
 assert.equal(styleSafeSubject('towers by the river <b>bold</b>'),'towers by the river b bold /b');
 const scene=worldScenePrompt('a watercolour glass harbour with violet towers','severe');
 assert.ok(scene.indexOf('glass harbour with violet towers')<scene.indexOf(COLOUR_RULE),'the player\'s place comes before the colour rule');
 assert.doesNotMatch(scene,/watercolou?r/);assert.match(scene,/cold light and long shadows/);assert.match(scene,/no creatures/);
});

const moonBrief='Moon adventure, chapter 1 have an enemy called prism slime. The slime should have an iredescent appearance and a blob like shape with two eyes and an antenna on the top.';
const moon:StoryBlueprint={title:'The Moon’s First Shard',synopsis:'The party crosses a moonlit realm.',timeline:'Night of the first moon',world:'A moonlit frontier',locations:['Moonlit Frontier'],biome:'ruins',
 encounters:[{chapter:1,enemies:[{name:'Prism Slime',art:'sealwax-ooze',role:'melee'}],event:{name:'Iridescent Gleam',kind:'omen',description:'Moonlight ripples across a glossy blob with two eyes and one antenna.'}}]};

test('a creature is painted from everything said about it, in the shape asked for, before the game\'s rule',()=>{
 const said=creatureRequest(moonBrief,moon,'Prism Slime');
 assert.match(said,/enemy called prism slime/);assert.match(said,/iredescent appearance and a blob like shape with two eyes and an antenna/);
 assert.match(said,/glossy blob with two eyes and one antenna/,'the plan\'s own description of it');
 assert.equal(creatureShape(`Prism Slime. ${said}`),'blob');
 const prompt=worldCreaturePrompt('Prism Slime',said,'severe');
 const order=[prompt.indexOf('Prism Slime'),prompt.indexOf('blob like shape'),prompt.indexOf(SHAPE_BODY.blob),prompt.indexOf(COLOUR_RULE)];
 assert.ok(order.every(i=>i>=0)&&order.every((i,k)=>k===0||i>order[k-1]),`description, then shape, then colour rule: ${order}`);
 assert.match(prompt,/no legs, no feet, no arms and no hands, not humanoid/);
 assert.doesNotMatch(prompt,/standing/,'nothing that invites a figure on two legs');
});

test('shapes come from the player\'s words first: explicit words win over a name',()=>{
 assert.equal(creatureShape('a spherical glass sentinel'),'blob');
 assert.equal(creatureShape('Bell Wraith. A long limbless thing that slithers'),'serpent');
 assert.equal(creatureShape('Moss Hound'),'quadruped');
 assert.equal(creatureShape('a humanoid slime knight'),'humanoid','"humanoid" is the player\'s choice');
 assert.equal(creatureShape('Tide Imp'),undefined,'no shape asked for: no constraint');
});

test('the scene shows the place the player described, not the creatures',()=>{
 const subject=sceneSubject('A silver moon over glass cliffs. The prism slime is iridescent.',moon);
 assert.match(subject,/silver moon over glass cliffs/);assert.doesNotMatch(subject,/slime/);assert.match(subject,/Moonlit Frontier/);
});

test('a cached creature is reused only if it was painted for the shape asked for',()=>{
 const wrongShape:LibraryAsset={id:id('d'),kind:'creature',tags:['prism','slime'],personality:'severe'};
 const rightShape:LibraryAsset={id:id('e'),kind:'creature',tags:['shape:blob','prism','slime'],personality:'severe'};
 assert.deepEqual(selectWorldArt({brief:moonBrief,story:moon,personality:'severe',library:[wrongShape]}).missing.creatures,['Prism Slime']);
 assert.deepEqual(selectWorldArt({brief:moonBrief,story:moon,personality:'severe',library:[wrongShape,rightShape]}).art.creatures['Prism Slime'],{kind:'painted',id:id('e'),fallback:'sealwax-ooze'});
});

test('world art is validated like the rest of a story; anything unknown is refused',()=>{
 const art={scene:{kind:'painted',id:id('a'),fallback:'saltreach'},creatures:{'Glass Wolf':{kind:'painted',id:id('c'),fallback:'wolf'},'Tide Imp':{kind:'curated',key:'tide-imp'}}};
 assert.deepEqual(parseWorldArt(art),art);
 const withSheet={...art,sheet:id('b')};
 assert.deepEqual(parseWorldArt(withSheet),withSheet);
 for(const bad of [
  {...withSheet,sheet:'https://example.com/sheet.png'},
  {...withSheet,sheet:'b'.repeat(31)},
  {...withSheet,sheet:{id:id('b')}},
  {...withSheet,sheet:undefined},
  {...withSheet,extra:true},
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
