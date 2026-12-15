import {test} from 'node:test';
import assert from 'node:assert/strict';
import {OWN_HERO_DEFAULT} from './own-hero.ts';
import {HERO_LIMIT,savedHeroes} from './saved-heroes.ts';

test('the device library retains distinct editable versions, without invalid portraits or room details',()=>{
 const hero={...OWN_HERO_DEFAULT,name:'Peregrine',who:'A retired bell keeper.',paintDescription:'Braids and freckles',presentation:'feminine',lookSeed:11};
 const portrait='a'.repeat(32);
 const entries=savedHeroes([null,{name:''},{...hero,token:'private'},hero,{...hero,lookSeed:12},
  {...hero,mode:'paint',portrait,paintings:[portrait,'invalid']},{...hero,mode:'paint',portrait:'https://example.invalid/image'}]);
 assert.equal(entries.length,3);
 assert.deepEqual(entries[0],hero);
 assert.equal(entries[1].lookSeed,12);
 assert.equal(entries[2].portrait,portrait);
 assert.deepEqual(entries[2].paintings,[portrait]);
 assert.equal(savedHeroes(Array.from({length:100},(_,i)=>({...hero,lookSeed:i}))).length,HERO_LIMIT);
 assert.deepEqual(savedHeroes({}),[]);
});
