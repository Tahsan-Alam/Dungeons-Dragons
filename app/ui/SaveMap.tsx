import {memo} from 'react';
import type {GameState} from '../../game/types';
import {themeForStory} from '../../game/world-theme';
import {hash} from '../../game/seed';
import {localActors} from '../../game/travel';
import {currentRoom} from '../../game/structure-board';
import {worldLight} from './world-light';
import {useWorldInk} from './WorldInk';

const groundColors={woodland:'#638965',coast:'#c8ae78',ruins:'#908899'};
const inks=[
 ['#284458','#97bacc'],['#573e30','#e0b77b'],['#304d43','#acce8e'],
 ['#533349','#d89590'],['#44385e','#bda7d7'],['#245055','#85c8bb'],
];

/** Batch tiles of each colour into a single path. No image generation, screenshots
 * or additional bytes in a save, even with a long list of adventures. */
export default memo(function SaveMap({game,id}:{game:GameState;id:string}){
 // Separate adventures on the same starting map keep distinctive ink even before anyone moves.
 const ink=useWorldInk(game.options.creation?.story.worldColor);
 const theme=themeForStory(game.options.creation?.story);
 const [wall,road]=theme?[theme.accent,theme.highlight]:inks[hash(id)%inks.length];
 const ground=theme?.ground??groundColors[game.options.biome]??groundColors.woodland;
 let trees='',stones='';
 const tiles=new Map<string,string>();
 for(const t of game.tiles){
  const color=t.kind==='water'?theme?.water??'#467b99':t.kind==='wall'?wall:t.kind==='path'?road:t.terrain?'#87745e':ground;
  if(t.decoration==='tree')trees+=`M${t.x+.5} ${t.y}l.46 .88h-.92Z`;
  else if(t.decoration==='rock'||t.decoration==='ruin')stones+=`M${t.x+.2} ${t.y+.2}h.6v.6h-.6Z`;
  tiles.set(color,(tiles.get(color)??'')+`M${t.x} ${t.y}h1v1h-1Z`);
 }
 return <svg className="adv-thumb" aria-hidden="true" data-light={worldLight(game)} viewBox={`0 0 ${game.width} ${game.height}`} preserveAspectRatio="none">
  {ink.definition}
  <g shapeRendering="crispEdges" filter={ink.filter}>{[...tiles].map(([color,d])=><path key={color} fill={color} d={d}/>)}</g>
  <path d={trees} fill={road} opacity=".46"/><path d={stones} fill="#f6e2c5" opacity=".42"/>
  <rect width="100%" height="100%" fill="var(--sky-tint)"/>
  {!currentRoom(game)?<rect x={game.exit.x} y={game.exit.y} width={1} height={1} fill="#ffdd82" stroke="#47351b" strokeWidth={.16}/>:null}
  {!currentRoom(game)&&!game.chest.opened?<path d={`M${game.chest.x+.5} ${game.chest.y-.1}l.6 .6-.6 .6-.6-.6Z`} fill="#f1bb72" stroke="#604325" strokeWidth=".16"/>:null}
  {localActors(game).filter(a=>!a.defeated).map(a=><circle key={a.id} cx={a.x+.5} cy={a.y+.5} r={a.id===game.activeActorId ? .64 : .43} fill={a.enemy?'#fb887a':a.bot?'#cdeaff':'#fff6cf'} stroke="#172636" strokeWidth={.21}/>)}
 </svg>;
});
