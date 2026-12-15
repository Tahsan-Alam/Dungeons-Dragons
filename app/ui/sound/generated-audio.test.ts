import {test} from 'node:test';
import assert from 'node:assert/strict';
import {validGeneratedUrl,limitAudio,effectStart} from './generated-audio.ts';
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
