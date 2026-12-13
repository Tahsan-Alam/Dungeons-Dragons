'use client';
import {useEffect,useRef} from 'react';
import {random} from '../../game/seed';

const TAU=2*Math.PI;
const size=600;
const seed={rng:82147};
const stars=Array.from({length:185},()=>({
 angle:random(seed)*TAU, distance:random(seed), speed:.6+random(seed)*.8, light:random(seed)
}));

// Bake the clouds once. Only the layers, sparks and compass need to move each frame.
let clouds:HTMLCanvasElement|undefined;
function nebula(){
 if(clouds)return clouds;
 const sheet=document.createElement('canvas');
 sheet.width=sheet.height=420;
 const brush=sheet.getContext('2d')!;
 const image=brush.createImageData(sheet.width,sheet.height);
 const grid=Float32Array.from({length:128*128},()=>random(seed)-.5);
 function noise(x:number,y:number){
  const u=Math.floor(x),v=Math.floor(y),f=x-u,g=y-v;
  const a=f*f*(3-2*f),b=g*g*(3-2*g);
  const i=u&127,j=(u+1)&127,k=(v&127)*128,l=((v+1)&127)*128;
  return (grid[k+i]*(1-a)+grid[k+j]*a)*(1-b)+(grid[l+i]*(1-a)+grid[l+j]*a)*b;
 }
 const mist=(x:number,y:number)=>noise(x,y)+.56*noise(x*2.1,y*2.1)+.3*noise(x*4,y*4)+.16*noise(x*8,y*8);
 for(let i=0;i<image.data.length;i+=4){
  const x=(i/4%sheet.width)*2/sheet.width-1,y=Math.floor(i/4/sheet.width)*2/sheet.height-1;
  const r=Math.sqrt(x*x+y*y);
  if(r>=1)continue;
  // Wind a distorted noise field into two wispy, uneven spiral arms.
  const twist=4.8*r+.64*mist(3*x,3*y);
  const u=x*Math.cos(twist)-y*Math.sin(twist),v=x*Math.sin(twist)+y*Math.cos(twist);
  const w=v+.21*mist(5*u,5*v);
  const dust=mist(13*u,17*w)+.18*mist(48*x,48*y);
  const strand=w+.085*dust;
  const glow=Math.exp(-Math.abs(strand)*8)+.45*Math.exp(-Math.abs(strand-.18)*24);
  const light=(.13+glow)*Math.max(0,.85+dust*1.7)*Math.min(1,(1-r)*3.3);
  const blue=Math.max(0,Math.min(1,.5+u*1.2+dust*.5));
  image.data[i]=light*(24+blue*91)+light**3*31;
  image.data[i+1]=light*(181-blue*103)+light**3*22;
  image.data[i+2]=light*244;
  image.data[i+3]=255;
 }
 brush.putImageData(image,0,0);
 clouds=sheet;
 return sheet;
}

function draw(ctx:CanvasRenderingContext2D,t:number,energy:number){
 const radius=size/2;
 ctx.save();
 ctx.fillStyle='#080f21';ctx.fillRect(0,0,size,size);
 ctx.translate(radius,radius);
 ctx.globalCompositeOperation='lighter';
 for(const [angle,scale,alpha] of [[t*.32,1,.91],[1.9-t*.16,.77+.08*Math.sin(t),.48]]){
  ctx.save();ctx.rotate(angle);ctx.globalAlpha=alpha;
  const r=radius*scale;
  ctx.drawImage(nebula(),-r,-r,r*2,r*2);
  ctx.restore();
 }
 for(const star of stars){
  const d=(1+star.distance-(t*.045*star.speed)%1)%1;
  const angle=star.angle-4*d+t*.18;
  const r=radius*Math.sqrt(d),x=r*Math.cos(angle),y=r*Math.sin(angle);
  ctx.globalAlpha=.63+.34*Math.sin(star.angle+t*2*star.speed);
  ctx.fillStyle=star.light>.65?'#ffbf68':'#b7e3ff';
  const s=.6+star.light**4*1.9;
  ctx.beginPath();ctx.arc(x,y,s,0,TAU);ctx.fill();
  if(star.light>.93){
   ctx.fillRect(x-7,y-.65,14,1.3);ctx.fillRect(x-.65,y-7,1.3,14);
  }
  if(energy>.15&&star.light>.6){
   ctx.globalAlpha*=energy*.72;
   ctx.strokeStyle='#ffc277';ctx.lineWidth=s*.65;
   ctx.beginPath();ctx.arc(0,0,r,angle-.17*energy,angle);ctx.stroke();
  }
 }

 const pulse=.5+.5*Math.sin(t*1.6);
 ctx.globalAlpha=.95;
 ctx.scale(1+energy*.22+pulse*.05,1+energy*.22+pulse*.05);
 const glow=ctx.createRadialGradient(0,0,0,0,0,160);
 glow.addColorStop(0,'#fff0b5');glow.addColorStop(.16,'#ffb858b0');
 glow.addColorStop(.5,'#fc932833');glow.addColorStop(1,'#400e0000');
 ctx.fillStyle=glow;ctx.fillRect(-160,-160,320,320);
 ctx.globalCompositeOperation='source-over';
 ctx.strokeStyle='#ffdb94';ctx.lineWidth=1.6;
 ctx.save();ctx.rotate(-t*.24);
 ctx.globalAlpha=.66;
 for(const r of [87,93]){ctx.beginPath();ctx.arc(0,0,r,0,TAU);ctx.stroke();}
 ctx.fillStyle='#fff0ba';
 for(let i=0;i<8;i++){ctx.rotate(TAU/8);ctx.beginPath();ctx.arc(90,0,i%2?5:3,0,TAU);ctx.fill();}
 ctx.restore();
 // Long tapered rays with a warmer, shorter star behind them.
 for(const length of [72,132]){
  ctx.rotate(Math.PI/4);
  ctx.fillStyle=length===72?'#ffce7d':'#fff7d6';
  ctx.beginPath();ctx.moveTo(0,-length);
  for(let i=0;i<4;i++){
   ctx.bezierCurveTo(7,-8,8,-7,length,0);
   ctx.rotate(Math.PI/2);
  }
  ctx.fill();
 }
 ctx.restore();
}

export default function MasterEther({active,input,reducedMotion}:{active:boolean;input:string;reducedMotion:boolean}){
 const canvas=useRef<HTMLCanvasElement>(null);
 const activity=useRef({active,input,pulse:0});
 useEffect(()=>{
  const state=activity.current;
  if(state.input!==input)state.pulse=.42;
  state.input=input;state.active=active;
 },[active,input]);
 useEffect(()=>{
  const node=canvas.current,ctx=node?.getContext('2d');
  if(!node||!ctx)return;
  draw(ctx,0,0);
  if(reducedMotion)return;
  let frame=0,last=0,time=0,energy=0;
  function animate(now:number){
   frame=requestAnimationFrame(animate);
   if(now-last<32)return;
   const dt=Math.min(.06,(now-last)/1000);
   last=now;
   const state=activity.current;
   state.pulse*=Math.exp(-3*dt);
   energy+=((state.active?1:state.pulse)-energy)*dt*9;
   time+=dt*(.48+energy*4.8);
   draw(ctx!,time,energy);
  }
  const observer=new IntersectionObserver(([entry])=>{
   cancelAnimationFrame(frame);
   if(entry.isIntersecting)frame=requestAnimationFrame(animate);
  });
  observer.observe(node);
  return ()=>{observer.disconnect();cancelAnimationFrame(frame);};
 },[reducedMotion]);
 return <canvas className="gm-ether" ref={canvas} width={size} height={size} aria-hidden="true"/>;
}
