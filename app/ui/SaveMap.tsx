import {memo} from 'react';
import type {GameState} from '../../game/types';
import {localActors} from '../../game/travel';
import {currentRoom} from '../../game/structure-board';
import {worldLight} from './world-light';

const palettes={
 woodland:['#618263','#afbb86','#283f39'],coast:['#b3a77b','#e0cc97','#595540'],ruins:['#757485','#b2a389','#393945'],
};

/** Batch tiles of each colour into a single path. No image generation, screenshots
 * or additional bytes in a save, even with a long list of adventures. */
export default memo(function SaveMap({game}:{game:GameState}){
 const [ground,road,wall]=palettes[game.options.biome]??palettes.woodland;
 const tiles=new Map<string,string>();
 for(const t of game.tiles){
  const color=t.kind==='water'?'#467b99':t.kind==='wall'?wall:t.kind==='path'?road:t.terrain?'#87745e':ground;
  tiles.set(color,(tiles.get(color)??'')+`M${t.x} ${t.y}h1v1h-1Z`);
 }
 return <svg className="adv-thumb" aria-hidden="true" data-light={worldLight(game)} viewBox={`0 0 ${game.width} ${game.height}`} preserveAspectRatio="xMidYMid slice">
  <g shapeRendering="crispEdges">{[...tiles].map(([color,d])=><path key={color} fill={color} d={d}/>)}</g>
  <rect width="100%" height="100%" fill="var(--sky-tint)"/>
  {!currentRoom(game)?<rect x={game.exit.x} y={game.exit.y} width={1} height={1} fill="#ffdd82" stroke="#47351b" strokeWidth={.16}/>:null}
  {localActors(game).filter(a=>!a.defeated).map(a=><circle key={a.id} cx={a.x+.5} cy={a.y+.5} r={a.id===game.activeActorId ? .64 : .43} fill={a.enemy?'#fb887a':a.bot?'#cdeaff':'#fff6cf'} stroke="#172636" strokeWidth={.21}/>)}
 </svg>;
})
