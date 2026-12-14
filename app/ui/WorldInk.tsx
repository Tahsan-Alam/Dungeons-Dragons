'use client';
import {useId,type ImgHTMLAttributes} from 'react';
import type {StoryBlueprint} from '../../game/creation';
import {themeForStory} from '../../game/world-theme';
import {ThemeLandscape} from './ThemeLandscape';
import {isWorldColor,type WorldColor} from '../../game/world-color';

// Map darks, midtones and highlights separately. A hue rotation would leave
// grey stone grey and turn a mixed woodland into several unrelated colours.
const inks:Record<WorldColor,string[]>={
 pink:['210c1d','973662','ea669e','ffaed0','fff3f9'],
 red:['1c0a10','822134','dc454a','ff9c8e','fff4eb'],
 orange:['230d0a','893018','ee732f','ffba76','fff7e6'],
 yellow:['1b1103','715118','dbac28','ffdf68','fffde7'],
 gold:['1e1007','6e4515','c38a25','ffcf66','fffae4'],
 green:['041b16','14593f','4ba560','a5d989','f1ffe7'],
 teal:['03151d','0c524f','28a296','7be3cc','ecfffa'],
 blue:['080e23','1e4280','357ad3','90befa','f2f8ff'],
 purple:['150c22','53287f','9859cf','cd9efa','f9efff'],
 violet:['0f0825','36237c','8253df','c09aff','fbf2ff'],
 lavender:['180f2d','5d4778','a889dc','dbc1fc','fcf8ff'],
 magenta:['21071e','85156b','de43bd','ff99dc','fff1fc'],
 cyan:['09101c','0a4b6c','16a6ce','76ebff','effdff'],
 black:['030305','1d1d26','4b4b54','898a96','d5d5d9'],
 white:['161620','696a78','bdbfcb','e4e5eb','ffffff'],
 gray:['101015','42424a','80808a','c1c1c8','fffffe'],
};

/** Each SVG shares one filter among its scenery layers. It operates at
 * display time so another adventure can use the same unchanged asset. */
export function useWorldInk(color?:WorldColor){
 const id='world-ink-'+useId();
 if(!isWorldColor(color))return {};
 const stops=inks[color];
 const channel=(offset:number)=>stops.map(hex=>(parseInt(hex.slice(offset,offset+2),16)/255).toFixed(3)).join(' ');
 const definition=<defs><filter id={id} colorInterpolationFilters="sRGB">
  <feColorMatrix type="saturate" values="0"/>
  <feComponentTransfer>
   <feFuncR type="table" tableValues={channel(0)}/>
   <feFuncG type="table" tableValues={channel(2)}/>
   <feFuncB type="table" tableValues={channel(4)}/>
  </feComponentTransfer>
 </filter></defs>;
 return {definition,filter:`url(#${id})`,background:`color-mix(in srgb, var(--board-world) 73%, #${stops[1]})`};
}

/** Only the backdrop, never the guide, hero, controls or text on top. */
export function WorldImage({story,painted,alt='',...image}:ImgHTMLAttributes<HTMLImageElement>&{story?:StoryBlueprint;painted?:boolean}){
 const worldColor=story?.worldColor,ink=useWorldInk(worldColor);
 const theme=painted?undefined:themeForStory(story);
 const art=theme?<ThemeLandscape theme={theme} sheetId={story?.art?.sheet} className={image.className} color={worldColor} filter={ink.filter}/>:
  <img alt={alt} {...image} data-world-color={worldColor} style={ink.filter?{...image.style,filter:`${ink.filter} var(--scene-light,brightness(1))`}:image.style}/>;
 if(!ink.filter)return art;
 return <>
  <svg width="0" height="0" style={{position:'absolute'}} aria-hidden="true">{ink.definition}</svg>
  {art}
 </>;
}
