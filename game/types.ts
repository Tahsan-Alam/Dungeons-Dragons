import type {RealmEnemyArt} from './realm-encounters.ts';
import type {StoryState,StoryRecord} from './campaign.ts';
import type {AdventureBlueprint,HeroProfile} from './creation.ts';
import type {StructureBoard} from './structure-board.ts';
import type {TravelState} from './travel.ts';
export const ADVENTURE_CHAPTERS = {short: 1, standard: 3, long: 5} as const;
export type RulesMode = 'simple' | 'classic';
export type HeroClass = 'knight' | 'ranger' | 'mage' | 'cleric' | 'guardian' | 'rogue' | 'bard' | 'druid';
export const HERO_CLASSES: readonly HeroClass[] = ['knight','ranger','mage','cleric','guardian','rogue','bard','druid'];
export type Narrator = 'warm' | 'dramatic' | 'wry';
export type Biome = 'woodland' | 'ruins' | 'coast';
/** How hard the tactics edition plays (game/tactics.ts). */
/** A foe's behaviour in the tactics edition (game/tactics.ts). */
export type FoeRole = 'brute' | 'skirmisher' | 'archer' | 'mender' | 'caller' | 'minion';
/** What a foe will do on its next turn, shown to the players. */
export interface Intent { kind: 'strike' | 'mend' | 'call'; targetId?: string }
/** A middle chapter's goal (tactics edition). `at` holds the rifts, the lantern stone or the captive. */
export type GoalKind = 'rifts' | 'hold' | 'rescue';
export interface ChapterGoal { kind: GoalKind; at: Cell[]; /** Rifts sealed, by index. */ sealed?: boolean[]; /** Rounds held, or rounds the captive has waited. */ progress: number; need: number; /** Helpers the rifts have spilled. */ spawned?: number; done: boolean; failed?: boolean }
export type BoonId = 'vigor' | 'aim' | 'bulwark' | 'stride' | 'tonic' | 'focus' | 'light';
export type Rune = 'ember' | 'bloom' | 'gale';
export type Temper = 'bold' | 'wary' | 'loyal';
export type Relic = 'brooch' | 'mantle' | 'boots';
export type Landmark = 'well' | 'prism' | 'briars';
export type Difficulty = 'story' | 'adventurer' | 'heroic';
export interface GameOptions { rules: RulesMode; seed: string; narrator: Narrator; biome: Biome; companions: number; storyPrompt?:string; narratorPrompt?:string; characterPrompt?:string; aiEnabled?:boolean; builtInOnly?:boolean; duration?:'short'|'standard'|'long'; creation?:AdventureBlueprint; /** Tactics edition only; absent means Adventurer. */ difficulty?:Difficulty; }
export interface PlayerSpec { customHero?:HeroProfile; id: string; name: string; heroClass: HeroClass; color: string; bot: boolean; }
/** Landmark props of an authored chapter (game/set-pieces.ts). They stand on wall tiles; `span` marks the extra tiles a wide prop covers. */
export type SetPieceProp = 'span' | 'shop' | 'stall' | 'salt-stall' | 'stall-skew' | 'oil-cart' | 'lamp' | 'gate-left' | 'gate-right' | 'gate-rubble' | 'masonry' | 'carving' | 'arch' | 'rubble' | 'cage-empty' | 'cage-lit' | 'crates' | 'bollard' | 'quay' | 'stairs'
  | 'fence' | 'waymark-lit' | 'waymark-dark' | 'standing-stone' | 'shrine' | 'road-on' | 'threshold' | 'wolf-eyes'
  | 'parapet' | 'banner' | 'retaining' | 'slope' | 'pillar' | 'treasury' | 'crown' | 'wall-torch' | 'wall-banner' | 'gatepost'
  | 'workshop' | 'workshop-wide' | 'workshop-narrow' | 'workshop-counter' | 'worktable' | 'worktable-invoice' | 'sandbin' | 'rack' | 'rack-marked' | 'stairs-down'
  | 'pier' | 'pier-repaired' | 'pier-stump' | 'niche' | 'vault-door' | 'sea-door' | 'stairs-up'
  | 'bramble' | 'moonwell' | 'shelf' | 'shelf-empty' | 'lectern' | 'orrery' | 'wreck';
/** Marks painted on the ground: cobbles, cart grooves, pier planks, a loading square, a shard of lens glass, low water (on water tiles), the shrine's refuge, flagstones and a trampled path;
    the ridge's drop (on water tiles), cart ruts along a road, grass leaning in the wind, ashlar paving, wet slate, the chalked tally mark, damp vault stone and a drainage grate. */
export type GroundMark = 'cobble' | 'groove' | 'deck' | 'loading' | 'glass' | 'hollow' | 'refuge' | 'flagstone' | 'trampled'
  | 'drop' | 'rut' | 'wind' | 'ashlar' | 'slate' | 'tally' | 'vault' | 'grate'
  | 'stones' | 'pages' | 'stars' | 'steps' | 'sand' | 'bridge';
/** The Hollow Keepers: the built-in tales' named finales, the custom-tale boss pool, and the untitled Keeper of edition-2 custom tales. */
export type KeeperKind = 'wolf' | 'dragon' | 'warden' | 'hollow' | 'thornhound' | 'grey-wolf' | 'giant' | 'drake' | 'eye' | 'tide-warden';
export interface Cell { x: number; y: number; }
/** A signature attack announced on one turn and resolved, exactly as stored, on the Keeper's next turn. */
export interface KeeperPlan { move: 'hunt' | 'breath' | 'tide'; targetId?: string; tiles: Cell[]; route?: Cell[]; landing?: Cell; arcs?: Cell[][]; round: number; }
export interface Tile { x: number; y: number; kind: 'grass' | 'path' | 'water' | 'wall'; terrain?: 'ridge' | 'thorns' | 'cracked'; waystone?: true; landmark?: Landmark; decoration?: 'tree' | 'rock' | 'flower' | 'mushroom' | 'ruin' | SetPieceProp | GroundMark; }
export interface Actor { customHero?:HeroProfile; id: string; playerId?: string; name: string; heroClass: HeroClass; color: string; enemy: boolean; bot: boolean; x: number; y: number; hp: number; maxHp: number; ac: number; speed: number; movement: number; actionUsed: boolean; guarding: boolean; potions: number; abilityUses: number; initiative: number; deathSuccesses: number; deathFailures: number; defeated: boolean;
  /** Shield wall: the guardian taking hits for this actor until the guardian's next turn. */ guardedBy?: string;
  /** Board occupied by a hero. Omitted on the first chapter's main board. */ location?: string;
  /** Latest chapter in which this hero has received first-arrival recovery. */ reachedScene?: number;
  /** Inspire: advantage on this actor's next attack roll. */ inspired?: boolean;
  /** Entangle: this actor cannot move on its next turn. */ rooted?: boolean;
  /** The final guardian of a chapter (game/keepers.ts). Absent on every other actor and on older saves. */ keeper?: KeeperKind;
  /** The Keeper's announced signature attack, resolved on its next turn exactly as stored. */ plan?: KeeperPlan;
  /** True after a signature attack resolves: the next turn is an ordinary one. */ keeperRest?: boolean;
  /** A Keeper whose pounce missed is open to attack (−3 Armor Class) until its next turn. */ exposed?: boolean;
  /** Curated enemy art for a creature named in a reviewed realm. */ realmArt?: RealmEnemyArt;
  /** Tactics edition: a foe's behaviour and its announced next move. */ role?: FoeRole; intent?: Intent;
  /** Tactics edition: this hero's once-per-fight technique is spent. */ techniqueUsed?: boolean;
  /** Tactics edition: gifts chosen between chapters, and the three on offer until one is chosen. */ boons?: BoonId[]; boonOffer?: BoonId[];
  /** One choice per visited chapter. Ember stays on its chapter until a hit. */
  runes?: {scene:number; rune:Rune; rank:number; spent?:boolean}[];
  /** A single worn relic. The chapter list prevents swapping twice on a return visit. */
  relic?: Relic;
  outfitted?: number[];
  temper?: Temper;
  reacted?: boolean;
  /** The hero who created a short-lived opening against this foe. */
  openedBy?: string;
  /** A painting (a server id): the player's own hero's chosen portrait, or a world's painted creature. Presentation only; no rule reads it. */ portrait?: string; }
/** `bonus` and `ac` describe the roll for display (roll + bonus against AC); events recorded before they existed lack them. */
export interface AttackResult { targetId: string; action: 'attack' | 'ability'; hit: boolean; critical: boolean; damage: number; bonus?: number; ac?: number; assistedBy?: string; coveredBy?: string; }
export interface GameEvent {
  check?:{name:string;bonus:number;dc:number;success:boolean;effect:string};
  id: number; kind: 'story' | 'action' | 'roll' | 'system'; text: string; actorId?: string; roll?: number; attack?: AttackResult;
  /** Tactics 2. Steps count the path taken, including detours. */
  round?: number; steps?: number; moveCost?: number; outcome?: 'down' | 'defeated';
}
export interface GameState { /** Preserve old replay rewards when absent. */ chestLimit?:true; trials?:TrialRecord[]; /** Global round at first arrival, for parties that travel separately. */ chapterStart?:Record<number,number>; decisions?: {scene:number;choice:Decision;heroId:string}[]; usedSites?: number[]; travel?:TravelState; /** Last chapter whose authored event has fired (0-based). */ realmEventScene?:number; structure?:StructureBoard; story?:StoryState; schemaVersion: 1; /** Narration edition (game/lore.ts); absent on saves made before it. */ lore?: number; /** Rules edition (game/tactics.ts); absent on saves made before it, which keep the earlier rules. */ tactics?: number; /** Lantern light left for revivals (tactics edition). */ lantern?: number; /** This board's chapter goal (tactics edition). */ goal?: ChapterGoal; options: GameOptions; rng: number; status: 'playing' | 'victory' | 'defeat'; width: number; height: number; tiles: Tile[]; actors: Actor[]; activeActorId: string; turnOrder: string[]; round: number; scene: number; sceneName: string; objective: string; relics: number; exit: {x:number;y:number}; chest: {x:number;y:number;opened:boolean}; events: GameEvent[]; eventSequence: number; }
export type Decision = 'escort'|'pursue'|'shelter'|'rally';
export type Skill = 'divert'|'parley'|'search'|'protect'|'disrupt';
export type TrialAction = {type:'trial'; skill:Skill; subjectId:string};
export interface TrialRecord {scene:number;heroId:string;skill:Skill;targetId:string;roll:number;bonus:number;dc:number;success:boolean;outcome:string;}
export type GameAction = TrialAction | {type:'decide'; choice:Decision} | {type:'break'} | { type: 'equip'; relic: Relic } | { type: 'activate'; site: Landmark } | { type: 'attune'; rune: Rune } | { type: 'passage'; passageId: number } | { type: 'move'; x: number; y: number } | { type: 'attack' | 'ability'; targetId: string } | { type: 'technique'; targetId?: string } | { type: 'boon'; boon: BoonId } | { type: 'guard' | 'potion' | 'end' | 'interact' | 'advance' };
/** `heroId` names the roster hero (game/presets.ts) the player chose, when they chose one. */
export interface RoomPlayer extends PlayerSpec { editing?:boolean; ready: boolean; lastSeen: number; heroId?: string; }
/** What anyone holding a party code may see before joining: enough to recognise the invitation. */
export interface RoomPreview { code: string; title: string; world: string; biome: Biome; host: string; started: boolean; capacity: number; players: { name: string; heroId?: string; heroClass: HeroClass; bot: boolean; ready: boolean }[]; }
export type ReplayCommand = {type:'narration';record:StoryRecord}|{type:'steer';text:string}|{type:'action';playerId:string;action:GameAction;travel?:true}|{type:'depart';playerId:string;run:boolean};
export interface ReplayArchive { schemaVersion:1; initial:GameState; commands:ReplayCommand[]; complete:boolean; }
export interface TableMessage {id:number;playerId:string;name:string;question:string;answer:string;local:boolean;position:string}
export interface TurnPace {seconds:number;since:number;deadline?:number;assisted?:string}
export interface RoomView { preparing?:boolean; pace?:TurnPace; dialogue?:TableMessage[]; checkedAt?:number; code: string; hostId: string; version: number; players: RoomPlayer[]; options: GameOptions; game: GameState | null; createdAt: number; replay?:ReplayArchive; }
export interface Session { code: string; playerId: string; token: string; }
export const DEFAULT_OPTIONS: GameOptions = {rules:'simple', seed:'moss-and-moonlight', narrator:'warm', biome:'woodland', companions:2};
export const HERO_COLORS = ['#ef997c','#a3bbf0','#edcf75','#b19bd3','#8ac4ae','#f0a6b2','#87bdcf','#cbad81','#b2c877','#a4a4bf'];
export const CLASS_INFO: Record<HeroClass,{name:string; description:string; ability:string; range:number}> = {
 knight: {name:'Knight',description:'Sturdy defender · close combat',ability:'Power strike',range:1},
 ranger: {name:'Ranger',description:'Quick-footed scout · ranged bow',ability:'Aimed shot',range:5},
 mage: {name:'Mage',description:'Spellcaster · ranged magic',ability:'Arcane burst',range:4},
 cleric: {name:'Cleric',description:'Party healer · close combat',ability:'Healing light',range:1},
 guardian: {name:'Guardian',description:'Shield-bearer · protects allies',ability:'Shield wall',range:1},
 rogue: {name:'Rogue',description:'Quick blade · strikes from the flank',ability:'Sneak attack',range:1},
 bard: {name:'Bard',description:'Storyteller · inspires the party',ability:'Inspire',range:4},
 druid: {name:'Druid',description:'Wild caller · controls the field',ability:'Entangle',range:4},
};
/** Abilities aimed at an ally instead of an enemy. */
export const SUPPORT_ABILITY: Partial<Record<HeroClass,true>> = {cleric:true,guardian:true,bard:true};
/** Abilities that make no attack roll. */
export const NO_ROLL_ABILITY: Partial<Record<HeroClass,true>> = {cleric:true,guardian:true,bard:true,druid:true};
