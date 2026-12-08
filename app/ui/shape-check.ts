import type {CreatureShape} from '../../game/world-art.ts';

/* Checks a cut-out creature's silhouette against the body shape the player asked for. The painter is told the shape in
   words, but a model can still drift (a "slime" painted as a robed figure); this measures the picture itself, so a
   creature that must not be humanoid is never shown with a bipedal, head-on-shoulders silhouette. Pure, so it is tested
   directly (app/ui/shape-check.test.ts). */

export interface Silhouette {
 /** Width over height of the figure's box. */ aspect:number;
 /** Filled share of the figure's convex outline: a round blob is near 1, a figure with limbs and held things is lower. */ solidity:number;
 /** Share of the lowest rows that are split into two or more separate parts (legs, feet). */ legs:number;
 /** Narrowest width in the upper body over the widest width: a head on shoulders makes a narrow neck. */ neck:number;
}

/** Measures the opaque pixels (alpha above 40) of a cut-out picture. Null when there is no figure. */
export function silhouette(data:Uint8ClampedArray,width:number,height:number):Silhouette|null{
 const rows:{y:number;min:number;max:number;runs:number;count:number}[]=[];
 let area=0;
 for(let y=0;y<height;y++){
  let min=-1,max=-1,runs=0,count=0,inside=false,gap=0;
  for(let x=0;x<width;x++){
   const solid=data[(y*width+x)*4+3]>40;
   if(solid){if(min<0)min=x;max=x;count++;if(!inside&&(runs===0||gap>Math.max(2,width*.02)))runs++;inside=true;gap=0;}
   else{if(inside)gap=0;inside=false;gap++;}
  }
  if(count){rows.push({y,min,max,runs,count});area+=count;}
 }
 if(rows.length<4)return null;
 const top=rows[0].y,bottom=rows.at(-1)!.y,h=bottom-top+1;
 const left=Math.min(...rows.map(r=>r.min)),right=Math.max(...rows.map(r=>r.max)),w=right-left+1;
 // Convex hull of each row's ends (monotone chain), for solidity.
 const points=rows.flatMap(r=>[[r.min,r.y],[r.max+1,r.y]] as [number,number][]).sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
 const cross=(o:number[],a:number[],b:number[])=>(a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0]);
 const lower:number[][]=[],upper:number[][]=[];
 for(const p of points){while(lower.length>=2&&cross(lower.at(-2)!,lower.at(-1)!,p)<=0)lower.pop();lower.push(p);}
 for(const p of [...points].reverse()){while(upper.length>=2&&cross(upper.at(-2)!,upper.at(-1)!,p)<=0)upper.pop();upper.push(p);}
 const hull=[...lower.slice(0,-1),...upper.slice(0,-1)];
 let hullArea=0;for(let i=0;i<hull.length;i++){const a=hull[i],b=hull[(i+1)%hull.length];hullArea+=a[0]*b[1]-b[0]*a[1];}
 hullArea=Math.abs(hullArea)/2+h;
 const foot=rows.filter(r=>r.y>=bottom-Math.max(2,Math.round(h*.12)));
 const widths=rows.map(r=>({y:r.y,w:r.max-r.min+1})),widest=Math.max(...widths.map(r=>r.w));
 // Thin parts (an antenna, horns, a raised staff) are not a neck: only rows at least an eighth as wide as the widest count.
 const upperBody=widths.filter(r=>r.y>=top+h*.12&&r.y<=top+h*.45&&r.w>=widest*.125);
 return {aspect:w/h,solidity:Math.min(1,area/hullArea),legs:foot.filter(r=>r.runs>=2).length/foot.length,
  neck:upperBody.length?Math.min(...upperBody.map(r=>r.w))/widest:1};
}

/** Whether a silhouette may stand for a creature of this shape. Anything that must not be humanoid fails with two legs
    under a tall body, or with a head-on-shoulders neck over a body much wider than it. Thresholds: shape-check.test.ts. */
export function fitsShape(shape:CreatureShape|undefined,s:Silhouette):boolean{
 if(!shape||shape==='humanoid')return true;
 const biped=s.legs>=.5&&s.aspect<1.05, headOnShoulders=s.neck<.5&&s.aspect<1.2;
 switch(shape){
  // Calibrated on the curated art and the LoRA training figures: every humanoid there is narrower than .75,
  // or has legs, or has limbs and held things that pull solidity under .8. A blob with an antenna still passes.
  case 'blob':return s.solidity>=.8&&s.aspect>=.75&&s.legs<.5;
  case 'serpent':return s.legs<.5&&!headOnShoulders;
  case 'quadruped':return !biped&&!(headOnShoulders&&s.aspect<.9);
  case 'winged':return !biped||s.aspect>=1.05;
 }
}
