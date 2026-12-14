import sharp from 'sharp';
import {resolve} from 'node:path';

// The board crops this exact layout. A square sample makes those gutters
// explicit without asking the model to draw a visible grid.
const sheet = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 256 256">
 <rect width="256" height="256" fill="white"/>
 <g stroke="#302b36" stroke-width="2" stroke-linejoin="round">
  <g transform="translate(64 64)">
   <path d="M-6 45L-4-6H4L6 45Z" fill="#845339"/>
   <path d="M0-46L-24-12H-16L-30 10H-21L-36 32H36L21 10H30L16-12H24Z" fill="#386554"/>
   <path d="M0-46L-24-12H24ZM-15-9L-30 10H30L15-9" fill="#68a172"/>
  </g>
  <g transform="translate(192 64)">
   <path d="M-43-27H43V29H-43Z" fill="#958998"/>
   <path d="M-46-31H46V-19H-46Z" fill="#c6c1b5"/>
   <path d="M-43-3H43M-43 13H43M0-19V-3M-24-3V13M24-3V13M0 13V29" fill="none"/>
  </g>
  <g transform="translate(64 192)">
   <path d="M-40 12L-30-16L-4-32L24-21L40 10L29 26L0 32L-30 24Z" fill="#817a89"/>
   <path d="M-30-16L-4-32L24-21L9-1L-12-4Z" fill="#cec8bb"/>
   <path d="M40 10L24-21L9-1L0 32L29 26Z" fill="#625b70"/>
  </g>
  <g transform="translate(192 192)">
   <rect x="-38" y="-18" width="76" height="50" rx="2" fill="#944d34"/>
   <path d="M-39-2V-15Q-39-32-24-32H24Q39-32 39-15V-2Z" fill="#cc8350"/>
   <path d="M-28-30H-20V32H-28ZM20-30H28V32H20ZM-8-9H8V7L0 12L-8 7Z" fill="#e8bd64"/>
   <circle r="3" fill="#302b36"/>
  </g>
 </g>
</svg>`;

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
  sheet:sharp(Buffer.from(sheet)),
 };
 return Object.fromEntries(await Promise.all(Object.entries(images).map(async([kind,image])=>
  [kind,(await image.webp({quality:85}).toBuffer()).toString('base64')])));
}
