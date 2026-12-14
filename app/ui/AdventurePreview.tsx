import {memo,type ReactNode} from 'react';
import type {GameState} from '../../game/types';
import {localActors} from '../../game/travel';
import {currentRoom,passagesFor} from '../../game/structure-board';
import {isGroundMark} from '../../game/set-pieces';
import {createBoardProjection,figureLayout} from './board-projection';
import {DepthTerrain,DepthProp,DepthGateway,DepthChest} from './DepthArt';
import {ActorSprite,spriteTop} from './ActorArt';
import PassageArt from './PassageArt';
import {WorldScenery} from './WorldScenery';
import {themeForStory} from '../../game/world-theme';
import {useWorldScene} from './world-art-view';
import {useWorldInk,WorldImage} from './WorldInk';

// Keep the journal read-only. The playable board has its own camera, controls and turn playback.
const SavedBoard=memo(function SavedBoard({game}:{game:GameState}){
 const story=game.options.creation?.story,theme=themeForStory(story),ink=useWorldInk(story?.worldColor);
 const p=createBoardProjection('2.5d',game.width,game.height);
 const actors=localActors(game).filter(a=>!a.defeated);
 const layers:{key:string;y:number;art:ReactNode;actor?:boolean}[]=[];
 for(const tile of game.tiles){
  if((tile.kind!=='wall'&&!tile.decoration)||isGroundMark(tile.decoration)||(!theme&&tile.decoration==='span'))continue;
  const faded=actors.some(a=>Math.abs(a.x-tile.x)<=1&&tile.y>=a.y&&tile.y<=a.y+2);
  layers.push({key:`prop-${tile.x}-${tile.y}`,y:tile.y,art:<DepthProp tile={tile} projection={p} faded={faded}/>});
 }
 if(!currentRoom(game)){
  layers.push({key:'exit',y:game.exit.y,art:<DepthGateway {...game.exit} active={game.chest.opened} projection={p}/>},
   {key:'chest',y:game.chest.y,art:<DepthChest {...game.chest} projection={p}/>});
 }
 for(const passage of passagesFor(game)){
  const {x,y}=p.tileCenter(passage.at.x,passage.at.y);
  layers.push({key:'passage-'+passage.id,y:passage.at.y,art:<g transform={`translate(${x} ${y})`}><PassageArt kind={passage.kind} depth available={false}/></g>});
 }
 for(const actor of actors){
  const {x,y}=p.tileCenter(actor.x,actor.y);
  const {shift,scale}=figureLayout(actor,actors,-spriteTop(actor,game.options.biome));
  const active=game.status==='playing'&&actor.id===game.activeActorId;
  layers.push({actor:true,key:'actor-'+actor.id,y:actor.y,art:<g transform={`translate(${x+shift} ${y})`}>
   <ellipse rx={19} ry={9} fill="#0b111b88" stroke={active?'#ffe395':actor.enemy?'#e17868':actor.color} strokeWidth={active?4:2}/>
   <g filter={actor.enemy?ink.filter:undefined} transform={`scale(${scale})`} opacity={actor.hp<=0?.6:1}><ActorSprite actor={actor} biome={game.options.biome}/></g>
  </g>});
 }
 return <svg className="adv-board" viewBox={`0 48 ${p.width} ${p.height-48}`} role="img" aria-label={`Saved board · ${game.sceneName}, round ${game.round}`}>
  {ink.definition}
  <WorldScenery story={story}>
  <g filter={ink.filter}><DepthTerrain game={game} grid={false} projection={p}/></g>
  {layers.sort((a,b)=>a.y-b.y).map(layer=><g key={layer.key} filter={layer.actor?undefined:ink.filter}>{layer.art}</g>)}
  </WorldScenery>
 </svg>;
});

export default function AdventurePreview({game,scene}:{game?:GameState;scene:string}){
 const art=useWorldScene(game?.options.creation?.story,game?.options.biome??'woodland','preview');
 return <div className="adv-preview">
  <WorldImage story={game?.options.creation?.story} painted={art.painted} src={game?art.src:scene} alt=""/>
  {game?<SavedBoard game={game}/>:null}
 </div>;
}
