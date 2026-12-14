'use client';
import {createContext,memo,useContext,useId,useMemo,type ReactNode} from 'react';
import type {GameState,Tile} from '../../game/types';
import type {StoryBlueprint} from '../../game/creation';
import {themeForStory,type WorldTheme} from '../../game/world-theme';
import {groundOf,isGroundMark,refugeEdges} from '../../game/set-pieces';
import {CreaturePalette} from './ThemeCreature';
import {ThemeGround,ThemeProp} from './ThemeArt';
import {useWorldSheet} from './world-art-view';
import {paintedVariation} from './painted-props.ts';
import type {WorldSheet,SheetPiece} from './world-sheet';
import {GroundMarkArt,RefugeEdges} from './SetPieceArt';
import {NightVeil} from './NightVeil';

type Prop=SheetPiece|'flower'|'gateway';
type Surface='ground'|'path'|'water';
const dimensions:Record<Prop,[number,number]>={
 tree:[49,76],wall:[50,40],rock:[42,29],chest:[42,37],flower:[26,24],gateway:[50,62],
};
type Scenery={id:string;theme:WorldTheme};
const Scene=createContext<Scenery|null>(null);
export const useScenery=()=>useContext(Scene);
const variants=[0,1,2,3];

function objectId(id:string,kind:Prop,variant:number,opened:boolean){
 const index=kind==='gateway'||kind==='chest'?Number(opened):variant%variants.length;
 return `${id}-${kind}-${index}`;
}

/** Every SVG owns its definitions. One decoded image per object, even for a whole forest. */
const Objects=memo(function Objects({scene:{id,theme},sheet}:{scene:Scenery;sheet?:WorldSheet}){
 return <defs>
  {(['ground','path','water'] as const).map(kind=>variants.map(variant=>
   <g id={`${id}-${kind}-${variant}`} key={kind+variant}><ThemeGround {...{theme,kind,variant}}/></g>))}
  {(Object.keys(dimensions) as Prop[]).map(kind=>{
   const [width,height]=dimensions[kind],stateful=kind==='chest'||kind==='gateway';
   return (stateful?[0,1]:variants).map(variant=>{
    const opened=stateful&&variant===1;
    const image=opened||kind==='gateway'||kind==='flower'?undefined:sheet?.[kind];
    if(image&&variant>0&&kind!=='gateway'&&kind!=='flower')return <use key={kind+variant}
     id={objectId(id,kind,variant,opened)} href={'#'+objectId(id,kind,0,false)} {...paintedVariation(kind,variant)}/>;
    return <g id={objectId(id,kind,variant,opened)} key={kind+variant}>
     {image?<g data-painted-prop={kind}>
      <ellipse cy="2" rx={width*.45} ry="5" fill="#160f23" opacity=".25"/>
      <image href={image} x={-width/2} y={-height+3} width={width} height={height} preserveAspectRatio="xMidYMax meet"/>
     </g>:<ThemeProp {...{theme,kind,variant,opened}}/>}
    </g>;
   });
  })}
 </defs>;
});

export function WorldScenery({story,children}:{story?:StoryBlueprint;children:ReactNode}){
 const id='scenery-'+useId();
 const scene=useMemo(()=>{const theme=themeForStory(story);return theme?{id,theme}:null},[story,id]);
 const sheet=useWorldSheet(scene?story?.art?.sheet:undefined);
 if(!scene)return children;
 return <Scene.Provider value={scene}><CreaturePalette.Provider value={scene.theme}>
  <Objects scene={scene} sheet={sheet}/>
  {children}
 </CreaturePalette.Provider></Scene.Provider>;
}

/** The board still owns each footprint and obstruction. Fill every part of a multi-cell landmark. */
function propFor(tile:Tile):Prop|undefined{
 const d=tile.decoration;
 if(isGroundMark(d))return;
 if(d==='flower'||d==='mushroom')return 'flower';
 if(d==='tree'||d==='bramble'||d==='pillar'||d==='lamp'||d==='standing-stone'||d==='gatepost'||d==='wall-torch'||d==='waymark-lit'||d==='waymark-dark')return 'tree';
 if(d==='rock'||d==='rubble'||d==='gate-rubble'||d==='crates'||d==='bollard'||d==='wolf-eyes')return 'rock';
 if(tile.kind==='wall'||d)return 'wall';
}

/** Scenery rises behind the board edge without adding or covering any tiles. */
export function ThemeHorizon({scene,width}:{scene:Scenery;width:number}){
 const {id,theme}=scene;
 return <g pointerEvents="none" aria-hidden="true">
  {Array.from({length:Math.ceil(width/18)},(_,i)=>
   <path key={i} d="M0-4Q0 0 3 0Q0 0 0 4Q0 0-3 0Q0 0 0-4" fill={theme.highlight} opacity={.16+(i%5)*.12}
    transform={`translate(${i*151%width} ${i*47%100-125}) scale(${.55+(i%3)*.24})`}/>)}
  {[0,1].map(layer=><g key={layer} opacity={layer ? .38 : .18}>
   {Array.from({length:Math.ceil(width/42)},(_,i)=>{
    const x=i*42+layer*24;
    return <use key={i} href={'#'+objectId(id,'tree',i+layer,false)}
     transform={`translate(${x} ${layer*16-18}) scale(${.65+Math.sin(i*.32)*.18+(i*73%9)*.046})`}/>;
   })}
   <path d={`M0 0v-18q${width*.17} -32 ${width*.34} -5t${width*.33} 0t${width*.33} 0V0Z`} fill={theme.ground}/>
  </g>)}
  <rect width={width} height="21" y="-19" fill={theme.ground}/>
 </g>;
}

function sprite(scene:Scenery,kind:Prop,variant:number,opened=false,flat=false){
 const [,height]=dimensions[kind];
 const scale=flat?Math.min(1,40/height):kind==='tree' ? .93+.035*(variant%4) : 1;
 const lift=flat?height*scale*.42:0;
 return <use data-theme-prop={kind} href={'#'+objectId(scene.id,kind,variant,opened)}
  transform={`translate(0 ${lift}) scale(${scale})`}/>;
}
export function themedObject(scene:Scenery,kind:'gateway'|'chest',opened:boolean,flat=false){
 return sprite(scene,kind,0,opened,flat);
}
export function themedTile(scene:Scenery,tile:Tile,flat=false){
 const kind=propFor(tile);
 if(!kind)return null;
 const variant=(tile.x*7+tile.y*13+tile.x*tile.y*3)%11;
 // Vary solid perimeter walls without changing which squares are blocked.
 if(kind==='wall'&&tile.kind==='wall'&&!tile.decoration&&variant%5===0)
  return sprite(scene,'tree',variant+tile.y,false,flat);
 return sprite(scene,kind,variant,false,flat);
}

/** Both projections share the same art. Fields, interaction targets and the actors render separately. */
export function ThemedTerrain({scene,game,grid,transform}:{scene:Scenery;game:GameState;grid:boolean;transform?:string}){
 const w=game.width*50,h=game.height*50;
 return <g data-theme-ground={scene.theme.motif} pointerEvents="none" transform={transform}>
  <rect width={w} height={h} fill={scene.theme.ground}/>
  {game.tiles.map(tile=>{
   const {kind,base,mark}=groundOf(game,tile);
   const surface:Surface=tile.kind==='water'?'water':kind==='path'?'path':'ground';
   const seed=(tile.x*17+tile.y*31+tile.x*tile.y*3)%11;
   const detail=mark??base;
   return <g key={tile.x+'-'+tile.y} transform={`translate(${tile.x*50} ${tile.y*50})`}>
    <use data-theme-tile={surface} href={`#${scene.id}-${surface}-${seed%variants.length}`}/>
    {detail&&detail!=='hollow'?<g opacity={mark||detail==='refuge'||detail==='bridge' ? .65 : .17}><GroundMarkArt mark={detail} seed={seed}/></g>:null}
   </g>;
  })}
  {grid?<path d={Array.from({length:game.width},(_,x)=>`M${x*50} 0V${h}`).join('')+Array.from({length:game.height},(_,y)=>`M0 ${y*50}H${w}`).join('')} fill="none" stroke={scene.theme.highlight} strokeWidth=".9" opacity=".28"/>:null}
  <NightVeil game={game}/>
  <RefugeEdges edges={refugeEdges(game)}/>
 </g>;
}
