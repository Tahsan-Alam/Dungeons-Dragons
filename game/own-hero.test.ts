import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseCreationRequest,parseHero,storyHeroIdeas,type StoryBlueprint} from './creation.ts';
import {OWN_HERO_DEFAULT,editableHero,heroIdeasRequest,editHeroIdea,ownHero,ownHeroClassName,ownHeroRole,parseOwnHeroInput} from './own-hero.ts';
import {createGame} from './engine.ts';
import {DEFAULT_OPTIONS} from './types.ts';
import {TALES,GAME_MASTERS} from './presets.ts';

test('your own hero is an ordinary checked hero profile; the class sets every rule',()=>{
 assert.equal(ownHero(OWN_HERO_DEFAULT),null,'a hero needs a name');
 const hero=ownHero({name:'  Tamsin ',heroClass:'knight',color:'#b2c877',who:''})!;
 assert.equal(hero.name,'Tamsin');assert.equal(hero.heroClass,'knight');assert.match(hero.background,/a warrior the Lantern Marches/);
 assert.deepEqual(hero.personality,['Brave','Steady']);
 assert.equal(ownHeroClassName('knight'),'Warrior');assert.equal(ownHeroRole('druid'),'Control');
 assert.equal(ownHero({...OWN_HERO_DEFAULT,name:'Tamsin',mode:'paint',portrait:'nope'})!.portrait,undefined);
 assert.equal(ownHero({...OWN_HERO_DEFAULT,name:'Tamsin',mode:'paint',portrait:'c'.repeat(32)})!.portrait,'c'.repeat(32));
 assert.equal(ownHero({...OWN_HERO_DEFAULT,name:'Tamsin',mode:'draw',portrait:'c'.repeat(32)})!.portrait,undefined,'a drawn hero keeps their drawing');
});
test('painting notes stay in the editor and out of the hero profile',()=>{
 const draft=parseOwnHeroInput({...OWN_HERO_DEFAULT,name:'Lark',paintDescription:'a'.repeat(3001)});
 assert.equal(draft.paintDescription,'a'.repeat(3000));
 assert.ok(!Object.hasOwn(ownHero(draft)!,'paintDescription'));
});
test('saved choices restore, and bad ones fall back',()=>{
 // Saved before the two modes: a chosen painting opens in paint mode, with it in the list.
 assert.deepEqual(parseOwnHeroInput({name:'Rook',heroClass:'bard',color:'#ef997c',who:'A singer.',portrait:'d'.repeat(32)}),{name:'Rook',heroClass:'bard',color:'#ef997c',who:'A singer.',mode:'paint',paintings:['d'.repeat(32)],portrait:'d'.repeat(32)});
 assert.deepEqual(parseOwnHeroInput({...OWN_HERO_DEFAULT,mode:'draw',paintings:['e'.repeat(32),'bad','e'.repeat(32),'f'.repeat(32)]}).paintings,['e'.repeat(32),'f'.repeat(32)]);
 assert.deepEqual(parseOwnHeroInput({heroClass:'pirate',color:'#000000',portrait:'x'}),OWN_HERO_DEFAULT);
});
test('hero ideas share only the reviewed setting, narrator and a bounded note',()=>{
 const id='b'.repeat(32);
 const world:StoryBlueprint={...TALES[0].story,locations:['A','B','C','D','E'],encounters:[],art:{scene:{kind:'painted',id,fallback:'lanternwood'},creatures:{}}};
 const speaker={...GAME_MASTERS[0].profile,portrait:id};
 const payload=heroIdeasRequest(world,speaker,true,'   '+ 'x'.repeat(3001));
 const request=parseCreationRequest({...payload,requestId:'hero-choice',scope:'test-heroes'});
 assert.ok(request);assert.equal(request.action,'heroes');assert.equal(request.enabled,true);
 assert.equal(request.prompt,'x'.repeat(3000));assert.deepEqual(request.history,[]);
 assert.deepEqual(request.story?.locations,world.locations);
 assert.ok(!JSON.stringify(request).includes(id));
 assert.ok(world.art);assert.equal(speaker.portrait,id);
});
test('editing a suggestion keeps its story and personality without adopting a model portrait or mutating a saved hero',()=>{
 const [first,second,third]=storyHeroIdeas(TALES[0].story);
 assert.ok(first.background.includes(TALES[0].story.locations[0]));
 assert.ok(second.background.includes(TALES[0].story.world));
 assert.ok(third.background.includes(TALES[0].story.locations[0]));
 const draft=editHeroIdea({...first,portrait:'a'.repeat(32)});
 assert.equal(draft.portrait,undefined);assert.equal(draft.mode,'draw');
 assert.deepEqual(ownHero(parseOwnHeroInput(draft)),{...first,look:{seed:draft.lookSeed,style:'any'}});
 draft.personality![0]='Bold';assert.notEqual(first.personality[0],'Bold');
 const renamed=ownHero({...draft,name:'Skye',heroClass:'bard'});
 assert.deepEqual(renamed?.personality,draft.personality);assert.equal(renamed?.background,first.background);
 for(const personality of [[],['<b>Strong'],['Bold','bold'],[0],['A','B','C','D']]){
  const next=parseOwnHeroInput({...draft,personality});
  assert.equal(next.personality,undefined);assert.deepEqual(ownHero(next)?.personality,['Watchful','Quiet']);
 }
});
test('the painted portrait reaches only the player’s own hero on the board, and changes no rule',()=>{
 const hero=ownHero({name:'Tamsin',heroClass:'ranger',color:'#b2c877',who:'',mode:'paint',portrait:'e'.repeat(32)})!;
 const options={...DEFAULT_OPTIONS,seed:'own-hero',creation:{narrator:GAME_MASTERS[0].profile,story:TALES[0].story,hero}};
 const players=[{id:'me',name:'Tamsin',heroClass:'ranger' as const,color:'#b2c877',bot:false},{id:'bot',name:'Wren',heroClass:'cleric' as const,color:'#a3bbf0',bot:true}];
 const game=createGame(players,options);
 const me=game.actors.find(a=>a.id==='hero-me')!,bot=game.actors.find(a=>a.id==='hero-bot')!;
 assert.equal(me.portrait,'e'.repeat(32));assert.equal(bot.portrait,undefined);
 const plain=createGame(players,{...options,creation:{...options.creation,hero:{...hero,portrait:undefined}}});
 const rest={...me};delete rest.portrait;assert.deepEqual(rest,plain.actors.find(a=>a.id==='hero-me'));
});

test('custom appearance is bounded, stable across renames and only applied to its owner',()=>{
 const draft=parseOwnHeroInput({...OWN_HERO_DEFAULT,name:'Moira',lookSeed:42,paintDescription:'A woman with braided red hair, freckles and glasses. Private detail.'});
 const hero=ownHero(draft)!;
 assert.deepEqual(hero.look,{seed:42,style:'feminine',hair:'braids',tint:'red',glasses:true,freckles:true});
 assert.ok(!JSON.stringify(hero).includes('Private detail'));
 assert.deepEqual(ownHero({...draft,name:'Rook'})!.look,hero.look);
 assert.equal(ownHero({...draft,presentation:'masculine'})!.look?.style,'masculine');
 for(const look of [{...hero.look,seed:-1},{...hero.look,tint:'url(foo)'},{...hero.look,script:'extra'},null,42]){
  assert.equal(parseHero({...hero,look}),null);
 }
 const players=[{id:'you',name:hero.name,heroClass:hero.heroClass,color:hero.color,bot:false},{id:'bot',name:'Fern',heroClass:'mage' as const,color:'#a3bbf0',bot:true}];
 const game=createGame(players,{...DEFAULT_OPTIONS,creation:{hero,narrator:GAME_MASTERS[0].profile,story:TALES[0].story}});
 assert.deepEqual(game.actors.find(a=>a.playerId==='you')?.customHero?.look,hero.look);
 assert.equal(game.actors.find(a=>a.playerId==='bot')?.customHero,undefined);
});

test('a transferred seat can edit a drawing without losing appearance details',()=>{
 const hero=ownHero({...OWN_HERO_DEFAULT,name:'Dav',lookSeed:993,paintDescription:'long red hair, medium skin, freckles, glasses, no beard'})!;
 assert.deepEqual(ownHero(editableHero(hero)),hero);
});
