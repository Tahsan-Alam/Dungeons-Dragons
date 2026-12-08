import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fitsShape,silhouette} from './shape-check.ts';

/* Synthetic silhouettes. The thresholds were calibrated December 2026 on 50 real pictures — the curated creatures, the
   LoRA training heroes and Game Masters, and a robed "Prism Slime" the painter produced for a blob request — with every
   humanoid failing the blob check and blobs (one with an antenna) passing. These keep the same cases in the tests. */
type Paint=(x:number,y:number)=>boolean;
function draw(w:number,h:number,inside:Paint){
 const data=new Uint8ClampedArray(w*h*4);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(inside(x,y))data.set([90,160,180,255],(y*w+x)*4);
 return silhouette(data,w,h)!;
}
const ellipse=(cx:number,cy:number,rx:number,ry:number):Paint=>(x,y)=>((x-cx)/rx)**2+((y-cy)/ry)**2<=1;
const rect=(x0:number,y0:number,x1:number,y1:number):Paint=>(x,y)=>x>=x0&&x<=x1&&y>=y0&&y<=y1;
const any=(...parts:Paint[]):Paint=>(x,y)=>parts.some(p=>p(x,y));

const blob=draw(200,200,ellipse(100,110,80,70));
const antennaBlob=draw(200,200,any(ellipse(100,120,80,62),rect(98,30,102,60),ellipse(100,28,6,6)));
// Head, narrow neck, wide shoulders and robe, two legs: a person.
const person=draw(200,260,any(ellipse(100,40,24,26),rect(94,64,106,76),rect(58,76,142,180),rect(70,180,92,250),rect(108,180,130,250)));
// A robed figure on one hem, an arm out holding an orb: the painted "slime" that must never stand in for a blob.
const robed=draw(240,260,any(ellipse(120,60,40,38),rect(80,90,160,240),rect(30,120,80,135),ellipse(28,120,18,18)));
const hound=draw(300,160,any(ellipse(150,70,110,35),rect(60,90,72,150),rect(90,90,102,150),rect(200,90,212,150),rect(228,90,240,150),ellipse(262,48,22,18)));

test('a blob passes, even with an antenna; people, robed figures and hounds do not',()=>{
 assert.ok(fitsShape('blob',blob),JSON.stringify(blob));
 assert.ok(fitsShape('blob',antennaBlob),JSON.stringify(antennaBlob));
 assert.ok(!fitsShape('blob',person),JSON.stringify(person));
 assert.ok(!fitsShape('blob',robed),JSON.stringify(robed));
 assert.ok(!fitsShape('blob',hound),JSON.stringify(hound));
});

test('a four-legged creature passes as one; a person on two legs does not',()=>{
 assert.ok(fitsShape('quadruped',hound),JSON.stringify(hound));
 assert.ok(!fitsShape('quadruped',person),JSON.stringify(person));
});

test('no shape asked for, or a humanoid one, puts no limit on the body',()=>{
 for(const s of [blob,person,robed,hound]){assert.ok(fitsShape(undefined,s));assert.ok(fitsShape('humanoid',s));}
 assert.equal(silhouette(new Uint8ClampedArray(16),2,2),null,'no figure, no silhouette');
});
