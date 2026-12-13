import {LANDMARK,landmark,siteSpent} from '../../game/landmarks.ts';
import type {GameState} from '../../game/types.ts';
import {SCENE_DEPTH} from './board-projection';

/** Terrain stays on the same square when swapping the scene for the tactical map. */
export function LandmarkMark({game,scene}:{game:GameState;scene:boolean}){
 const tile=landmark(game);
 if(!tile)return null;
 const type=tile.landmark,spent=siteSpent(game);
 const color=type==='well'?'#84ecff':type==='prism'?'#ffe38b':'#a5ed99';
 const upright=scene&&!game.actors.some(a=>!a.defeated&&a.x===tile.x&&a.y===tile.y);
 return <g role="img" aria-label={LANDMARK[type].name+(spent?' · spent':'')} pointerEvents="none"
  transform={`translate(${tile.x*50+25} ${tile.y*50+25})`} opacity={spent ? .44:1} strokeLinejoin="round" strokeLinecap="round">
  <circle r="22" fill="#193344" stroke="#1a2b31" strokeWidth="2"/>
  <circle r="19" fill="none" stroke={color} strokeWidth="2" strokeDasharray="12 3"/>
  <g transform={upright?`scale(1 ${1/SCENE_DEPTH}) translate(0 -12)`:'scale(.86)'}>
   {type==='well'?<>
    <path d="M-16 2V12Q0 21 16 12V2" stroke="#183443" fill="#69899b" strokeWidth="2"/>
    <ellipse cy="2" rx="17" ry="7" fill="#267f9e" stroke="#b6e0e7" strokeWidth="3"/>
    <path d="M-8 7V14M5 9V16" stroke="#344e66" strokeWidth="2"/>
    <path d="M0-21C-2-15-8-11-7-6C-7 3 7 3 7-6C8-11 2-15 0-21Z" fill="#55cbe9" stroke="#163f5c" strokeWidth="2"/>
    <path d="M-4-8Q-5-5-2-4" fill="none" stroke="#e5ffff" strokeWidth="2"/>
   </>:type==='prism'?<>
    <path d="M-16 13L-10 6H10L16 13L0 17Z" fill="#6c6775" stroke="#333346" strokeWidth="2"/>
    <path d="M0-20L10-5 0 8-10-5Z" fill="#ffbd54" stroke="#593f24" strokeWidth="2"/>
    <path d="M0-18V5L8-5Z" fill="#fff8ba"/>
    <path d="M-18-5H-14M14-5H18M11-14L14-18M-11-14L-14-18" stroke="#f4ad41" strokeWidth="3"/>
   </>:<>
    <path d="M-14 13Q-20-14 0-16Q20-14 14 13" stroke="#243e30" strokeWidth="8" fill="none"/>
    <path d="M-14 13Q-20-14 0-16Q20-14 14 13" stroke="#8eb670" strokeWidth="4" fill="none"/>
    <path d="M-15 3L-7-4-14-6M14-5L7-1 15 4M-5-15L0-6 4-15" fill="#cbed91" stroke="#314f3a" strokeWidth="1.5"/>
    <circle cy="-16" r="4" fill="#fcaf86" stroke="#6b3b37" strokeWidth="2"/>
   </>}
  </g>
 </g>;
}
