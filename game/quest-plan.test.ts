import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseStory,type StoryBlueprint} from './creation.ts';
import {questPlan} from './quest-plan.ts';
import {builtInTale} from './lore.ts';
import {TALES} from './presets.ts';

test('the Lantern Road premise agrees with the selected chapter count and keeps custom writing intact',()=>{
 const world=TALES[0].story;
 for(const [length,first] of [['short','One'],['standard','Three'],['long','Five']] as const){
  const {story,summary}=questPlan(world,length);
  assert.equal(builtInTale(story),'lantern');assert.ok(parseStory(story));
  assert.ok(story.synopsis.startsWith(first));assert.equal(summary,'');
 }
 const edited={...world,synopsis:'Find the lost light.'};
 assert.equal(questPlan(edited,'short').story,edited);
 assert.equal(questPlan(TALES[1].story,'long').story,TALES[1].story);
});
test('a shorter quest previews the actual enemies, events and structures it can hold, without losing the reviewed world',()=>{
 const world:StoryBlueprint={...TALES[1].story,locations:['One','Two','Three','Four','Five'],
  encounters:[1,2,3,4,5].map(chapter=>({chapter,enemies:[{name:`Beast ${chapter}`,art:'moss-goblin',role:'melee'}],event:{kind:'relief',name:`Dawn ${chapter}`,description:'Light ripples.'}})),
  structures:[1,2].map(chapter=>({chapter,recipe:{name:`Tower ${chapter}`,rooms:[{name:'Hall',description:'A quiet hall.',entrance:'door',terrain:'stone',parent:-1,guarded:false}]}}))};
 assert.ok(parseStory(world));
 const short=questPlan(world,'short');
 assert.ok(parseStory(short.story));
 assert.match(short.summary,/3 of 5 enemy groups, 1 of 5 events, 1 of 2 structures/);
 assert.match(short.summary,/Choose Long/);
 assert.deepEqual(short.story.locations,['Five']);
 assert.equal(short.route[0].place,'Five');
 assert.equal(short.route[0].chapter?.event?.name,'Dawn 5');
 assert.equal(short.route.length,1);assert.equal(questPlan(world,'standard').route.length,3);
 assert.equal(short.story.structures?.length,1);
 assert.equal(short.story.structures?.[0].chapter,1);
 assert.equal(questPlan(world,'long').story,world);
 assert.equal(world.structures?.length,2);
});
