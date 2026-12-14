'use client';
import {usePaintedTick} from './painted-portrait';
import {memo,useContext} from 'react';
import {CreaturePalette,CreatureColors,JellyFoe,jellyBody} from './ThemeCreature';
import type {Actor,Biome} from '../../game/types';
import {HeroPose,type Pose} from './HeroPose';
import {HeroArt} from './Art';
import {ENEMY_ART} from './enemy-art-data';
import {enemyArtKey,heroDrawing,heroPlacement,enemyPlacement,heroPortraitBox,enemyPortraitBox,paintedCreaturePlacement,paintedCreaturePortraitBox,type Placement} from './actor-art';
import {paintedCreature,useWorldArtTick} from './world-art-view';

/** The figure's artwork and where it sits relative to the tile point, or null when only the generic token exists
    (a creature from a custom tale). Every hero has a drawing. */
export function actorFigure(actor:Actor,biome:Biome):{src:string;place:Placement;enemy:boolean}|null{
 if(actor.enemy){
  // A world's painted creature, once this browser has checked it; its curated creature stands in until then, or if it failed.
  const painted=actor.portrait?paintedCreature(actor.portrait):undefined;
  if(painted)return {src:painted.art,place:paintedCreaturePlacement(),enemy:true};
  const key=enemyArtKey(actor,biome);return key?{src:ENEMY_ART[key].src,place:enemyPlacement(key),enemy:true}:null;
 }
 const hero=heroDrawing(actor);return {src:hero.art,place:heroPlacement(hero),enemy:false};
}

/** An upright figure standing on its tile in the scene view. The image ignores the pointer; a body-sized area takes clicks. */
export const ActorSprite=memo(function ActorSprite({actor,biome,pose}:{actor:Actor;biome:Biome;pose?:Pose}){
 usePaintedTick();useWorldArtTick(); // A painted hero or creature swaps in once the browser has cut it out.
 const theme=useContext(CreaturePalette);
 const figure=actorFigure(actor,biome);
 if(!figure)return <svg x="-25" y="-45" width="50" height="58" viewBox="0 0 80 90"><HeroArt heroClass={actor.heroClass} color={actor.color} enemy={actor.enemy}/></svg>;
 const {src,place,enemy}=figure,hitTop=Math.max(place.top,-110);
 const styled=enemy&&theme&&!paintedCreature(actor.portrait)?theme:undefined;
 const body=styled?jellyBody(styled,enemyArtKey(actor,biome)):undefined;
 const image=<image href={src} x={place.x} y={place.y} width={place.width} height={place.height} preserveAspectRatio="none" pointerEvents="none" transform={enemy?'scale(-1 1)':undefined}/>;
 // Creature art faces right; enemies enter from the far side of the board, so they turn to face the party.
 return <g className="actor-sprite">
  {body?<JellyFoe actor={actor} body={body}/>:styled?<CreatureColors theme={styled} actor={actor}>{image}</CreatureColors>:!enemy&&pose?<HeroPose actor={actor} preset={heroDrawing(actor).preset} pose={pose} place={place}>{image}</HeroPose>:image}
  <rect className="actor-hit" x={-21} y={hitTop} width={42} height={-hitTop+8} fill="transparent"/>
 </g>;
});
export function spriteTop(actor:Actor,biome:Biome){return actorFigure(actor,biome)?.place.top??-45}

/** A head-and-shoulders crop from the same artwork, for turn order, lists and detail panels. */
export const ActorPortrait=memo(function ActorPortrait({actor,biome}:{actor:Actor;biome:Biome}){
 usePaintedTick();useWorldArtTick();
 const theme=useContext(CreaturePalette);
 const painted=actor.enemy&&actor.portrait?paintedCreature(actor.portrait):undefined;
 const key=actor.enemy&&!painted?enemyArtKey(actor,biome):undefined,hero=actor.enemy?undefined:heroDrawing(actor);
 const box=painted?paintedCreaturePortraitBox():key?enemyPortraitBox(key):hero?heroPortraitBox(hero):null,src=painted?painted.art:key?ENEMY_ART[key].src:hero?.art;
 if(!box||!src)return <HeroArt heroClass={actor.heroClass} color={actor.color} enemy={actor.enemy}/>;
 const body=jellyBody(theme,key);
 if(body)return <svg className="hero-art actor-portrait" viewBox="-25 -48 46 46" aria-hidden="true"><JellyFoe actor={actor} body={body}/></svg>;
 const image=<image href={src} x={box.art.x} y={box.art.y} width={box.art.width} height={box.art.height} preserveAspectRatio="none"/>;
 return <svg className="hero-art actor-portrait" viewBox={`${box.x} ${box.y} ${box.size} ${box.size}`} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
  {key&&theme?<CreatureColors theme={theme} actor={actor}>{image}</CreatureColors>:image}
 </svg>;
});
