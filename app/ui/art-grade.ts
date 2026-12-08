/* The game's colour and lighting rule, applied to every generated picture after it is painted (world scenes, world
   creatures and hero paintings). The player's request decides what is in the picture — shape, features, colours they
   asked for — and this only makes its colour treatment match the curated art: a few flat colours instead of smooth
   gradients, muted saturation, and soft, even lighting (no blown highlights, no crushed shadows). Pure, so it is
   tested directly (app/ui/art-grade.test.ts). */

export interface GradeOptions {
 /** How many flat colours the picture keeps (curated scenes use roughly 10–20). */ colours?:number;
 /** Highest saturation (HSL, 0–1) after grading; the curated palette is muted. */ maxSaturation?:number;
 /** Lightness is kept within this range, for soft even light. */ light?:[number,number];
 /** Grade only opaque pixels (a cut-out figure). */ opaqueOnly?:boolean;
}
export const GAME_GRADE:Required<Omit<GradeOptions,'opaqueOnly'>>={colours:16,maxSaturation:.62,light:[.08,.93]};

type RGB=[number,number,number];
function toHsl([r,g,b]:RGB):RGB{
 r/=255;g/=255;b/=255;const max=Math.max(r,g,b),min=Math.min(r,g,b),l=(max+min)/2;
 if(max===min)return [0,0,l];
 const d=max-min,s=l>.5?d/(2-max-min):d/(max+min);
 const h=max===r?((g-b)/d+(g<b?6:0))/6:max===g?((b-r)/d+2)/6:((r-g)/d+4)/6;
 return [h,s,l];
}
function toRgb([h,s,l]:RGB):RGB{
 if(s===0){const v=Math.round(l*255);return [v,v,v];}
 const q=l<.5?l*(1+s):l+s-l*s,p=2*l-q;
 const hue=(t:number)=>{t=(t+1)%1;return t<1/6?p+(q-p)*6*t:t<1/2?q:t<2/3?p+(q-p)*(2/3-t)*6:p;};
 return [Math.round(hue(h+1/3)*255),Math.round(hue(h)*255),Math.round(hue(h-1/3)*255)];
}

/** A palette of at most `count` colours by median cut over a sample of the pixels. */
export function palette(data:Uint8ClampedArray,count:number,opaqueOnly=false):RGB[]{
 const step=Math.max(1,Math.floor(data.length/4/40_000)),pixels:RGB[]=[];
 for(let i=0;i<data.length;i+=4*step)if(!opaqueOnly||data[i+3]>200)pixels.push([data[i],data[i+1],data[i+2]]);
 if(!pixels.length)return [];
 let boxes:RGB[][]=[pixels];
 while(boxes.length<count){
  // Split the box with the widest colour range along that channel, at its median.
  let best=-1,bestRange=0,channel=0;
  boxes.forEach((box,i)=>{if(box.length<2)return;for(let c=0;c<3;c++){let lo=255,hi=0;for(const p of box){if(p[c]<lo)lo=p[c];if(p[c]>hi)hi=p[c];}if(hi-lo>bestRange){bestRange=hi-lo;best=i;channel=c;}}});
  if(best<0||bestRange<6)break;
  const box=boxes[best].sort((a,b)=>a[channel]-b[channel]),mid=box.length>>1;
  boxes=[...boxes.slice(0,best),box.slice(0,mid),box.slice(mid),...boxes.slice(best+1)];
 }
 return boxes.map(box=>{const s=[0,0,0];for(const p of box){s[0]+=p[0];s[1]+=p[1];s[2]+=p[2];}return s.map(v=>Math.round(v/box.length)) as RGB;});
}

/** Applies the colour and lighting rule in place: flat colours, muted saturation, even light. Returns the palette used. */
export function gradeColours(data:Uint8ClampedArray,options:GradeOptions={}):RGB[]{
 const {colours,maxSaturation,light}={...GAME_GRADE,...options};
 const source=palette(data,colours,options.opaqueOnly);
 if(!source.length)return [];
 const graded=source.map(colour=>{
  const [h,s,l]=toHsl(colour);
  return toRgb([h,Math.min(s,maxSaturation),light[0]+l*(light[1]-light[0])]);
 });
 const cache=new Map<number,number>();
 for(let i=0;i<data.length;i+=4){
  if(options.opaqueOnly&&data[i+3]<=40)continue;
  const key=(data[i]>>2)<<12|(data[i+1]>>2)<<6|(data[i+2]>>2);
  let nearest=cache.get(key);
  if(nearest===undefined){
   let best=Infinity;nearest=0;
   for(let k=0;k<source.length;k++){const dr=data[i]-source[k][0],dg=data[i+1]-source[k][1],db=data[i+2]-source[k][2],d=2*dr*dr+4*dg*dg+3*db*db;if(d<best){best=d;nearest=k;}}
   cache.set(key,nearest);
  }
  const c=graded[nearest];data[i]=c[0];data[i+1]=c[1];data[i+2]=c[2];
 }
 return graded;
}
