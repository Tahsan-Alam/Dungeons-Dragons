import type {StoryBlueprint} from './creation.ts';
import {TALES} from './presets.ts';

// Camp can offer more adventures without adding regions to the atlas.
// Each page uses the same three-chapter setup as a custom solo story.
export const STARTER_PAGES:readonly StoryBlueprint[][]=[
 TALES.map(tale=>tale.story),
 [
  {title:'The Last Bell',world:'The Sunken Choir',biome:'coast',worldColor:'teal',timeline:'One hour before high tide',
   synopsis:'A drowned bell tower breaks the surface once each winter. Ring the bell before the sea returns or the fishing fleet will follow its echo down.',
   locations:['The empty quay','The kelp stairs','The belfry'],
   encounters:[{chapter:1,enemies:[{name:'Bell Diver',art:'crab-knight',role:'melee'}],event:{kind:'omen',name:'A distant toll',description:'The water in every boat trembles in time with the bell.'}}]},
  {title:'The Moth Atlas',world:'Starfall Grove',biome:'woodland',worldColor:'lavender',timeline:'Under a moonless sky',
   synopsis:'The stars have folded their wings and vanished into the woods. Find the moth that carries the North Star and lead it back into the sky.',
   locations:['The silk orchard','The glass cocoon','The highest branch'],
   encounters:[{chapter:1,enemies:[{name:'Lost Constellation',art:'star-moth',role:'ranged'}],event:{kind:'omen',name:'Stardust',description:'A trail of silver powder rises from the leaves into the dark.'}}]},
  {title:'Ash & Oath',world:'Cinderwatch',biome:'ruins',worldColor:'orange',timeline:'On the eve of the coronation',
   synopsis:'A dragon has stolen the queen’s voice. Follow its trail of embers and learn what the queen promised it before her coronation.',
   locations:['The scorched gate','The oath hall','The kiln throne'],
   encounters:[{chapter:1,enemies:[{name:'Ember Drake',art:'dragon',role:'ranged'}],event:{kind:'omen',name:'Echo',description:'The queen’s voice calls out from a cold hearth.'}}]},
 ],
 [
  {title:'A Thief of Hours',world:'The Brass Court',biome:'ruins',worldColor:'gold',timeline:'During the second noon',
   synopsis:'Every time the clock strikes twelve, a citizen disappears. Climb inside the clock tower to catch the thief who keeps winding the day back.',
   locations:['The sundial court','The pendulum bridge','The clock face'],
   encounters:[{chapter:1,enemies:[{name:'Minute Hand',art:'clay-sentinel',role:'melee'}],event:{kind:'omen',name:'Déjà vu',description:'Your own footprints lead you up the steps.'}}]},
  {title:'Ink on the Tide',world:'Inkwell Bay',biome:'coast',worldColor:'blue',timeline:'The night of the black tide',
   synopsis:'The sea has turned to ink. A letter washes up in your own handwriting, begging you to stop tomorrow’s ship from sailing.',
   locations:['The paper beach','The smuggler’s jetty','The midnight ferry'],
   encounters:[{chapter:1,enemies:[{name:'Blot',art:'ink-wisp',role:'ranged'}],event:{kind:'omen',name:'Postscript',description:'One more line of writing appears as the waves recede.'}}]},
  {title:'The Walking Orchard',world:'Briar Vale',biome:'woodland',worldColor:'pink',timeline:'The first day of spring',
   synopsis:'At dawn the orchard pulled up its roots and marched away with the village asleep in its branches. Follow the blossom trail and bring everyone home.',
   locations:['The hollow meadow','The blossom trail','The wandering village'],
   encounters:[{chapter:1,enemies:[{name:'Briar Tender',art:'root-guardian',role:'melee'}],event:{kind:'omen',name:'A moving shadow',description:'A cottage sways above the treetops.'}}]},
 ],
];
