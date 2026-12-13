import type {GameState} from '../../game/types';

/** Ground-scale symbols share the board projection in both views. */
export function FieldMarks({game,scene}:{game:GameState;scene:boolean}){
 return <g pointerEvents="none">
  {game.tiles.filter(t=>t.terrain&&(!scene||t.terrain!=='cracked')).map(t=><g key={t.x+','+t.y} transform={`translate(${t.x*50+25} ${t.y*50+25})`}
   role="img" aria-label={t.terrain==='ridge'?'High ground':t.terrain==='cracked'?'Cracked obstacle':'Thorns'}>
   {t.terrain==='ridge'?<>
    <path d="M-20 10L-16-6 -6-13 10-12 20 0 18 11 3 17Z" fill="#637675" stroke="#354a54" strokeWidth="2"/>
    <path d="M-19 6L-16-7 -5-15 11-13 20-2 17 6 1 11Z" fill="#90aea9" stroke="#354a54" strokeWidth="2"/>
    <path d="M-10 2L0-6 10 2M-7 7L0 2 7 7" stroke="#fff1c1" strokeWidth="3" fill="none" strokeLinejoin="round"/>
   </>:t.terrain==='thorns'?<>
    <ellipse rx="19" ry="13" fill="#844e40" opacity=".45"/>
    <path d="M-19 6Q-12-18 4-2T19-5M-14-8Q2 16 15 2M-11 8Q-2-13 16-8" stroke="#71382b" strokeWidth="3.4" fill="none"/>
    <path d="M-15 0L-20-8 -10-5ZM2-5L4-15 8-6ZM7 6L14 14 13 3ZM-8 5L-4 15 -2 4Z" fill="#f8b36c" stroke="#743721" strokeWidth="1.6"/>
   </>:<CrackMark/>}
  </g>)}
 </g>;
}

export function CrackMark(){
 return <path d="M-10 5L-2-6 -3 1 10-6 1 7 2 0Z" stroke="#452f26" strokeWidth="2" strokeLinejoin="round" fill="#ffe6aa"/>;
}
