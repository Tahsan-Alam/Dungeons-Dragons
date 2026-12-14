import type {GameState} from './types.ts';

export const REALM_ENEMY_ART = [
  'bramble-imp', 'moss-goblin', 'thornling', 'root-guardian', 'clay-sentinel', 'oathbound-guard', 'ridge-giant',
  'sealwax-ooze', 'mirewisp', 'star-moth', 'mist-eel', 'ink-wisp', 'vault-imp', 'paper-golem',
  'shell-bandit', 'salt-wisp', 'crab-knight', 'glass-eye', 'tide-imp', 'wolf', 'dragon', 'warden',
] as const;
export const REALM_EVENT_KINDS = ['omen', 'hazard', 'relief'] as const;
export type RealmEnemyArt = typeof REALM_ENEMY_ART[number];
export interface RealmEnemy { name: string; appearance?: string; art: RealmEnemyArt; role: 'melee' | 'ranged' }
export interface RealmEvent { name: string; description: string; kind: typeof REALM_EVENT_KINDS[number] }
export interface RealmChapter { chapter: number; enemies: RealmEnemy[]; event: RealmEvent | null }

export const realmChapter = (game: Pick<GameState,'options'|'scene'>) => game.options.creation?.story.encounters?.find(entry => entry.chapter === game.scene + 1);

const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const line = (value: unknown, max: number): value is string => typeof value === 'string' && !!value.trim() && value.length <= max && !/[<>\u0000-\u001f\u007f]/.test(value);

function parseEnemy(value: unknown): RealmEnemy | null {
  if (!record(value) || Object.keys(value).length !== ('appearance' in value ? 4 : 3) || !line(value.name, 40)
    || (value.appearance != null && !line(value.appearance, 160))
    || !REALM_ENEMY_ART.includes(value.art as RealmEnemyArt) || (value.role !== 'melee' && value.role !== 'ranged')) return null;
  return {name: value.name.trim(), ...(value.appearance ? {appearance: value.appearance.trim()} : {}), art: value.art as RealmEnemyArt, role: value.role};
}

function parseEvent(value: unknown): RealmEvent | null {
  if (!record(value) || Object.keys(value).length !== 3 || !line(value.name, 48) || !line(value.description, 180)
    || !REALM_EVENT_KINDS.includes(value.kind as RealmEvent['kind'])) return null;
  return {name: value.name.trim(), description: value.description.trim(), kind: value.kind as RealmEvent['kind']};
}

/** Model output chooses curated templates. The engine owns positions, stats, timing and outcomes. */
export function parseRealmChapters(value: unknown): RealmChapter[] | null {
  if (!Array.isArray(value) || value.length > 5) return null;
  const chapters: RealmChapter[] = [];
  for (const entry of value) {
    if (!record(entry) || Object.keys(entry).length !== 3 || typeof entry.chapter !== 'number'
      || !Number.isInteger(entry.chapter) || entry.chapter < 1 || entry.chapter > 5
      || chapters.some(chapter => chapter.chapter === entry.chapter) || !Array.isArray(entry.enemies) || entry.enemies.length > 3) return null;
    const enemies: RealmEnemy[] = [];
    for (const candidate of entry.enemies) {
      const enemy = parseEnemy(candidate);
      if (!enemy || enemies.some(other => other.name.toLowerCase() === enemy.name.toLowerCase())) return null;
      enemies.push(enemy);
    }
    const event = entry.event === null ? null : parseEvent(entry.event);
    if (entry.event !== null && !event) return null;
    chapters.push({chapter: entry.chapter, enemies, event});
  }
  return chapters.sort((a, b) => a.chapter - b.chapter);
}

const objectSchema = (properties: Record<string, unknown>) => ({type: 'object', properties, required: Object.keys(properties), additionalProperties: false});
// The same bound the validator checks, as a pattern: the model is held to it, so one long name cannot discard a whole draft.
const text = (maxLength: number) => ({type: 'string', minLength: 1, maxLength, pattern: `^[^<>\\u0000-\\u001f\\u007f]{1,${maxLength}}$`});
export const realmChaptersSchema = {
  type: 'array', maxItems: 5, items: objectSchema({
    chapter: {type: 'integer', enum: [1, 2, 3, 4, 5]},
    enemies: {type: 'array', maxItems: 3, items: objectSchema({
      name: text(40), appearance: {anyOf: [text(160), {type:'null'}]}, art: {type: 'string', enum: REALM_ENEMY_ART}, role: {type: 'string', enum: ['melee', 'ranged']},
    })},
    event: {anyOf: [objectSchema({name: text(48), description: text(180), kind: {type: 'string', enum: REALM_EVENT_KINDS}}), {type: 'null'}]},
  }),
};
