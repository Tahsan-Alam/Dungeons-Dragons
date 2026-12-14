import assert from 'node:assert/strict';
import test from 'node:test';
import {deliveryFor,forListening,pickVoice,rankVoices,scoreVoice,speechChunks,voiceLabel,type DeviceVoice} from './narrator-voice.ts';
import {speechRequest,speechVoiceFor,SPEECH_VOICE} from '../../server/ai-speech.ts';

const windows:DeviceVoice[]=[
 {name:'Microsoft David - English (United States)',lang:'en-US',default:true},
 {name:'Microsoft Zira - English (United States)',lang:'en-US'},
 {name:'Microsoft Aria Online (Natural) - English (United States)',lang:'en-US'},
 {name:'Microsoft Ryan Online (Natural) - English (United Kingdom)',lang:'en-GB'},
 {name:'Microsoft Hedda - German (Germany)',lang:'de-DE'},
];

test('the most natural English voice wins over the old system voices', () => {
 assert.match(pickVoice(windows)!.name,/Natural/);
 assert.ok(scoreVoice(windows[2])>scoreVoice(windows[0]));
 assert.ok(rankVoices(windows).every(v=>v.lang.startsWith('en')),'only English voices are listed');
});

test('each personality leans to a lower or higher voice and has its own pace', () => {
 assert.match(pickVoice(windows,'severe')!.name,/Ryan/);
 assert.match(pickVoice(windows,'compassionate')!.name,/Aria/);
 assert.ok(deliveryFor('severe').pitch<deliveryFor('mischievous').pitch);
 assert.equal(deliveryFor('unknown').rate,deliveryFor(null).rate);
});

test('a chosen voice is kept while the device has it', () => {
 assert.equal(pickVoice(windows,'severe','Microsoft Zira - English (United States)')!.name,'Microsoft Zira - English (United States)');
 assert.match(pickVoice(windows,'severe','A voice from another device')!.name,/Ryan/);
 assert.equal(pickVoice([]),undefined);
});

test('an elder narrator prefers the intended device voice and allows a manual override',()=>{
 const choices=[{name:'Google UK English Female',lang:'en-GB',default:true},{name:'Google UK English Male',lang:'en-GB'}];
 assert.equal(pickVoice(choices,'elder-man'),choices[1]);
 assert.equal(pickVoice(choices,'elder-woman'),choices[0]);
 assert.equal(pickVoice(choices,'elder-man',choices[0].name),choices[0]);
 assert.equal(pickVoice(windows.slice(0,3),'elder-man'),windows[0]);
 assert.ok(deliveryFor('elder-man').rate<deliveryFor('light').rate);
 assert.ok(deliveryFor('elder-man').pitch<deliveryFor('light').pitch);
});

test('lines are written for the ear', () => {
 assert.equal(forListening('Ada hits the wolf for 7 damage. (d20: 14)'),'Ada hits the wolf for 7 damage.');
 assert.equal(forListening('Heals 1d4 + 2 HP — and AC 12 · ready'),'Heals a 4-sided die + 2 health, and armour 12. ready');
 assert.equal(forListening('“The lantern…”'),'The lantern...');
});

test('long lines are split at sentence ends into short spoken pieces', () => {
 const long=Array.from({length:12},(_,i)=>`Sentence number ${i} walks along the road.`).join(' ');
 const pieces=speechChunks(long,120);
 assert.ok(pieces.length>1);
 assert.ok(pieces.every(p=>p.length<=120));
 assert.equal(pieces.join(' '),forListening(long));
 assert.deepEqual(speechChunks('Short.'),['Short.']);
});

test('short labels for the settings list', () => {
 assert.equal(voiceLabel(windows[2]),'Aria (Natural)');
 assert.equal(voiceLabel({name:'Google UK English Female',lang:'en-GB'}),'UK English Female');
});

test('paid speech keeps one voice unless personality voices are switched on', () => {
 assert.equal(speechVoiceFor('severe',false),SPEECH_VOICE);
 assert.equal(speechVoiceFor(undefined,true),SPEECH_VOICE);
 assert.equal(speechVoiceFor('severe',true),'ash');
 assert.equal(speechVoiceFor('steady',true),'cedar');
 assert.equal(speechRequest('Hello.','',100,'verse').response.audio.output.voice,'verse');
 assert.equal(speechRequest('Hello.').response.audio.output.voice,SPEECH_VOICE);
});
