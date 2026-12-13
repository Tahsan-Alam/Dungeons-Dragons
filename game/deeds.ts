import {hasTrials} from './tactics.ts';
import type {Decision,GameState,Skill} from './types.ts';

const legacies:Record<Decision,{memory:string;gift:string;skill:Skill}>={
 escort:{memory:'You brought the scout to safety.',gift:'The scout left a trail of cache marks. +2 to search for supplies.',skill:'search'},
 pursue:{memory:'You followed the tracks while the scout slipped away.',gift:'You know the patrol signals. +2 to create a diversion.',skill:'divert'},
 shelter:{memory:'You spent the last spark on shelter.',gift:'A coal still glows in the lantern. +2 to protect a wounded hero.',skill:'protect'},
 rally:{memory:'You taught the lantern a rallying song.',gift:'The melody steadies your voice. +2 to negotiate a surrender.',skill:'parley'},
};

/** Derive benefits from the party record so revisiting a chapter never grants a second reward. */
export function favors(game:GameState){
 if(!hasTrials(game))return [];
 const previous=game.decisions?.find(d=>d.scene===game.scene-1);
 const gifts=previous?[legacies[previous.choice]]:[];
 if(game.trials?.some(t=>t.scene<game.scene&&t.skill==='parley'&&t.success)){
  gifts.push({memory:'You spared a guardian.',gift:'Word of your mercy has spread. +2 to negotiate a surrender.',skill:'parley'});
 }
 return gifts;
}

export function chapterConsequence(game:GameState){
 return favors(game).map(f=>f.gift).join(' ');
}

export function chapterMemory(game:GameState,scene=game.scene){
 if(!hasTrials(game))return '';
 const decision=game.decisions?.find(d=>d.scene===scene);
 return [decision&&legacies[decision.choice].memory,...(game.trials??[]).filter(t=>t.scene===scene).map(t=>t.outcome)]
  .filter(Boolean).join(' ');
}

export function recall(game:GameState){
 const memories=[chapterMemory(game),chapterConsequence(game),chapterMemory(game,game.scene-1)];
 return memories.filter(Boolean).join(' ');
}

/** A closing beat grounded in a choice the party actually made. */
export function epilogue(game:GameState){
 if(!hasTrials(game)||game.status!=='victory')return '';
 const mercy=game.trials?.find(t=>t.skill==='parley'&&t.success);
 const hero=game.actors.find(a=>a.id===mercy?.heroId);
 if(hero)return `At the last bend, a familiar guardian steps out of the mist. “You kept your word, ${hero.name}. Let me guide you home.”`;
 const scout=game.decisions?.find(d=>d.choice==='escort'||d.choice==='pursue');
 if(scout?.choice==='escort')return 'The scout you rescued runs ahead, lighting a lamp in every window along the road home.';
 if(scout)return 'Beside the last milepost, the scout’s lone trail turns into a dozen sets of footprints. Someone else came looking.';
 return '';
}
