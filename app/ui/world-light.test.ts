import test from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_OPTIONS} from '../../game/types.ts';
import {worldLight} from './world-light.ts';

test('authored light wins and otherwise follows saved progress on any device',()=>{
 const game={sceneName:'Port at Dusk',scene:1,round:2,options:DEFAULT_OPTIONS};
 assert.equal(worldLight(game),'Dusk');
 assert.equal(worldLight({...game,sceneName:'Moonlit shore',round:14}),'Night');
 const day={...game,sceneName:'Old port'};
 assert.equal(worldLight(day),worldLight(structuredClone(day)));
 assert.notEqual(worldLight(day),worldLight({...day,round:6}));
 assert.notEqual(worldLight(day),worldLight({...day,scene:2}));
});
