import {test} from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {GUISES,INSPIRATIONS,nextRoll,rollMaster,type Guise} from './creator-rolls.ts';
import {gameMasterProfile,gameMasterStoryProfile} from './game-master.ts';
import {creationFixture,parseCreationRequest,parseCreationResult,parseNarrator,parseHero,parseStory,type CreationRequest} from './creation.ts';

const request:CreationRequest={action:'master',scope:'studio',requestId:'first',enabled:false,prompt:'',message:'',traits:{},history:[]};

test('one clown prompt produces four distinct portraits without losing the name or changing the rules',()=>{
 for(let first=0;first<INSPIRATIONS.length;first++){
  let roll=first,previous:Guise|undefined;
  const faces=new Set();
  for(let i=0;i<4;i++){
   const input={...request,roll,message:'Pip',prompt:'An annoying, funny clown',narrator:gameMasterProfile('steady','Pip',previous)};
   assert.ok(parseCreationRequest(input));
   const {master,reply}=creationFixture(input);
   assert.ok(master);assert.equal(master.name,'Pip');
   assert.equal(master.disposition,'mischievous');
   assert.ok(parseCreationResult({master,reply},input));
   faces.add(master.guise);previous=master.guise;roll=nextRoll(roll);
  }
  assert.equal(faces.size,4);
 }
 const chosen=rollMaster('Pip','A funny clown',1,'severe');
 assert.equal(chosen.disposition,'severe');
 assert.equal(rollMaster('Pip','',1).name,'Pip');
 assert.notDeepEqual(rollMaster('','',0),rollMaster('','',1));
});

test('illustrated Game Masters round-trip as fixed profiles, with display names kept out of play prompts',()=>{
 for(const guise of GUISES){
  const narrator=gameMasterProfile('steady','A private name',guise);
  assert.ok(existsSync(new URL('../public/art/guides/'+guise+'.webp',import.meta.url)));
  assert.deepEqual(parseNarrator(narrator),narrator);
  assert.equal(gameMasterStoryProfile(narrator)?.displayName,undefined);
  assert.equal(gameMasterStoryProfile(narrator)?.guise,guise);
  const painted={...narrator,portrait:'a'.repeat(32)};
  assert.deepEqual(parseNarrator(painted),painted);
  assert.equal(gameMasterStoryProfile(painted)?.portrait,undefined);
  assert.equal(parseNarrator({...narrator,portrait:'https://example.org'}),null);
  assert.equal(parseNarrator({...narrator,speakingStyle:['Untrusted']}),null);
  assert.equal(parseNarrator({...narrator,guise:'../other'}),null);
 }
 const master={name:'Pip',disposition:'steady',guise:'jester'};
 for(const change of [{guise:'https://example.org'},{name:'<b>'},{disposition:'random'},{hp:999},{svg:'<svg/>'}]){
  assert.equal(parseCreationResult({master:{...master,...change},reply:'Hi'},request),null);
 }
 for(const roll of [-1,1.2,INSPIRATIONS.length,'1',{}])assert.equal(parseCreationRequest({...request,roll}),null);
});

test('repeating the same or empty brief varies hero and world drafts and preserves requested details',()=>{
 for(const blank of [true,false]){
  const worlds=new Set(),heroes=new Set();
  let roll=nextRoll();
  for(let i=0;i<INSPIRATIONS.length;i++){
   const common={...request,narrator:gameMasterProfile('compassionate'),roll};
   const beforeWorld=parseCreationRequest({...common,action:'hero',prompt:blank?'':'A mage named Rook'});
   assert.ok(beforeWorld);
   const hero=creationFixture(beforeWorld).hero;
   assert.ok(hero&&parseHero(hero));heroes.add(hero.background);
   const story=creationFixture({...common,action:'story',prompt:blank?'':'An island named Veyra. Chapter 1 has a tower called The Spire.'}).story;
   assert.ok(story&&parseStory(story));worlds.add(story.title);
   if(!blank){
    assert.equal(hero.name,'Rook');assert.equal(hero.heroClass,'mage');
    assert.equal(story.world,'Veyra');assert.equal(story.biome,'coast');
    assert.equal(story.structures?.[0].recipe.name,'The Spire');
   }
   assert.deepEqual(creationFixture(beforeWorld).hero,hero);
   roll=nextRoll(roll);
  }
  assert.equal(worlds.size,INSPIRATIONS.length);assert.equal(heroes.size,INSPIRATIONS.length);
 }
});

test('a short generated temperament survives play prompts without changing the rules or exposing names',()=>{
 const master={name:'Pip',guise:'jester',disposition:'steady',temperament:'Softly sardonic'};
 const result=parseCreationResult({master,reply:'A quiet welcome.'},request);
 assert.equal(result?.master?.temperament,master.temperament);
 const profile=gameMasterProfile('steady','Private','jester',master.temperament);
 assert.deepEqual(parseNarrator(profile),profile);
 const speaker=gameMasterStoryProfile(profile);
 assert.equal(speaker?.temperament,master.temperament);
 assert.equal(speaker?.displayName,undefined);
 assert.equal(speaker?.disposition,'steady');
 for(const temperament of ['','<script>','Too many words in this description','x'.repeat(41),false]){
  assert.equal(parseNarrator({...profile,temperament}),null);
  assert.equal(parseCreationResult({master:{...master,temperament},reply:'Hello'},request),null);
 }
 assert.equal(creationFixture({...request,prompt:'A sarcastic, curious elf'}).master?.temperament,'Sarcastic and curious');
});
