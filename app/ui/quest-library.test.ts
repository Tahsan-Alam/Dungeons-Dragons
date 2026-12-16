import {test} from 'node:test';
import assert from 'node:assert/strict';
import type {SavedAdventure} from '../../game/library.ts';
import {chapter,matchingQuests,questLibrary,questName,questParty,questStatus} from './quest-library.ts';

function save(id:string,overrides:Partial<SavedAdventure>={}):SavedAdventure{
 return {id,title:id,kind:'solo',status:'playing',createdAt:1,updatedAt:2,pinned:false,archived:false,
  heroName:'Talen',heroClass:'ranger',sceneName:'Forest',scene:0,round:1,yourTurn:true,recordedActions:0,...overrides};
}

test('Camp offers playable saves first and never treats unavailable seats as continuations',()=>{
 const games=[save('stale',{pinned:true,status:'unavailable'}),save('new',{updatedAt:8}),save('camp',{status:'lobby',pinned:true}),
  save('victory',{status:'victory'}),save('defeat',{status:'defeat'}),save('archived',{archived:true,status:'victory'})];
 const library=questLibrary(games);
 assert.deepEqual(library.groups['In progress'].map(g=>g.id),['camp','new']);
 assert.deepEqual(library.groups.Finished.map(g=>g.id),['victory','defeat']);
 assert.equal(library.groups.Unavailable[0].id,'stale');
 assert.equal(library.groups.Archived[0].id,'archived');
 assert.equal(games[0].id,'stale');
});
test('Your turn counts waiting multiplayer moves only, pins stay in their shelf and search crosses shelves',()=>{
 const turn=save('turn',{kind:'online',roomCode:'ABCDEF'}),solo=save('solo',{pinned:true}),old=save('old',{archived:true,pinned:true,taleTitle:'Old mill'});
 const lib=questLibrary([turn,solo,old,save('lobby',{kind:'online',status:'lobby'}),save('waiting',{kind:'online',yourTurn:false})]);
 assert.deepEqual(matchingQuests(lib,'In progress','turn',null),[turn]);
 assert.deepEqual(matchingQuests(lib,'In progress','pinned',null),[solo]);
 assert.deepEqual(matchingQuests(lib,'In progress','all','MILL'),[old]);
 assert.deepEqual(matchingQuests(lib,'Archived','all',' abcdef '),[turn]);
});
test('Old journals fall back to hero and chapter data, and renamed quests keep their titles',()=>{
 const old=save('Talen · Forest',{taleTitle:'The Lantern Road'});
 assert.equal(questName(old),'The Lantern Road');
 assert.equal(questName({...old,title:'A new path'}),'A new path');
 assert.equal(chapter(old),'Chapter I');
 assert.equal(questStatus(old),'Solo');
 assert.equal(questStatus({...old,status:'unavailable'}),'Party unavailable');
});

test('covers put the saved seat first, then other players, then companions',()=>{
 const twin={name:'Talen',heroClass:'ranger' as const,color:'#884422',bot:false};
 const me={...twin,you:true,portrait:'my painting'};
 const bot={...twin,name:'Corin',bot:true};
 const party=[bot,twin,me];
 assert.deepEqual(questParty(save('a',{party})),[me,twin,bot]);
 assert.deepEqual(party,[bot,twin,me]);
 assert.equal(questParty(save('legacy'))[0].name,'Talen');
});
