import {test} from 'node:test';
import assert from 'node:assert/strict';
import {suggestName} from './character-names.ts';
import {freshOwnHero,ownHero} from './own-hero.ts';
import {normalizeGameMasterName} from './game-master.ts';

test('a prefilled name can be rerolled without repeating or changing any other choices',()=>{
 let prior=freshOwnHero();
 for(let i=0;i<100;i++){
  const next=freshOwnHero(prior.name);
  assert.notEqual(prior.name,next.name);
  assert.equal(ownHero(next)?.name,next.name);
  assert.equal(normalizeGameMasterName(next.name),next.name);
  assert.deepEqual({...prior,name:next.name},next);
  prior=next;
 }
});

test('name suggestions honor an explicit character name, or draw on description themes',()=>{
 assert.equal(suggestName('','A game master named Mira, dressed in blue.'),'Mira');
 assert.equal(suggestName('','Name: Amélie Rose'),'Amélie Rose');
 assert.notEqual(suggestName('','A wizard with a cat named Kit'),'Kit');
 let prior='';
 for(let i=0;i<40;i++){
  const next=suggestName(prior,'A sailor who listens to the ocean');
  assert.match(next,/ (Saltwind|Tidewell|Reef|Rainwater)$/);
  assert.notEqual(prior,next);
  prior=next;
 }
});
