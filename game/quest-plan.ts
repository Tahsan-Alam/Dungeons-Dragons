import {fitStoryToLength,lastPlannedChapter,type StoryBlueprint} from './creation.ts';
import {builtInTale} from './lore.ts';
import {TALES} from './presets.ts';
import {ADVENTURE_CHAPTERS} from './types.ts';

type Length=keyof typeof ADVENTURE_CHAPTERS;

/** Review and start use the same fitted story. A chapter has room for one structure,
    one event and up to three distinct requested enemy types. Keep the original for edits. */
export function questPlan(world:StoryBlueprint,length:Length){
 const planned=lastPlannedChapter(world),chapters=ADVENTURE_CHAPTERS[length];
 let story=fitStoryToLength(world,chapters);
 if(builtInTale(world)==='lantern'&&world.synopsis===TALES.find(tale=>tale.id==='lantern')?.premise&&length!=='standard'){
  const opening=length==='short'?'One last lantern shard lies hidden in Starfall Market.':'Five lantern shards lie along a forest road.';
  story={...story,synopsis:opening+' Bring the light home before the paths between villages vanish.'};
 }
 if(planned<=chapters)return {story,summary:'',route:[]};
 const count=(s:StoryBlueprint)=>[
  s.encounters?.reduce((n,chapter)=>n+chapter.enemies.length,0)??0,
  s.encounters?.filter(chapter=>chapter.event).length??0,
  s.structures?.length??0
 ];
 const before=count(world),after=count(story);
 const changes=['enemy groups','events','structures'].flatMap((label,i)=>before[i]===after[i]?[]:[`${after[i]} of ${before[i]} ${label}`]);
 const summary=`This version combines ${planned} chapters into ${chapters===1?'one':chapters}.`+
  (changes.length?` It keeps ${changes.join(', ')}. Choose ${planned<=3?'Standard':'Long'} for the full plan.`:'');
 const route=Array.from({length:chapters},(_,i)=>({
  place:story.locations[i%story.locations.length],chapter:story.encounters?.find(entry=>entry.chapter===i+1)
 }));
 return {story,summary,route};
}
