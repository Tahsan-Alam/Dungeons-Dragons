import sharp from 'sharp';
import {resolve} from 'node:path';

// Bake small style samples from the game's own art into the worker. The painter
// never needs a public site URL or a player-supplied file to fetch.
export async function paintingReferences(){
 const art=path=>sharp(resolve('public/art',path));
 const pair=async(a,b)=>{
  const samples=await Promise.all([a,b].map(path=>art(path).resize(256,256,{fit:'contain',background:'white'}).png().toBuffer()));
  return sharp({create:{width:512,height:256,channels:3,background:'white'}})
   .composite(samples.map((input,i)=>({input,left:i*256,top:0})));
 };
 const images={
  master:await pair('guides/stargazer.webp','guides/fox.webp'),
  hero:await pair('heroes/corin.svg','heroes/amara.svg'),
  creature:await pair('enemies/bramble-imp.svg','enemies/mirewisp.svg'),
  scene:art('scenes/region-lanternwood-dusk.svg').resize(512,288),
 };
 return Object.fromEntries(await Promise.all(Object.entries(images).map(async([kind,image])=>
  [kind,(await image.webp({quality:85}).toBuffer()).toString('base64')])));
}
