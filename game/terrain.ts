import {cellKey,connectedCells,distance,neighbors,walkable} from './board-map.ts';
import {hash} from './seed.ts';
import {isGroundMark} from './set-pieces.ts';
import {passagesFor} from './structure-board.ts';
import {fieldTactics} from './tactics.ts';
import {localActors} from './travel.ts';
import type {Actor,Cell,GameState,Tile} from './types.ts';

export const RIDGE_BONUS=2, THORN_DAMAGE=3;
const breakable=new Set<Tile['decoration']>([undefined,'rock','ruin','tree','gate-rubble','masonry','rubble',
  'crates','fence','bramble','bollard','parapet','sandbin','pier-stump','shelf-empty']);
export const groundAt=(game:GameState,at:Cell)=>fieldTactics(game)?game.tiles[at.y*game.width+at.x]?.terrain:undefined;
export const entryCost=(game:GameState,at:Cell)=>groundAt(game,at)==='thorns'?2:1;
export const ridgeBonus=(game:GameState,from:Cell,to:Cell)=>
  distance(from,to)>1&&groundAt(game,from)==='ridge'&&groundAt(game,to)!=='ridge'?RIDGE_BONUS:0;

/** Mark existing terrain after quest placement. Never close a route, move a
 * story prop, change the outer boundary or draw from the combat dice. */
export function placeTerrain(game:GameState){
  if(!fieldTactics(game))return;
  const avoid=[game.chest,game.exit,...game.actors,...passagesFor(game).map(p=>p.at),...(game.goal?.at??[])];
  const floor=connectedCells(game,game.actors[0]);
  const reach=new Set(floor.map(c=>cellKey(c.x,c.y)));
  const open=game.tiles.filter(t=>reach.has(cellKey(t.x,t.y))&&!t.waystone&&!t.landmark&&
    (!t.decoration||(isGroundMark(t.decoration)&&t.decoration!=='refuge'))&&!avoid.some(p=>!distance(t,p)));
  const side=hash(game.options.seed+'|terrain|'+game.scene)%2?1:-1;
  function mark(terrain:Tile['terrain'],at:Cell){
    const tile=open.filter(t=>!t.terrain).sort((a,b)=>distance(a,at)-distance(b,at))[0];
    if(tile)tile.terrain=terrain;
  }
  mark('ridge',{x:7,y:7+side*2});
  mark('thorns',{x:9,y:7-side});
  mark('thorns',{x:12,y:7+side});
  // Prefer a shortcut between two walkable sides over clearing a dead end.
  function score(t:Tile){
    const across=reach.has(cellKey(t.x-1,t.y))&&reach.has(cellKey(t.x+1,t.y));
    const through=reach.has(cellKey(t.x,t.y-1))&&reach.has(cellKey(t.x,t.y+1));
    return Math.abs(t.x-10)+2*Math.abs(t.y-7)-(across||through?7:0);
  }
  const wall=game.tiles.filter(t=>t.kind==='wall'&&t.x>0&&t.y>0&&t.x<game.width-1&&t.y<game.height-1&&
    breakable.has(t.decoration)&&!avoid.some(p=>!distance(t,p))&&
    neighbors(t.x,t.y).filter(c=>reach.has(cellKey(c.x,c.y))).length>=2)
    .sort((a,b)=>score(a)-score(b))[0];
  if(wall)wall.terrain='cracked';
}

export function breakWall(game:GameState,wall:Tile){
  if(wall.terrain!=='cracked'||wall.kind!=='wall'||!fieldTactics(game))throw new Error('No cracked obstacle here.');
  wall.kind='path';
  delete wall.terrain;
  delete wall.decoration;
}

export function clearPassage(game:GameState,hero:Actor){
  const wall=game.tiles.find(t=>t.terrain==='cracked');
  if(!wall||distance(hero,wall)!==1||hero.actionUsed||hero.enemy)throw new Error('Stand beside a cracked obstacle with an action left.');
  breakWall(game,wall);
  hero.actionUsed=true;
  return `${hero.name} breaks through the cracked obstacle. The way is open.`;
}

/** Trace displacement before applying it. Only forced entry triggers thorn damage. */
export function pushPath(game:GameState,target:Actor,from:Cell,squares:number){
  const dx=target.x-from.x,dy=target.y-from.y;
  const step=Math.abs(dx)>=Math.abs(dy)?{x:Math.sign(dx),y:0}:{x:0,y:Math.sign(dy)};
  let x=target.x,y=target.y,thorns=false;
  const others=localActors(game).filter(a=>a.id!==target.id&&!a.defeated);
  if(dx||dy)for(let i=0;i<squares;i++){
    const next={x:x+step.x,y:y+step.y};
    if(!walkable(game,next.x,next.y)||others.some(a=>!distance(a,next))){
      const wall=groundAt(game,next)==='cracked'?game.tiles[next.y*game.width+next.x]:undefined;
      return {x,y,thorns,wall,slammed:true};
    }
    if(groundAt(game,next)==='thorns')thorns=true;
    x=next.x;y=next.y;
  }
  return {x,y,thorns,wall:undefined,slammed:false};
}

export function burstTargets(game:GameState,actor:Actor,target:Actor){
  if(!fieldTactics(game)||actor.enemy||actor.heroClass!=='mage'||!target.enemy)return [];
  return localActors(game).filter(a=>a.enemy&&!a.defeated&&a.hp>0&&distance(a,target)===1)
    .sort((a,b)=>a.hp-b.hp).slice(0,2);
}
export const burstDamage=(target:Actor)=>target.rooted?3:2;
