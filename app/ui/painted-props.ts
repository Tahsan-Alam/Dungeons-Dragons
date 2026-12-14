import type {SheetPiece} from './world-sheet.ts';

// Reuse the original pixels. Small changes in light and silhouette are keyed
// to the tile, so a turn or a change of camera never reshuffles the scenery.
const shrubs=['','scale(-.92 .85) rotate(-3)','scale(.87 .94) rotate(3)','scale(-.98 .98)'];
const walls=['','scale(-1 .94)','scale(1 .98)','scale(-1 1)'];
const light=['','brightness(.94) saturate(.96)','brightness(1.06) saturate(1.05)','brightness(.98)'];

export function paintedVariation(kind:SheetPiece,variant:number){
 if(kind==='chest'||!variant)return {};
 return {transform:(kind==='wall'?walls:shrubs)[variant],filter:light[variant]};
}
