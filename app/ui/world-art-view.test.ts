import {test} from 'node:test';
import assert from 'node:assert/strict';
import {flatEnough,styleScore} from './world-art-view.ts';

/** An image of flat colour blocks with dark outlines, like the curated art. */
function flatArt(w:number,h:number){
 const data=new Uint8ClampedArray(w*h*4),colours=[[96,128,98],[201,176,120],[135,189,207],[38,52,47]];
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=(y*w+x)*4,block=(Math.floor(x/40)+Math.floor(y/30))%3,edge=x%40===0||y%30===0;
  const [r,g,b]=edge?colours[3]:colours[block];data.set([r,g,b,255],i);
 }
 return data;
}
/** A photo-like image: smooth light, many tones, and grain. */
function photoLike(w:number,h:number){
 const data=new Uint8ClampedArray(w*h*4);let seed=7;const rnd=()=>{seed=(seed*16807)%2147483647;return seed/2147483647};
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=(y*w+x)*4,v=Math.sin(x*.07)*40+Math.cos(y*.05)*30+(rnd()-.5)*36;
  data.set([120+v+x*.2,100+v*.8,80+v*.6-y*.1,255],i);
 }
 return data;
}

test('flat colour art passes the style gate and photo-like pictures fail it',()=>{
 const flat=styleScore(flatArt(200,112),200,112),photo=styleScore(photoLike(200,112),200,112);
 assert.ok(flatEnough(flat),JSON.stringify(flat));
 assert.ok(!flatEnough(photo),JSON.stringify(photo));
 assert.ok(flat.palette>.9&&photo.palette<.6);
});

test('a cut-out figure is scored on its own pixels, not the cleared background',()=>{
 const w=100,h=100,data=photoLike(w,h);
 // Clear everything but a small flat patch: only the patch counts.
 for(let i=0;i<w*h;i++){const x=i%w,y=Math.floor(i/w);if(x>30&&x<70&&y>30&&y<70)data.set([96,128,98,255],i*4);else data[i*4+3]=0;}
 assert.ok(flatEnough(styleScore(data,w,h,true)));
 assert.deepEqual(styleScore(new Uint8ClampedArray(16),2,2,true),{smooth:0,palette:0},'nothing opaque scores nothing');
});
