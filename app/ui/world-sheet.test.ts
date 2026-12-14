import assert from 'node:assert/strict';
import test from 'node:test';
import {isolatePiece} from './world-sheet.ts';

test('an isolated prop clears its white background without losing the outlined centre',()=>{
 const pixels=new Uint8ClampedArray(64*64*4).fill(255);
 for(let y=6;y<52;y++)for(let x=18;x<46;x++){
  if(y===6||y===51||x===18||x===45)pixels.set([74,26,43,255],(y*64+x)*4);
 }
 assert.deepEqual(isolatePiece(pixels,64),{x:18,y:6,width:28,height:46});
 assert.equal(pixels[3],0);
 assert.equal(pixels[(32*64+32)*4+3],255);
});

test('empty cells, cut-off paintings and layout dividers use the local illustrations',()=>{
 const blank=()=>new Uint8ClampedArray(64*64*4).fill(255);
 assert.equal(isolatePiece(blank(),64),null);
 for(const [x,y,w,h] of [[1,15,24,30],[15,15,46,49],[32,0,1,64],[32,32,5,5]]){
  const pixels=blank();
  for(let row=y;row<y+h;row++)for(let col=x;col<x+w;col++)pixels.set([16,12,18,255],(row*64+col)*4);
  assert.equal(isolatePiece(pixels,64),null);
 }
});
