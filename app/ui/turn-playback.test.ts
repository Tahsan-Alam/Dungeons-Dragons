import assert from 'node:assert/strict';
import test from 'node:test';
import {applyAction,createGame,runBots} from '../../game/engine.ts';
import {appendReplay,newReplay} from '../../game/replay.ts';
import {DEFAULT_OPTIONS} from '../../game/types.ts';
import type {GameState} from '../../game/types';
import {MAX_TURN_STEPS,sharedRollTiming,TURN_STEP_MS,stepsFromCommands,turnSteps} from './turn-playback.ts';

test('Fast shortens routine rolls, leaving extra reading time for falls and death saves',()=>{
 const normal=sharedRollTiming('fast',true,false),big=sharedRollTiming('fast',true,true);
 const save=sharedRollTiming('fast',false,true),watch=sharedRollTiming('watch',true,false);
 assert.ok(normal.tumble+normal.linger<watch.tumble+watch.linger);
 assert.ok(big.linger>normal.linger);assert.ok(save.linger>=big.linger);
 assert.ok(TURN_STEP_MS.fast<TURN_STEP_MS.watch);
 assert.deepEqual(sharedRollTiming('skip',true,true),{tumble:0,linger:0});
});

const party=[{id:'you',name:'Clover',heroClass:'ranger' as const,color:'#9dc3e6',bot:false},{id:'pal',name:'Pip',heroClass:'knight' as const,color:'#cba',bot:true}];
function start(){
 const initial=createGame(party,{...DEFAULT_OPTIONS,companions:1,seed:'playback'});
 return {initial,game:runBots(initial)};
}
const signature=(g:GameState)=>JSON.stringify([g.activeActorId,g.eventSequence,g.actors.map(a=>[a.x,a.y,a.hp])]);

test('a solo turn plays back from the first character who is not you, without repeats, ending on the real state',()=>{
 const {game}=start();
 const frames:GameState[]=[],acted=applyAction(game,'you',{type:'end'});frames.push(acted);
 const final=runBots(acted,g=>frames.push(g));
 const steps=turnSteps(frames,final,'you');
 assert.ok(steps.length>1,'other characters acted');
 const first=steps[0].actors.find(a=>a.id===steps[0].activeActorId)!;
 assert.ok(first.bot||first.enemy,'the playback starts with someone else');
 assert.equal(steps.at(-1),final,'the table ends on the authoritative state');
 for(let i=1;i<steps.length;i++)assert.notEqual(signature(steps[i]),signature(steps[i-1]));
 assert.ok(steps.length<=MAX_TURN_STEPS);
});

test('online, the steps are rebuilt from the accepted commands and must reach the state the server sent',()=>{
 const {initial,game}=start();
 const replay=appendReplay(newReplay(initial),{type:'action',playerId:'you',action:{type:'end'}});
 const final=runBots(applyAction(game,'you',{type:'end'},false));
 const steps=stepsFromCommands(game,replay.commands,final,'you');
 assert.ok(steps.length>1);assert.equal(steps.at(-1),final);
 // A state the commands do not lead to is shown directly, never replaced by a guess.
 const elsewhere={...final,eventSequence:final.eventSequence+5};
 assert.deepEqual(stepsFromCommands(game,replay.commands,elsewhere,'you'),[]);
 assert.deepEqual(stepsFromCommands(game,[],final,'you'),[]);
});

test('your own move alone is not played back',()=>{
 const {game}=start();
 const me=game.actors.find(a=>a.playerId==='you')!;
 const to=[{x:me.x+1,y:me.y},{x:me.x,y:me.y+1},{x:me.x,y:me.y-1}].find(p=>{try{applyAction(game,'you',{type:'move',...p});return true}catch{return false}})!;
 const acted=applyAction(game,'you',{type:'move',...to});
 assert.deepEqual(turnSteps([acted],acted,'you'),[]);
});
