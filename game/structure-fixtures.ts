import {hash} from './seed.ts';
import type {StructureRecipe} from './structure-recipe.ts';
import type {Biome} from './types.ts';

const FIXTURES: Record<Biome, StructureRecipe[]> = {
  woodland: [
    {name: 'The lamplighter’s workshop', rooms: [
      {name: 'Wickmakers’ Hall', description: 'Half-cut wicks hang from an oaken beam. The scent of beeswax still clings to the boards.', entrance: 'door', terrain: 'timber', parent: -1, guarded: false},
      {name: 'Ember Cellar', description: 'Clusters of copper lantern frames catch the last light from above.', entrance: 'trapdoor', terrain: 'stone', parent: 0, guarded: true},
      {name: 'The Root Gallery', description: 'The roots of the old hawthorn have pushed through the cellar wall and braided around a row of empty jars.', entrance: 'secret', terrain: 'cavern', parent: 1, guarded: false},
    ]},
    {name: 'Foxglove Burrow', rooms: [
      {name: 'Hawthorn Den', description: 'A wayfarer left dry bundles of foxglove along the shelves cut into the clay.', entrance: 'cave', terrain: 'cavern', parent: -1, guarded: false},
    ]},
  ],
  ruins: [
    {name: 'The surveyors’ archive', rooms: [
      {name: 'The Stacks', description: 'Chalked routes cross every flagstone. There are more paths marked here than anyone remembers above.', entrance: 'secret', terrain: 'stone', parent: -1, guarded: false},
      {name: 'The Chart Room', description: 'An abandoned drafting table holds a chart of the sky exactly as the surveyors last saw it.', entrance: 'door', terrain: 'stone', parent: 0, guarded: true},
      {name: 'The Copyists’ Loft', description: 'Blank vellum curls on old wooden benches. The inkpots have long since dried.', entrance: 'trapdoor', terrain: 'timber', parent: 0, guarded: false},
    ]},
    {name: 'The broken observatory', rooms: [
      {name: 'The Meridian Vault', description: 'A line of silver in the floor points to a ceiling that fell centuries ago.', entrance: 'trapdoor', terrain: 'stone', parent: -1, guarded: true},
    ]},
  ],
  coast: [
    {name: 'The tideglass caves', rooms: [
      {name: 'The Echo Pool', description: 'The surf sounds close enough to touch. Sea glass sparkles where the water withdrew.', entrance: 'cave', terrain: 'cavern', parent: -1, guarded: false},
      {name: 'Mooring Vault', description: 'Shallow letters carved into the wet stone record the names of boats that once sheltered here.', entrance: 'secret', terrain: 'stone', parent: 0, guarded: true},
      {name: 'The Keeper’s Walk', description: 'The planks creak above hollow rock. A snapped line still hangs from an iron cleat.', entrance: 'door', terrain: 'timber', parent: 1, guarded: false},
    ]},
    {name: 'The old ropehouse', rooms: [
      {name: 'The Rope Walk', description: 'A length of salted hemp stretches the width of the room, as though its makers only just set it down.', entrance: 'door', terrain: 'timber', parent: -1, guarded: false},
    ]},
  ],
};

/** Cached, seed-stable content. Choosing a structure never advances the adventure RNG. */
export function structureFixture(seed: string, biome: Biome, chapter: number): StructureRecipe | null {
  const draw = hash(`${seed}|structure|${biome}|${chapter}`);
  if (draw % 4 === 0) return null;
  const pool = FIXTURES[biome];
  return structuredClone(pool[(draw >>> 4) % pool.length]);
}
