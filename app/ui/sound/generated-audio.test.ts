import {test} from 'node:test';
import assert from 'node:assert/strict';
import {playbackClips,validGeneratedUrl,limitAudio,effectStart} from './generated-audio.ts';
test('generated overrides accept stable local URLs and exclude provider and injected URLs',()=>{
 assert.ok(validGeneratedUrl('/api/audio/clips/'+'a'.repeat(64)));assert.ok(validGeneratedUrl('/audio/sfx/hit-1.mp3'));
 for(const url of ['https://fal.media/audio.wav','//attacker.example/x','/api/audio/clips/../secret','/audio/sfx/a.mp3?secret=x',null])assert.equal(validGeneratedUrl(url),false);
});
test('peak limiting lowers loud clips, preserves quiet ones and rejects silence or invalid samples',()=>{
 const loud=new Float32Array([-1,0,1]),quiet=new Float32Array([.1,-.2]);
 assert.ok(limitAudio([loud]));assert.ok(Math.abs(loud[0]+.8)<.00001);assert.ok(limitAudio([quiet]));assert.ok(Math.abs(quiet[0]-.1)<.00001);
 assert.equal(limitAudio([new Float32Array(10)]),false);assert.equal(limitAudio([new Float32Array([NaN])]),false);
});
test('late generated attacks skip silence without cutting off early sounds on either channel',()=>{
 const quiet=new Float32Array(2000),late=quiet.slice();
 late.fill(.4,1450,1650);
 assert.equal(effectStart([quiet,late],1000),1.44);
 assert.equal(effectStart([new Float32Array([.6,.1])],1000),0);
 assert.equal(effectStart([quiet],1000),0);
});


test('explicit sounds apply to all requested variations and exclude music and UI',()=>{
 const recipe={biome:'coast' as const,voices:[],classes:[],seed:'x',chapter:0,
  soundPlan:{prompt:'Quiet waves',requests:[{cue:'steps' as const,prompt:'Squeak'},{cue:'all' as const,prompt:'Bell'}]}};
 const clips=playbackClips(recipe,{all:'bell','step-soft':'squeak'});
 for(const cue of ['step-wood','step-stone','step-water','step-soft'] as const)assert.equal(clips[cue],'squeak');
 const inferred=playbackClips({...recipe,soundPlan:{prompt:'Rainy pier',requests:[]}},{'step-soft':'splash'});
 assert.equal(inferred['step-wood'],'splash');
 assert.equal(clips.hit,'bell');
 assert.equal(clips['v-ooze'],'bell');
 assert.equal(clips['ui-click'],undefined);
 assert.equal(clips.gull,undefined);
 assert.equal(playbackClips(recipe,{all:'bell'})['step-stone'],undefined);
});

test('turn cues cannot replace the whole soundscape and specific requests override broader ones',()=>{
 const recipe={biome:'coast' as const,voices:[],classes:[],seed:'x',chapter:0,
  soundPlan:{prompt:'Quiet waves',requests:[{cue:'step-water' as const,prompt:'Splash'},{cue:'steps' as const,prompt:'Tap'}]}};
 const clips=playbackClips(recipe,{'turn-yours':'ding','step-soft':'tap','step-water':'splash'});
 assert.equal(clips['turn-yours'],'ding');
 assert.equal(clips['v-crab'],undefined);
 assert.equal(clips['step-water'],'splash');
 assert.equal(clips['step-stone'],'tap');
});

test('a universal chapter clip leaves the selected local instruments available for exceptions',()=>{
 const recipe={biome:'coast' as const,voices:[],classes:[],seed:'x',chapter:0,soundOverrides:{steps:'droplets' as const}};
 const clips=playbackClips(recipe,{all:'bell'});
 assert.equal(clips.hit,'bell');
 assert.equal(clips['step-wood'],undefined);
 assert.equal(playbackClips(recipe,{all:'bell','step-soft':'drop'})['step-wood'],'drop');
});
