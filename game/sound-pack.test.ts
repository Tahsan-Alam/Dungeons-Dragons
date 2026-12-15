import {test} from 'node:test';
import assert from 'node:assert/strict';
import {planSounds,parseSoundRecipe,recipeForGame} from './sound-pack.ts';
import {createGame} from './engine.ts';
import {DEFAULT_OPTIONS} from './types.ts';
import {parseStory,worldPresentation} from './creation.ts';
import {worldSoundTheme,cueTheme,soundDirectionsFor} from './world-sound.ts';
import {GAME_MASTERS,HEROES,TALES} from './presets.ts';
import {existsSync} from 'node:fs';
import {SfxService} from '../server/sfx-service.ts';
import {MemorySfxMedia,MemorySfxStore} from '../server/sfx-store.ts';
import {BudgetLedger,MemoryLedger} from '../server/ai-ledger.ts';

test('explicit sound directions survive the approved world, game and chapter recipe without sharing private text',()=>{
 const brief='A meadow called Whimsy. Make all the sounds effects farts.';
 const story=parseStory(JSON.parse(JSON.stringify(worldPresentation(TALES[0].story,brief))))!;
 assert.equal(story.soundTheme,'fart');
 const hero={...HEROES[0].profile,name:'Avery',heroClass:'knight' as const};
 const creation={story,narrator:GAME_MASTERS[0].profile,hero};
 const game=createGame([{id:'you',...hero,bot:false}],{...DEFAULT_OPTIONS,creation});
 const recipe=recipeForGame(game,['v-imp']);
 assert.equal(recipe.soundTheme,'fart');
 assert.deepEqual(parseSoundRecipe(recipe),recipe);
 assert.equal(parseSoundRecipe({...recipe,soundTheme:'provider instructions'}),null);
 const themed=planSounds(recipe),plain=planSounds({...recipe,soundTheme:undefined});
 assert.deepEqual(themed.map(s=>s.cue),plain.map(s=>s.cue));
 assert.ok(themed.some(s=>s.cue==='swing')&&themed.some(s=>s.cue==='v-imp'));
 assert.ok(themed.every(s=>s.duration===2&&s.prompt.includes('fart')&&!/Whimsy|Avery/.test(s.prompt)));
 assert.ok(plain.every(s=>!s.prompt.includes('fart')));
});

test('world audio requests distinguish sound directions from scenery and exclusions',()=>{
 for(const text of ['Make every sound effect a fart','All SFX should sound like silly farts','Use fart noises','make the sounds flatulent'])assert.equal(worldSoundTheme(text),'fart');
 for(const text of ['A bubbling spring below a bell tower','No fart sounds','The sound of footsteps in a bell tower','A farting ogre'])assert.equal(worldSoundTheme(text),undefined);
 assert.equal(worldSoundTheme('Make all the noises chimes'),'bell');
 assert.equal(worldSoundTheme('Fart effects? Use bubble sounds.'),'bubble');
});

test('chapter plans are bounded, deterministic, presentation-independent and do not advance game RNG',()=>{
 const game=createGame([{id:'you',name:'Hero',heroClass:'mage',color:'#aaa',bot:false}],DEFAULT_OPTIONS),before=structuredClone(game);
 const recipe=recipeForGame(game,['v-imp','v-imp']),plan=planSounds(recipe);
 assert.deepEqual(plan,planSounds(recipe));assert.ok(plan.length<=8);assert.ok(plan.some(s=>s.cue==='spell-cast'));
 assert.deepEqual(game,before);assert.ok(plan.every(s=>s.duration===2&&s.seed>=0&&s.seed<=65535&&!s.prompt.includes('Hero')));
 assert.deepEqual(planSounds(parseSoundRecipe({...recipe,classes:[...recipe.classes].reverse()})!),plan);
 assert.notDeepEqual(planSounds({...recipe,chapter:1}),plan);
 for(const change of [{chapter:6},{seed:'x'.repeat(121)},{classes:['hacker']},{voices:['ui-click']},{biome:'unknown'}])assert.equal(parseSoundRecipe({...recipe,...change}),null);
});

test('fixture packs resolve to bundled recordings without storage or credentials',async()=>{
 const recipe=parseSoundRecipe({biome:'coast',classes:['guardian','mage','druid'],voices:['v-eel','v-crab'],seed:'fixture',chapter:0})!;
 const ledger=new MemoryLedger(),store=new MemorySfxStore();
 const service=new SfxService(store,new BudgetLedger(ledger),new MemorySfxMedia(),{},async()=>{throw new Error('No provider calls');});
 const manifest=await service.prepare('fixture',recipe,true);
 assert.equal(manifest.source,'fixture');assert.equal(manifest.state,'ready');assert.equal(store.assets.size,0);
 for(const url of Object.values(manifest.clips))assert.ok(existsSync(new URL('../public'+url,import.meta.url)));
 assert.equal(Object.keys((await ledger.read()).entries).length,0);
});

test('world sound prompts select a bounded effect and survive edits without leaking prompt text',()=>{
 for(const [text,theme] of [
  ['Use thunder sound effects','thunder'],['Make everything sound like a laser','laser'],
  ['SFX: 8-bit','retro'],['Make the audio spooky','ghost'],['Use metallic sounds','metal'],
  ['Drum sounds','drum'],['Sound effects like ocean waves','water'],['Crackling fire noises','fire'],['Cat sounds','cat']
 ]){
  const story=worldPresentation(TALES[0].story,'SecretName. '+text);
  assert.equal(parseStory(story)?.soundTheme,theme);
  assert.equal(worldPresentation(story,'Add a tower',story).soundTheme,theme);
  const recipe=parseSoundRecipe({biome:'coast',classes:['mage'],voices:['v-imp'],seed:'sample',chapter:0,soundTheme:theme})!;
  assert.ok(planSounds(recipe).every(s=>!s.prompt.includes('SecretName')&&s.duration===2));
 }
 assert.equal(worldSoundTheme('A haunted castle above a stormy ocean. No laser sounds.'),undefined);
});

test('a request for water drops reaches every clip without conflicting action or scenery directions',()=>{
 for(const phrase of ['Water drops','Water drops for all sound effects','All sounds should be inspired by water droplets',
  'Make all sound effects water-inspired noises, with water drops','water drops and water-themed noises','I want water drops everywhere','water-drop sound effects','make everything sound like water drops',
  'make all the SFX tiny drops of water','Use water droplet noises','dripping water sounds','Water drops. Everything should be a water-inspired noise.']){
  assert.equal(worldSoundTheme(phrase),'droplets',phrase);
 }
 for(const phrase of ['Water-inspired noises','water themed sound effects','Make every sound watery','water–based audio']){
  assert.equal(worldSoundTheme(phrase),'water',phrase);
 }
 for(const phrase of ['No water drop sounds','Water drops glisten on leaves','Avoid dripping water SFX','A village by the water']){
  assert.equal(worldSoundTheme(phrase),undefined,phrase);
 }
 const recipe=parseSoundRecipe({biome:'coast',classes:['ranger','mage'],voices:['v-imp'],seed:'SecretName',chapter:0,soundTheme:'droplets'})!;
 for(const {prompt} of planSounds(recipe)){
  assert.match(prompt,/water drops/);
  assert.doesNotMatch(prompt,/wood|metal|pier|SecretName/i);
 }
});

test('individual sounds override a world theme without replacing unrelated sounds',()=>{
 const brief='All sounds should be bubbles. Water drops for footsteps and thunder for attacks. Make doors sound like bells. Chests use laser sounds.';
 const story=worldPresentation(TALES[1].story,brief);
 assert.equal(story.soundTheme,'bubble');
 assert.deepEqual(story.soundOverrides,{steps:'droplets',attacks:'thunder',doors:'bell',chests:'laser'});
 assert.deepEqual(parseStory(story)?.soundOverrides,story.soundOverrides);
 assert.equal(parseStory({...story,soundOverrides:{steps:'bogus'}}),null);
 assert.equal(parseStory({...story,soundOverrides:{bogus:'cat'}}),null);
 const edited=worldPresentation(story,'Dice should sound like cats',story);
 assert.deepEqual(edited.soundOverrides,{...story.soundOverrides,dice:'cat'});
 assert.equal(cueTheme('step-wood',edited.soundTheme,edited.soundOverrides),'droplets');
 assert.equal(cueTheme('dice-throw',edited.soundTheme,edited.soundOverrides),'cat');
 assert.equal(worldPresentation(edited,'Restore original sounds',edited).soundOverrides,undefined);
 assert.deepEqual(soundDirectionsFor('Waves crash on stone steps. No laser sounds for attacks.').overrides,{});
 const recipe=parseSoundRecipe({biome:'coast',classes:['mage'],voices:['v-imp'],seed:'sample',chapter:0,
  soundTheme:edited.soundTheme,soundOverrides:edited.soundOverrides})!;
 assert.equal(parseSoundRecipe({...recipe,soundOverrides:{doors:'invalid'}}),null);
 const plan=planSounds(recipe);
 for(const [cue,theme] of [['hit','thunder'],['gateway','bell'],['chest-open','laser'],['v-imp','bubble']]){
  assert.match(plan.find(s=>s.cue===cue)!.prompt,new RegExp(theme));
 }
});
