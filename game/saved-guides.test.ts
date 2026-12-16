import test from 'node:test';
import assert from 'node:assert/strict';
import {GUIDE_LIMIT,parseGuides,rememberGuide,type SavedGuide} from './saved-guides.ts';

const guide:SavedGuide={guise:'jester',name:'Bells',personality:'mischievous',prompt:'A clever clown',sample:'Welcome!'};
test('changing a saved voice updates one guide and keeps its collection id',()=>{
 const original=rememberGuide([],guide)!;
 const changed=rememberGuide(original,{...guide,masterVoice:'elder-man'})!;
 assert.equal(changed.length,1);
 assert.equal(changed[0].id,original[0].id);
 assert.equal(parseGuides(JSON.parse(JSON.stringify(changed)))[0].masterVoice,'elder-man');
 assert.equal(parseGuides([{...changed[0],masterVoice:'nonsense'}])[0].masterVoice,undefined);
 assert.equal(rememberGuide(changed,guide)![0].masterVoice,undefined);
});
test('guide storage accepts only bounded text and validated portrait IDs',()=>{
 const [saved,...others]=parseGuides([{...guide,id:'1',portrait:'http://untrusted',prompt:'🌙'.repeat(3001),image:'bytes'},
  {...guide,id:'1'},{...guide,id:'2',guise:'../invalid'},null]);
 assert.equal(others.length,0);
 assert.equal(saved.prompt,'🌙'.repeat(3000));
 assert.equal(saved.portrait,undefined);
 assert.ok(!('image' in saved));
});
test('a duplicate moves to the front without displacing another creation at capacity',()=>{
 const guides=parseGuides(Array.from({length:GUIDE_LIMIT},(_,index)=>({...guide,id:String(index),name:'Bells '+index})));
 assert.equal(rememberGuide(guides,guide),null);
 const next=rememberGuide(guides,{...guide,name:'Bells 17'})!;
 assert.equal(next[0].id,'17');
 assert.equal(next.length,GUIDE_LIMIT);
 assert.deepEqual(parseGuides(JSON.parse(JSON.stringify(next))),next);
});
