import {cutOut} from './painted-portrait.ts';
import {gradeColours} from './art-grade.ts';

// The painter returns one square containing four isolated objects in reading order.
// Never put the entire picture on one tile, even if the model ignored the layout.
export const pieces=['tree','wall','rock','chest'] as const;
export type SheetPiece=typeof pieces[number];
export type WorldSheet=Record<SheetPiece,string>;

export function isolatePiece(pixels:Uint8ClampedArray,size:number){
 if(size<32||pixels.length!==size*size*4)return null;
 const box=cutOut(pixels,size,size);
 if(!box)return null;
 const margin=Math.max(2,Math.floor(size*.01));
 if(box.minX<margin||box.minY<margin||box.maxX>=size-margin||box.maxY>=size-margin)return null;
 const width=box.maxX-box.minX+1,height=box.maxY-box.minY+1;
 if(Math.min(width,height)<size*.12||Math.max(width,height)<size*.28)return null;
 let area=0;
 for(let i=3;i<pixels.length;i+=4)if(pixels[i]>100)area++;
 if(area<size*size*.035||area<width*height*.15)return null;
 gradeColours(pixels,{opaqueOnly:true});
 return {x:box.minX,y:box.minY,width,height};
}

/** Decode once per painting. Saves and room messages contain only the server ID. */
export function splitSheet(canvas:HTMLCanvasElement,ctx:CanvasRenderingContext2D):WorldSheet{
 if(canvas.width!==canvas.height||canvas.width%2!==0)throw new Error('sheet');
 const size=canvas.width/2;
 const result={} as WorldSheet;
 for(const [index,kind] of pieces.entries()){
  const x=index%2*size,y=Math.floor(index/2)*size;
  const cell=ctx.getImageData(x,y,size,size),box=isolatePiece(cell.data,size);
  if(!box)throw new Error('sheet');
  ctx.putImageData(cell,x,y);
  const scale=Math.min(1,192/Math.max(box.width,box.height));
  const out=document.createElement('canvas');
  out.width=Math.round(box.width*scale);out.height=Math.round(box.height*scale);
  out.getContext('2d')!.drawImage(canvas,x+box.x,y+box.y,box.width,box.height,0,0,out.width,out.height);
  result[kind]=out.toDataURL('image/png');
 }
 return result;
}
