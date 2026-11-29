import {test} from 'node:test';
import assert from 'node:assert/strict';
import {planSounds,parseSoundRecipe,recipeForGame} from './sound-pack.ts';
import {createGame} from './engine.ts';
import {DEFAULT_OPTIONS} from './types.ts';
import {existsSync} from 'node:fs';
import {SfxService} from '../server/sfx-service.ts';
import {MemorySfxMedia,MemorySfxStore} from '../server/sfx-store.ts';
import {BudgetLedger,MemoryLedger} from '../server/ai-ledger.ts';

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
