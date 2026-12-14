import {test} from 'node:test';
import assert from 'node:assert/strict';
import {creationFixture,fitStoryToLength,parseStory,worldPresentation,type CreationRequest,type StoryBlueprint} from './creation.ts';
import {gameMasterProfile} from './game-master.ts';
import {themeForStory,chooseWorldTheme,parseWorldTheme} from './world-theme.ts';

const input:CreationRequest={scope:'test',requestId:'theme',enabled:false,action:'story',prompt:'',message:'',history:[],traits:{},narrator:gameMasterProfile('steady')};
const draft=(prompt:string)=>creationFixture({...input,prompt}).story!;
const revise=(story:StoryBlueprint,message:string)=>creationFixture({...input,action:'guide',focus:'story',draftVersion:1,story,message}).guide!.proposal!.story!;

test('whole-world art directions produce reusable objects and themed local encounters even without painting',()=>{
 const candy=draft('Make the world candy-themed with candy assets.');
 assert.equal(candy.visualTheme?.motif,'candy');
 assert.match(candy.visualTheme!.tree,/lollipop/);
 assert.match(candy.visualTheme!.wall,/chocolate/);
 assert.match(candy.visualTheme!.rock,/gumdrop/);
 assert.match(candy.visualTheme!.chest,/candy box/);
 assert.match(candy.locations[0],/Peppermint/);
 assert.match(candy.synopsis,/peppermint trees/);
 assert.doesNotMatch(candy.synopsis,/make the world|candy assets/i);
 assert.match(draft('A candy world with a stolen crown.').synopsis,/stolen crown/);
 assert.deepEqual(candy.encounters?.[0].enemies.map(enemy=>enemy.name),['Gummy Slime','Peppermint Imp','Licorice Goblin']);
 assert.deepEqual(parseStory(JSON.parse(JSON.stringify(fitStoryToLength(candy,1)))),candy);
 const specific=draft('A candy world. An enemy called Fire Spirit with blue eyes.');
 assert.equal(specific.encounters?.[0].enemies[0].name,'Fire Spirit');
 const peaceful=draft('A candy world without any monsters.');
 assert.deepEqual(peaceful.encounters,[]);
 assert.equal(peaceful.visualTheme?.motif,'candy');
 assert.equal(chooseWorldTheme('A world themed around candy')?.motif,'candy');
 assert.equal(chooseWorldTheme('Make the world entirely out of candy')?.motif,'candy');
 const custom={...candy.visualTheme!,motif:'wild' as const,tree:'tree of braided chocolate'};
 assert.deepEqual(chooseWorldTheme('A candy world with chocolate trees',custom),{...custom,motif:'candy'});
});

test('visual plans survive revisions independently of colour and sound and can be replaced or removed',()=>{
 const candy=draft('Candyland');
 const recolored=revise(candy,'Make the world entirely pink.');
 const edited=revise(recolored,'Make all sound effects bells.');
 assert.equal(edited.worldColor,'pink');
 assert.equal(edited.soundTheme,'bell');
 assert.deepEqual(edited.visualTheme,candy.visualTheme);
 const changed=revise(edited,'Change it to a futuristic city.');
 assert.equal(changed.visualTheme?.motif,'tech');
 assert.equal(changed.worldColor,'pink');
 const restored=revise(changed,'Reset the visual theme.');
 assert.equal(restored.visualTheme,undefined);
 assert.equal(themeForStory(parseStory(JSON.parse(JSON.stringify(restored)))!),undefined);
 assert.equal(themeForStory(revise(restored,'Give the villain a pet frog.')),undefined);
 const fresh=revise(restored,'A new underwater civilization.');
 assert.equal(fresh.visualTheme?.motif,'reef');
 assert.equal(fresh.defaultScenery,undefined);
 assert.equal(chooseWorldTheme('A haunted toy store')?.name,'Haunted toys');
 assert.equal(chooseWorldTheme('An origami-themed world')?.tree,'branching origami tree');
});

test('individual props, people and exclusions do not recolor a normal setting',()=>{
 for(const prompt of ['A child buys candy in a forest.','A castle with a candy-themed door.','No candy assets, please.',
  'A candy cane in a snowy wood.','A knight carries a crystal sword.','A shop selling futuristic gadgets.','A non-magical city.','A purple-themed world.']){
  const story=draft(prompt);
  assert.equal(story.visualTheme,undefined,prompt);
  assert.equal(themeForStory(story),undefined,prompt);
 }
});

test('legacy candy geography is recognized without mutating a save or needing image bytes',()=>{
 const base=draft('A kingdom of towers.');
 const legacy={...base,locations:['Peppermint Fen','Lollipop Ridge'],synopsis:'The imp picks its way through sugarcane reeds.'};
 assert.equal(themeForStory(legacy)?.motif,'candy');
 assert.equal(themeForStory({...base,locations:['Gumdrop Gate','Peppermint Court']})?.motif,'candy');
 assert.equal(themeForStory({...base,locations:['Peppermint Fen']})?.motif,'candy');
 assert.equal(themeForStory({} as StoryBlueprint),undefined);
 assert.equal(legacy.visualTheme,undefined);
 assert.equal(themeForStory(worldPresentation(legacy,'Reset the theme.')),undefined);
});

test('shared plans accept closed, bounded data and keep the ground darker than foreground art',()=>{
 const base=draft('A crystal world.');
 const theme=base.visualTheme!;
 assert.equal(theme.motif,'crystal');
 for(const bad of [{ground:'url(https://bad)'},{tree:'<svg/>'},{wall:'a'.repeat(81)},{motif:'magic'},{name:' '},
  {chest:null},{water:'#123'},{accent:'red'},{hover:'open'},{rock:[]},{highlight:'#ababab00'}]){
  assert.equal(parseStory({...base,visualTheme:{...theme,...bad}}),null);
 }
 assert.equal(parseStory({...base,defaultScenery:true}),null);
 assert.equal(themeForStory({...base,visualTheme:{...theme,ground:'url(fake)'}}),undefined);
 const adjusted=parseWorldTheme({...theme,ground:'#ffffff',accent:'#000000',highlight:'#000000'})!;
 assert.equal(adjusted.ground,'#565656');
 assert.equal(adjusted.accent,'#878787');
 assert.equal(adjusted.highlight,'#bcbcbc');
});
