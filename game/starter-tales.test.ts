import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseStory} from './creation.ts';
import {STARTER_PAGES} from './starter-tales.ts';

test('Camp offers distinct playable, three-chapter tales with no generated assets required',()=>{
 const seen=new Set<string>();
 for(const page of STARTER_PAGES){
  assert.equal(page.length,3);
  for(const story of page){
   assert.ok(!seen.has(story.title));
   seen.add(story.title);
   assert.deepEqual(parseStory(story),story);
   assert.equal(story.locations.length,3);
   assert.equal(story.art,undefined);
  }
 }
});
