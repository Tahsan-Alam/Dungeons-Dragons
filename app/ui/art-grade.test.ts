import {test} from 'node:test';
import assert from 'node:assert/strict';
import {GAME_GRADE,gradeColours,palette} from './art-grade.ts';

/** A smooth diagonal gradient from deep red to bright cyan: the opposite of the game's flat colour. */
function gradient(w:number,h:number){
 const data=new Uint8ClampedArray(w*h*4);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const t=(x+y)/(w+h-2),i=(y*w+x)*4;data.set([Math.round(230*(1-t)),Math.round(40+200*t),Math.round(20+235*t),255],i);}
 return data;
}
const colours=(data:Uint8ClampedArray)=>new Set(Array.from({length:data.length/4},(_,i)=>`${data[i*4]},${data[i*4+1]},${data[i*4+2]}`)).size;
const hsl=(r:number,g:number,b:number)=>{r/=255;g/=255;b/=255;const mx=Math.max(r,g,b),mn=Math.min(r,g,b),l=(mx+mn)/2,d=mx-mn;return {s:d===0?0:l>.5?d/(2-mx-mn):d/(mx+mn),l};};

test('the colour rule turns gradients into a few flat colours, muted and evenly lit',()=>{
 const data=gradient(120,80);
 assert.ok(colours(data)>150,'a real gradient to start with');
 gradeColours(data);
 assert.ok(colours(data)<=GAME_GRADE.colours,`at most ${GAME_GRADE.colours} flat colours, got ${colours(data)}`);
 for(let i=0;i<data.length;i+=4){
  const {s,l}=hsl(data[i],data[i+1],data[i+2]);
  assert.ok(s<=GAME_GRADE.maxSaturation+.02,`saturation ${s.toFixed(2)} is muted`);
  assert.ok(l>=GAME_GRADE.light[0]-.02&&l<=GAME_GRADE.light[1]+.02,`lightness ${l.toFixed(2)} stays in the even range`);
 }
});

test('the picture keeps what it shows: a red area stays red, a blue area blue',()=>{
 const w=40,h=20,data=new Uint8ClampedArray(w*h*4);
 for(let i=0;i<w*h;i++)data.set(i%w<20?[200,30,30,255]:[30,60,200,255],i*4);
 gradeColours(data);
 const left=[data[0],data[1],data[2]],right=[data[(w-1)*4],data[(w-1)*4+1],data[(w-1)*4+2]];
 assert.ok(left[0]>left[2]+40,`left is still red: ${left}`);assert.ok(right[2]>right[0]+40,`right is still blue: ${right}`);
});

test('a cut-out figure is graded on its own pixels; the cleared background stays clear',()=>{
 const w=20,h=20,data=gradient(w,h);
 for(let i=0;i<w*h;i++)if(i%w<5)data[i*4+3]=0;
 const before=data.slice();
 gradeColours(data,{opaqueOnly:true});
 for(let i=0;i<w*h;i++)if(i%w<5)assert.deepEqual([...data.slice(i*4,i*4+4)],[...before.slice(i*4,i*4+4)]);
 assert.deepEqual(palette(new Uint8ClampedArray(8),4,true),[],'nothing opaque, no palette');
});
