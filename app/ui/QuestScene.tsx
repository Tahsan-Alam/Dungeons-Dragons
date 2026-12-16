import {useEffect,useRef,useState} from 'react';
import type {StoryBlueprint} from '../../game/creation';
import type {SavedAdventure} from '../../game/library';
import type {GameState} from '../../game/types';
import {hash} from '../../game/seed';
import {enemyArtKey} from './actor-art';
import {ENEMY_ART} from './enemy-art-data';
import {usePaintedCreature,useWorldScene} from './world-art-view';
import {useWorldInk} from './WorldInk';

const light=['#f78443','#76afea','#e77385','#7bd0b4','#b998ee','#f7c962'];
const cast={woodland:['bramble-imp','thornling','moss-goblin'],coast:['salt-wisp','crab-knight','tide-imp'],ruins:['paper-golem','ridge-giant','vault-imp']} as const;

// Avoid decoding the entire library of full-size paintings at Camp startup.
// Distant cards release their subscriptions so the image cache can evict them.
function useCoverInView(lazy:boolean){
 const frame=useRef<HTMLSpanElement>(null);
 const [near,setNear]=useState(!lazy);
 useEffect(()=>{
  if(!lazy||!frame.current||typeof IntersectionObserver==='undefined')return;
  const observer=new IntersectionObserver(([entry])=>setNear(entry.isIntersecting),{rootMargin:'600px 0px'});
  observer.observe(frame.current);
  return ()=>observer.disconnect();
 },[lazy]);
 return {frame,load:!lazy||near||typeof IntersectionObserver==='undefined'};
}

// Loads only saved paintings and local illustrations. The crop, lighting and
// cast stay with the save across renames, sorting and visits to Camp.
export function QuestScene({game,board,starter,banner=false}:{game?:SavedAdventure;board?:GameState;starter?:StoryBlueprint;banner?:boolean}){
 const story=starter??board?.options.creation?.story;
 const biome=game?.biome??story?.biome??board?.options.biome??'ruins';
 const seed=hash(game?.id??story?.title??'');
 const {frame,load}=useCoverInView(!!game&&!banner);
 const art=useWorldScene(load?story:undefined,biome,'backdrop');
 const ink=useWorldInk(story?.worldColor);
 const src=art.painted?art.src:'/art/title/'+(biome==='ruins'?'castle':biome)+'.webp';
 const paintings=Object.values(story?.art?.creatures??{}).filter(p=>p.kind==='painted');
 const painting=paintings.length?paintings[seed%paintings.length]:undefined;
 const enemies=board?.actors.filter(a=>a.enemy)??[];
 const enemy=enemies.length?enemies[seed%enemies.length]:undefined;
 const painted=usePaintedCreature(banner||!load?undefined:painting?.id??enemy?.portrait);
 const key=painting?.fallback??(enemy&&enemyArtKey(enemy,biome))??story?.encounters?.[0]?.enemies[0]?.art??cast[biome][seed%3];
 const accent=story?.visualTheme?.accent??light[seed%light.length];
 const position=49+(seed>>>8)%24;
 const mirror=!banner&&!art.painted&&(seed&1)===1;
 const zoom=banner||art.painted?1:1+((seed>>>16)%4)*.12;
 const crop=(20+seed%61)+'% '+(27+(seed>>>12)%41)+'%';
 return <span ref={frame} className="quest-scene" aria-hidden="true">
  {ink.definition?<svg width="0" height="0" style={{position:'absolute'}}>{ink.definition}</svg>:null}
  <img className="quest-landscape" alt="" src={src} draggable={false} data-world-color={story?.worldColor}
   style={{filter:ink.filter,objectPosition:banner?undefined:crop,transformOrigin:mirror?'center':crop,transform:`scale(${mirror?-zoom:zoom},${zoom})`}}/>
  {!banner?<><span className="quest-light" style={{background:`radial-gradient(ellipse at ${position}% 55%,${accent},transparent 65%),linear-gradient(20deg,#102344,${accent}60)`,opacity:art.painted ? .18 : .55}}/>
   <img className="quest-foe" alt="" draggable={false} src={painted?.art??ENEMY_ART[key]?.src??ENEMY_ART[cast[biome][0]].src} style={{left:position+'%'}}/></>:null}
 </span>;
}
