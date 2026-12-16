import {PLAYER_PROMPT_LIMIT,promptLength} from '../game/player-prompt.ts';
import {BOON_IDS,DIFFICULTIES} from '../game/tactics.ts';
import {isRelic} from '../game/relics.ts';
import {isLandmark} from '../game/landmarks.ts';
import {isRune} from '../game/waystones.ts';
import {isDecision} from '../game/decisions.ts';
import {savedReading} from '../game/ai.ts';
import {NARRATION_LIMIT} from '../game/campaign.ts';
import { ADVENTURE_CHAPTERS, DEFAULT_OPTIONS, HERO_COLORS } from '../game/types.ts';
import {chapterDelivery} from './ai-speech.ts';
import {lastPlannedChapter,parseBlueprint,parseHero} from '../game/creation.ts';
import type { BoonId, GameAction, GameOptions, HeroClass, RoomPlayer, RoomView, Session, TableMessage } from '../game/types.ts';
import { HERO_CLASSES } from '../game/types.ts';
import { HEROES } from '../game/presets.ts';
import { DEFAULT_TIMER,REMINDER_MS,TURN_TIMERS,companion,HEARTBEAT_MS,OFFLINE_AFTER } from '../game/party.ts';
import type { RoomPreview } from '../game/types.ts';
import { applyAction, createGame, runBots } from '../game/engine.ts';
import {chapterStructureRecipe,installChapterStructure,PREVIOUS_CHAPTER} from '../game/structure-board.ts';
import {appendReplay,newReplay} from '../game/replay.ts';
import type { RoomStore, StoredRoom } from './room-store.ts';
import {masterDescription} from '../game/game-master.ts';
import {cleanPrompt,installCampaign,acceptNarration,narrationFixture,applyStoryDirection} from '../game/campaign.ts';
import {playerBoard} from '../game/travel.ts';
import {guidancePosition,guidanceFixture} from '../game/guidance.ts';
import {legalChoices,fixtureChoice,trialChoices} from '../game/legal-actions.ts';
import {isSkill} from '../game/trials.ts';
import type {GameAI} from './ai-service.ts';
import {MAX_STRUCTURE_ROOMS} from '../game/structure-recipe.ts';

export const ROOM_CAPACITY = 10;
export const ROOM_LIFETIME = 30 * 24 * 60 * 60 * 1000;
export {OFFLINE_AFTER};
const HOST_TRANSFER_AFTER = 90_000;
const TRANSFER_LIFETIME = 3 * 60_000;
const CLASSES: readonly HeroClass[] = HERO_CLASSES;
export type RoomCommand =
  | {type:'configure';options:GameOptions;heroId?:string}
  | {type:'editing';editing:boolean}
  | {type:'hero';heroId?:string;customHero?:unknown}
  | {type:'ask';text:string}
  | {type:'pace';seconds:number}
  | {type:'countdown'|'resumeTurn'}
  | {type:'ready'; ready:boolean}
  | {type:'options'; options:GameOptions}
  | {type:'addBot'; heroClass?:HeroClass}
  | {type:'remove'; playerId:string}
  | {type:'start' | 'leave' | 'skip'}
  | {type:'action'; action:GameAction}
  | {type:'steer';text:string}
  | {type:'narrate'};

export class RoomError extends Error {
  status: number;
  code: string;
  room?: RoomView;
  constructor(message: string, status = 400, code = 'INVALID_REQUEST', room?: RoomView) {
    super(message); this.status = status; this.code = code; this.room = room;
  }
}
const reject = (message: string, status = 400, code = 'INVALID_REQUEST'): never => { throw new RoomError(message, status, code); };
const hash = async (text: string) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))).map(n => n.toString(16).padStart(2, '0')).join('');
const makeCode = (digest:string) => Array.from({length:6},(_,i)=>'ABCDEFGHJKLMNPQRSTUVWXYZ'[parseInt(digest.slice(i*2,i*2+2),16)%24]).join('');
function requestIdOf(input:unknown):string {
  if(input===undefined)return crypto.randomUUID();
  if(typeof input!=='string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(input))return reject('Use a newly generated random UUID for the request ID.');
  return input.toLowerCase();
}
async function admission(kind:'create'|'join',requestId:unknown,payload:unknown,scope='') {
  const id=requestIdOf(requestId);
  // A client-generated random UUID is the recovery secret, never a room code.
  // Domain separation produces stable credentials without storing plaintext.
  return {requestHash:await hash(`request:${kind}:${scope}:${id}`),payloadHash:await hash(JSON.stringify(payload)),
    playerId:await hash(`player:${kind}:${scope}:${id}`),token:await hash(`token:${kind}:${scope}:${id}`)};
}
const publicView = (record: StoredRoom): RoomView => structuredClone(record.room);
function nameOf(input: unknown): string {
  if (typeof input !== 'string') return reject('Enter a character name.');
  const value = input.trim();
  if (!value || value.length > 28 || /[\u0000-\u001f]/.test(value)) return reject('Use a character name between 1 and 28 letters.');
  return value;
}
function classOf(input: unknown): HeroClass {
  if (!CLASSES.includes(input as HeroClass)) return reject('Choose a valid character class.');
  return input as HeroClass;
}
export function validateOptions(input: unknown): GameOptions {
  if (!input || typeof input !== 'object') return reject('Choose adventure options.');
  const o = input as GameOptions;
  if (!['simple','classic'].includes(o.rules) || !['warm','dramatic','wry'].includes(o.narrator) || !['woodland','ruins','coast'].includes(o.biome)) return reject('These adventure options are not supported.');
  if (typeof o.seed !== 'string' || !o.seed.trim() || o.seed.length > 64 || /[\u0000-\u001f]/.test(o.seed)) return reject('Use an adventure seed between 1 and 64 characters.');
  if (!Number.isInteger(o.companions) || o.companions < 0 || o.companions > 9) return reject('Choose between 0 and 9 companions.');
  const prompts:Partial<GameOptions>={};
  if(o.narratorPrompt!==undefined){
   if(typeof o.narratorPrompt!=='string'||promptLength(masterDescription(o.narratorPrompt))>PLAYER_PROMPT_LIMIT)
    return reject('Keep the Game Master description within '+PLAYER_PROMPT_LIMIT+' characters.');
   prompts.narratorPrompt=cleanPrompt(o.narratorPrompt,o.narratorPrompt.length);
  }
  for(const key of ['storyPrompt','characterPrompt'] as const){if(o[key]!==undefined){if(typeof o[key]!=='string'||o[key]!.length>PLAYER_PROMPT_LIMIT)return reject('Keep each creative prompt within 3,000 characters.');prompts[key]=cleanPrompt(o[key]);}}
  if(o.aiEnabled!==undefined){if(typeof o.aiEnabled!=='boolean')return reject('Choose whether to use AI.');prompts.aiEnabled=o.aiEnabled;}
  if(o.duration!==undefined){if(!['short','standard','long'].includes(o.duration))return reject('Choose a supported adventure length.');prompts.duration=o.duration;}
  if(o.difficulty!==undefined){if(!DIFFICULTIES.includes(o.difficulty))return reject('Choose a supported difficulty.');prompts.difficulty=o.difficulty;}
  if(o.creation!==undefined){const blueprint=parseBlueprint(o.creation);if(!blueprint)return reject('Review the narrator, story and character before starting.');if(lastPlannedChapter(blueprint.story)>ADVENTURE_CHAPTERS[o.duration??'standard'])return reject('Choose a length that includes every requested chapter.');prompts.creation=blueprint;}
  return {rules:o.rules, narrator:o.narrator, biome:o.biome, seed:o.seed.trim(), companions:o.companions,...prompts};
}
function validateAction(input: unknown): GameAction {
  if (!input || typeof input !== 'object') return reject('Choose a game action.');
  const a = input as Record<string, unknown>;
  if (a.type === 'move') {
    if (!Number.isInteger(a.x) || !Number.isInteger(a.y) || Number(a.x) < 0 || Number(a.x) > 100 || Number(a.y) < 0 || Number(a.y) > 100) return reject('Choose a tile on the board.');
    return {type:'move',x:Number(a.x),y:Number(a.y)};
  }
  if (a.type === 'attack' || a.type === 'ability') {
    if (typeof a.targetId !== 'string' || a.targetId.length > 100) return reject('Choose a valid target.');
    return {type:a.type,targetId:a.targetId};
  }
  if (a.type === 'break') return {type:'break'};
  if (a.type === 'trial') {
    if(!isSkill(a.skill)||typeof a.subjectId!=='string'||!a.subjectId||a.subjectId.length>100)return reject('Choose an available skill and target.');
    return {type:'trial',skill:a.skill,subjectId:a.subjectId};
  }
  if (a.type === 'decide') {
    if(!isDecision(a.choice))return reject('Choose one of the Game Master’s options.');
    return {type:'decide',choice:a.choice};
  }
  if (a.type === 'equip') {
    if (!isRelic(a.relic)) return reject('Choose an available relic.');
    return {type:'equip',relic:a.relic};
  }
  if (a.type === 'activate') {
    if (!isLandmark(a.site)) return reject('Choose a landmark.');
    return {type:'activate',site:a.site};
  }
  if (a.type === 'attune') {
    if (!isRune(a.rune)) return reject('Choose a rune at the waystone.');
    return {type:'attune',rune:a.rune};
  }
  if (a.type === 'boon') {
    if (typeof a.boon !== 'string' || !(BOON_IDS as readonly string[]).includes(a.boon)) return reject('Choose one of the gifts on offer.');
    return {type:'boon',boon:a.boon as BoonId};
  }
  if (a.type === 'technique') {
    if (a.targetId === undefined) return {type:'technique'};
    if (typeof a.targetId !== 'string' || a.targetId.length > 100) return reject('Choose a valid target.');
    return {type:'technique',targetId:a.targetId};
  }
  if (a.type === 'passage') {
    if (typeof a.passageId !== 'number' || !Number.isInteger(a.passageId) || a.passageId < PREVIOUS_CHAPTER || a.passageId >= MAX_STRUCTURE_ROOMS) return reject('Choose a valid passage.');
    return {type:'passage',passageId:a.passageId};
  }
  if (['guard','potion','end','interact','advance'].includes(String(a.type))) return {type:a.type} as GameAction;
  return reject('That action is not supported.');
}
/** An optional roster hero: it must exist, match the chosen class and not already be in the party. */
function heroOf(input: unknown, heroClass: HeroClass, players: RoomPlayer[] = []): string | undefined {
  if (input === undefined || input === null || input === '') return undefined;
  const hero = HEROES.find(h => h.id === input);
  if (!hero || hero.profile.heroClass !== heroClass) return reject('Choose a hero from the roster.');
  if (players.some(p => p.heroId === hero.id)) return reject(`${hero.name} is already in this party. Choose another hero.`, 409, 'HERO_TAKEN');
  return hero.id;
}

function addBot(room: RoomView, heroClass?: HeroClass) {
  if (room.players.length >= ROOM_CAPACITY) return reject('This party already has 10 adventurers.', 409, 'ROOM_FULL');
  const index = room.players.length;
  const cls = heroClass ?? CLASSES[index % 4];
  room.players.push({...companion(room.players,cls,crypto.randomUUID()),ready:true,lastSeen:0});
}

function setHero(room:RoomView,player:RoomPlayer,id:unknown,custom:unknown){
 const preset=HEROES.find(h=>h.id===id);
 const profile=preset?.profile??parseHero(custom);
 if(!profile||id&&!preset||preset&&custom)return reject('Choose one valid hero.');
 const heroId=heroOf(id,profile.heroClass,room.players.filter(p=>p.id!==player.id));
 delete player.heroId;delete player.customHero;
 if(heroId)player.heroId=heroId;
 else player.customHero=profile;
 Object.assign(player,{name:profile.name,heroClass:profile.heroClass,color:profile.color,ready:player.id===room.hostId});
 delete player.editing;
 if(player===room.players[0]&&room.options.creation)room.options.creation.hero=profile;
}

/** Let the bot defend once. These ordinary, replayable commands never change ownership,
 * spend charges, move a hero, or make story choices. Only an authenticated active poll or
 * a command settles a deadline, under the same compare-and-swap as a normal turn. */
function settleTimer(room:RoomView,now:number){
 const pace=room.pace,game=room.game;
 if(!pace?.deadline||now<pace.deadline||!game||game.status!=='playing')return false;
 const actor=game.actors.find(a=>a.id===game.activeActorId);
 if(!actor?.playerId||actor.bot||actor.enemy)return false;
 const playerId=actor.playerId;
 room.replay??=newReplay(game,false);
 const actions:GameAction[]=actor.actionUsed?[]:[{type:'guard'}];
 actions.push({type:'end'});
 for(const action of actions){
  room.game=runBots(applyAction(room.game!,playerId,action));
  room.replay=appendReplay(room.replay,{type:'action',playerId,action});
  if(room.game.status!=='playing'||room.game.activeActorId!==actor.id)break;
 }
 room.pace={seconds:pace.seconds,since:now,assisted:actor.name};
 room.version++;
 return true;
}

export class RoomService {
  store: RoomStore;
  now: () => number;
  ai?:GameAI;
  constructor(store: RoomStore, now: () => number = Date.now, ai?:GameAI) { this.store=store; this.now=now;this.ai=ai; }

  async create(input: {draft?:unknown;name:unknown;heroClass:unknown;heroId?:unknown;options?:unknown;requestId?:unknown}): Promise<{session:Session;room:RoomView}> {
    const name=nameOf(input.name), heroClass=classOf(input.heroClass), heroId=heroOf(input.heroId,heroClass);
    const options=validateOptions(input.options ?? DEFAULT_OPTIONS);
    const draft=input.draft===true;
    const receipt=await admission('create',input.requestId,{name,heroClass,...(heroId?{heroId}:{}),options,...(draft?{draft}:{} )});
    const {playerId,token}=receipt,tokenHash=await hash(token),now=this.now();
    for(let i=0;i<12;i++) {
      const code=makeCode(await hash(`${receipt.requestHash}:${i}`));
      const existing=await this.store.read(code);
      if(existing) {
        const previous=existing.admissions?.find(r=>r.kind==='create'&&r.requestHash===receipt.requestHash);
        if(previous) {
          this.replayAdmission(existing,previous,receipt.payloadHash,tokenHash);
          return {session:{code,playerId,token},room:publicView(existing)};
        }
        continue;
      }
      if(options.creation&&(options.creation.hero.name!==name||options.creation.hero.heroClass!==heroClass))return reject('The selected character must match your hero.');
      const room:RoomView={code,hostId:playerId,version:1,players:[{id:playerId,name,heroClass,color:options.creation?.hero.color??HERO_COLORS[0],bot:false,ready:true,lastSeen:now,...(heroId?{heroId}:{})}],options,game:null,createdAt:now};
      if(draft){room.preparing=true;room.players[0].ready=false;}
      for(let j=0;j<options.companions;j++) addBot(room);
      const record:StoredRoom={revision:1,room,tokenHashes:{[playerId]:tokenHash},requests:[],admissions:[{kind:'create',requestHash:receipt.requestHash,payloadHash:receipt.payloadHash,playerId}],expiresAt:now+ROOM_LIFETIME};
      if(await this.store.insert(record)) return {session:{code,playerId,token},room:publicView(record)};
      // Another worker may have handled this same request between read/insert.
      const won=await this.store.read(code);
      const previous=won?.admissions?.find(r=>r.kind==='create'&&r.requestHash===receipt.requestHash);
      if(won&&previous){this.replayAdmission(won,previous,receipt.payloadHash,tokenHash);return {session:{code,playerId,token},room:publicView(won)};}
    }
    return reject('Could not create a room. Please try again.',503,'BUSY');
  }

  async join(input: {code:unknown;customHero?:unknown;name:unknown;heroClass:unknown;heroId?:unknown;requestId?:unknown}): Promise<{session:Session;room:RoomView}> {
    const code=this.code(input.code), name=nameOf(input.name),heroClass=classOf(input.heroClass), wanted=heroOf(input.heroId,heroClass);
    const customHero=input.customHero===undefined?null:parseHero(input.customHero);
    if(input.customHero!==undefined&&(!customHero||typeof customHero.color!=='string'||wanted||customHero.name!==name||customHero.heroClass!==heroClass))
      return reject('Check your custom hero’s name, class and appearance.');
    const receipt=await admission('join',input.requestId,customHero?{name,heroClass,customHero}:wanted?{name,heroClass,heroId:wanted}:{name,heroClass},code);
    const {playerId,token}=receipt,tokenHash=await hash(token);
    for(let i=0;i<20;i++) {
      const record=await this.load(code), next=structuredClone(record), now=this.now();
      const previous=record.admissions?.find(r=>r.kind==='join'&&r.requestHash===receipt.requestHash);
      if(previous){this.replayAdmission(record,previous,receipt.payloadHash,tokenHash);return {session:{code,playerId,token},room:publicView(record)};}
      if(next.room.game) return reject('This adventure has started. Reconnect using the browser where you joined, or start a new room.',409,'ALREADY_STARTED');
      if(next.room.players.length>=ROOM_CAPACITY) return reject('This party is full. The host can remove a companion to make room.',409,'ROOM_FULL');
      const color=HERO_COLORS.find(c=>!next.room.players.some(p=>p.color===c)) ?? HERO_COLORS[next.room.players.length];
      const heroId=heroOf(wanted,heroClass,next.room.players);
      next.room.players.push({id:playerId,name,heroClass,color:customHero?.color??color,...(customHero?{customHero}:{}),bot:false,ready:false,lastSeen:now,...(heroId?{heroId}:{})});
      next.tokenHashes[playerId]=tokenHash;
      const admissions=next.admissions??[];
      next.admissions=[...admissions.filter(r=>r.kind==='create'),...admissions.filter(r=>r.kind==='join').slice(-126),{kind:'join',requestHash:receipt.requestHash,payloadHash:receipt.payloadHash,playerId}];
      this.transferHost(next,now);
      next.room.version++;
      this.bump(next,now);
      if(await this.store.compareAndSwap(code,record.revision,next)) return {session:{code,playerId,token},room:publicView(next)};
    }
    return reject('The room is busy. Try joining again.',503,'BUSY');
  }

  /** The invitation: tale, host and who is already at the fire. Needs only the party code, never a token. */
  async preview(codeInput: unknown): Promise<RoomPreview> {
    const code=this.code(codeInput), record=await this.load(code), room=record.room;
    const host=room.players.find(p=>p.id===room.hostId);
    return {code,title:room.preparing?'Planning the quest':room.options.creation?.story.title??'An adventure',world:room.options.creation?.story.world??'',biome:room.options.biome,host:host?.name??'',
      started:!!room.game,capacity:ROOM_CAPACITY,players:room.players.map(p=>({name:p.name,heroClass:p.heroClass,bot:p.bot,ready:p.ready,...(p.heroId?{heroId:p.heroId}:{})}))};
  }

  // The receiving device keeps its random request ID private. Only the display
  // code crosses devices. Approving it requires the current seat's bearer token.
  async transfer(codeInput:unknown, input:Record<string,unknown>, token?:string) {
    const code=this.code(codeInput);
    const {action,pairingCode}=input;
    if(action!=='begin'&&action!=='collect'&&action!=='approve'&&action!=='cancel')
      return reject('Choose a device action.');
    if(action!=='approve'&&!input.requestId)return reject('A new device request is required.');
    const fromHash=action==='approve'&&token?await hash(token):undefined;
    const recipientToken=action==='approve'?'':await hash(`seat-transfer:${code}:${requestIdOf(input.requestId)}`);
    const recipientHash=recipientToken&&await hash(recipientToken);
    for(let attempt=0;attempt<16;attempt++){
      const record=await this.load(code), now=this.now();
      // Waiting requests never clone the board or refresh the room's lifetime.
      const pending=(record.transfers??[]).filter(t=>t.expiresAt>now);
      const next={...record,transfers:pending,revision:record.revision+1};
      if(action==='approve'){
        if(!fromHash)return reject('Open this hero on the original device.',401,'UNAUTHORIZED');
        if(typeof pairingCode!=='string'||!/^\d{8}$/.test(pairingCode))return reject('Enter the eight digits on your other device.');
        this.authenticate(record,fromHash);
        const match=pending.find(t=>t.pairingCode===pairingCode);
        if(!match || (match.fromHash && match.fromHash!==fromHash))
          return reject('Check the code on the new device or request a fresh one.',409,'INVALID_PAIRING');
        if(match.fromHash===fromHash)return {approved:true};
        next.transfers=pending.filter(t=>t.fromHash!==fromHash).map(t=>t===match?{...t,fromHash}:t);
        if(await this.store.compareAndSwap(code,record.revision,next))return {approved:true};
        continue;
      }

      // A lost response after committing the move can be recovered by this
      // recipient alone, even after a restart or a later turn.
      const current=Object.keys(record.tokenHashes).find(id=>record.tokenHashes[id]===recipientHash);
      if(current)return {session:{code,playerId:current,token:recipientToken},room:publicView(record)};
      const request=pending.find(t=>t.recipientHash===recipientHash);
      if(action==='begin'){
        if(request)return {pairingCode:request.pairingCode,expiresAt:request.expiresAt};
        if(pending.length>=20)return reject('Too many devices are waiting. Try again in a few minutes.',429,'RATE_LIMITED');
        const digits=crypto.getRandomValues(new Uint32Array(1))[0];
        const pairingCode=String(digits%100_000_000).padStart(8,'0');
        if(pending.some(t=>t.pairingCode===pairingCode))continue;
        const expiresAt=now+TRANSFER_LIFETIME;
        pending.push({pairingCode,recipientHash,expiresAt});
        if(await this.store.compareAndSwap(code,record.revision,next))return {pairingCode,expiresAt};
        continue;
      }
      if(!request)return reject('This device code expired. Request a new one.',410,'TRANSFER_EXPIRED');
      if(action==='cancel'){
        next.transfers=pending.filter(t=>t!==request);
        if(await this.store.compareAndSwap(code,record.revision,next))return {cancelled:true};
        continue;
      }
      if(!request.fromHash)return {waiting:true,pairingCode:request.pairingCode,expiresAt:request.expiresAt};
      const playerId=this.authenticate(record,request.fromHash);
      next.transfers=pending.filter(t=>t!==request);
      next.movedFrom={...record.movedFrom,[playerId]:request.fromHash};
      next.tokenHashes={...record.tokenHashes,[playerId]:recipientHash};
      next.room={...record.room,players:record.room.players.map(p=>p.id===playerId?{...p,lastSeen:now}:p)};
      next.expiresAt=now+ROOM_LIFETIME;
      if(await this.store.compareAndSwap(code,record.revision,next))
        return {session:{code,playerId,token:recipientToken},room:publicView(next)};
    }
    return reject('The room is busy. Please try again.',503,'BUSY');
  }

  async get(codeInput: unknown, token: string, knownVersion?: number, passive=false): Promise<{room:RoomView}|{unchanged:true;version:number;players:RoomPlayer[];hostId:string}> {
    const code=this.code(codeInput), tokenHash=await hash(token);
    for(let i=0;i<16;i++) {
      const record=await this.load(code), playerId=this.authenticate(record,tokenHash), next=structuredClone(record),now=this.now();
      const player=next.room.players.find(p=>p.id===playerId)!;
      let touched=false;
      if(!passive&&now-player.lastSeen>=HEARTBEAT_MS) {player.lastSeen=now;touched=true;}
      if(!passive&&this.transferHost(next,now)) {next.room.version++;touched=true;}
      if(!passive&&settleTimer(next.room,now))touched=true;
      if(touched) {
        this.bump(next,now);
        if(!await this.store.compareAndSwap(code,record.revision,next)) continue;
      }
      if(knownVersion===next.room.version) return {unchanged:true,version:next.room.version,players:structuredClone(next.room.players),hostId:next.room.hostId};
      return {room:publicView(next)};
    }
    return reject('The room is busy. Reconnecting…',503,'BUSY');
  }

  /** Read-only audio preparation context: validates the seat without changing game state. */
  async soundContext(codeInput:unknown,token:string){
    const record=await this.load(this.code(codeInput));
    const playerId=this.authenticate(record,await hash(token));
    return {room:publicView(record),playerId};
  }

  async command(codeInput: unknown, token: string, input: {requestId:unknown;version:unknown;command:unknown}): Promise<{room:RoomView}|{left:true}> {
    const code=this.code(codeInput),tokenHash=await hash(token);
    if(typeof input.requestId!=='string' || input.requestId.length<8 || input.requestId.length>100) return reject('A unique request ID is required.');
    if(!Number.isInteger(input.version) || Number(input.version)<1) return reject('A valid room version is required.');
    if(!input.command || typeof input.command!=='object') return reject('Choose a room action.');
    const command=input.command as RoomCommand;
    // A heartbeat, another question or a move can race a slow reply. Commit the same
    // answer against the newer log with its original board position, without calling AI twice.
    let reply:Omit<TableMessage,'id'>|undefined;
    for(let i=0;i<16;i++) {
      const record=await this.load(code);
      // A repeated leave remains successful after its token has been removed.
      if(command.type==='leave' && record.requests.some(r=>r.id===input.requestId && r.playerId===`left:${tokenHash}`)) return {left:true};
      const playerId=this.authenticate(record,tokenHash);
      if(record.requests.some(r=>r.id===input.requestId && r.playerId===playerId)) return {room:publicView(record)};
      if(record.room.version!==input.version&&command.type!=='ask') throw new RoomError('The room changed. Your view has been refreshed; try your action again.',409,'STALE_VERSION',publicView(record));
      const next=structuredClone(record), room=next.room,now=this.now();
      if(settleTimer(room,now)){
        this.bump(next,now);
        if(!await this.store.compareAndSwap(code,record.revision,next))continue;
        throw new RoomError('The countdown ended. Your view has been refreshed.',409,'STALE_VERSION',publicView(next));
      }
      // Rooms created before replay support retain a truthful partial replay.
      if(room.game&&!room.replay)room.replay=newReplay(room.game,false);
      const player=room.players.find(p=>p.id===playerId)!;
      player.lastSeen=now;
      const requireHost=()=>{if(room.hostId!==playerId) reject('Only the host can do that.',403,'HOST_ONLY');};
      const requireLobby=()=>{if(room.game) reject('That setting is locked once the adventure starts.',409,'ALREADY_STARTED');};
      switch(command.type) {
        case 'configure': {
          requireHost();requireLobby();
          const options=validateOptions(command.options);
          if(!options.creation)return reject('Choose a Game Master, world and hero first.');
          const profile=options.creation.hero;
          // The creator is the first seat in campaign recipes, even after a lobby host transfer.
          room.players=[player,...room.players.filter(p=>p.id!==player.id)];
          room.options=options;
          setHero(room,player,command.heroId,command.heroId?undefined:profile);
          delete room.preparing;
          for(const other of room.players)if(!other.bot&&other!==player)other.ready=false;
          break;
        }
        case 'editing':
          requireLobby();
          if(typeof command.editing!=='boolean')return reject('Choose an editing state.');
          player.editing=command.editing;
          player.ready=!player.editing&&room.hostId===playerId&&!room.preparing;
          break;
        case 'hero':
          requireLobby();
          setHero(room,player,command.heroId,command.customHero);
          break;
        case 'ask': {
          if(!room.game||room.game.status!=='playing')return reject('Ask during the adventure.');
          const question=cleanPrompt(command.text);
          if(!question||command.text.length>PLAYER_PROMPT_LIMIT)return reject('Ask a question of up to 3,000 characters.');
          if(!reply){
            const view=playerBoard(room.game,playerId);
            const result=this.ai&&room.game.options.aiEnabled===true?await this.ai.guide(code,room.game,playerId,question):
              {reply:guidanceFixture(view,question,playerId),source:'fixture'};
            reply={playerId,name:player.name,question,answer:result.reply,local:result.source!=='openai',position:guidancePosition(view)};
          }
          const messages=room.dialogue??[];
          room.dialogue=[...messages,{id:(messages.at(-1)?.id??0)+1,...reply}].slice(-40);
          break;
        }
        case 'pace':
          requireHost();
          if(!TURN_TIMERS.includes(command.seconds))return reject('Choose a supported countdown length.');
          room.pace={seconds:command.seconds,since:now};
          break;
        case 'resumeTurn':
        case 'countdown': {
          const pace=room.pace,game=room.game;
          const actor=game?.actors.find(a=>a.id===game.activeActorId);
          if(!pace||!game||game.status!=='playing'||!actor?.playerId||actor.bot||actor.enemy)return reject('No player turn is waiting.');
          if(command.type==='resumeTurn'){
            if(actor.playerId!==playerId)return reject('Only the current player can resume.',403);
            room.pace={seconds:pace.seconds,since:now};
          }else{
            if(!pace.seconds||pace.deadline||room.players.filter(p=>!p.bot).length<2||now-pace.since<REMINDER_MS||actor.playerId===playerId)
              return reject('Only a waiting player can start a countdown after the reminder.');
            pace.deadline=now+pace.seconds*1000;
          }
          break;
        }
        case 'steer': {
          requireHost();
          if(!room.game?.story||room.game.status!=='playing')return reject('Start an active adventure to steer the story.');
          if(typeof command.text!=='string'||!command.text.trim()||command.text.length>PLAYER_PROMPT_LIMIT)return reject('Keep story direction within 3,000 characters.');
          room.game=applyStoryDirection(room.game,command.text);room.replay=appendReplay(room.replay!,{type:'steer',text:cleanPrompt(command.text)});break;
        }
        case 'narrate': {
          requireHost();
          if(!room.game?.story)return reject('Start a new adventure to use the storyteller.');
          if(room.game.story.narrations.length>=NARRATION_LIMIT)return reject('This adventure has reached its narration limit.');
          const narration=this.ai?await this.ai.narrate(code,room.game):narrationFixture(room.game);
          if(!room.game.story.narrations.some(n=>n.eventId===narration.eventId)){
            room.game=acceptNarration(room.game,narration);room.replay=appendReplay(room.replay!,{type:'narration',record:narration});
          }break;
        }
        case 'ready':
          requireLobby();
          if(typeof command.ready!=='boolean') return reject('Choose ready or not ready.');
          if(command.ready&&(player.editing||room.preparing))return reject('Finish setup before marking ready.');
          player.ready=command.ready; break;
        case 'options':
          requireHost();requireLobby();room.options=validateOptions(command.options); break;
        case 'addBot':
          requireHost();requireLobby();addBot(room,command.heroClass===undefined?undefined:classOf(command.heroClass));break;
        case 'remove': {
          requireHost();requireLobby();
          if(command.playerId===playerId) return reject('Use Leave to leave your room.');
          const target=room.players.find(p=>p.id===command.playerId);
          if(!target) return reject('That player is no longer in the room.');
          room.players=room.players.filter(p=>p.id!==command.playerId);
          this.revokeSeat(next,command.playerId); break;
        }
        case 'start':
          requireHost();requireLobby();
          if(room.preparing)return reject('Finish creating the quest first.',409,'NOT_READY');
          if(room.players.some(p=>(!p.ready||p.editing)&&!p.bot)) return reject('Wait for everyone to be ready.',409,'NOT_READY');
          room.game=createGame(room.players,room.options);
          if(this.ai)room.game=installCampaign(room.game,await this.ai.plan(code,room.options,room.players));
          if(this.ai&&room.game.structure&&room.options.aiEnabled===true){
            const plan=await this.ai.planStructures(code,room.game);
            room.game.structure.plan=plan;
            installChapterStructure(room.game,chapterStructureRecipe(room.game));
          }
          room.replay=newReplay(room.game);room.game=runBots(room.game);break;
        case 'action':
          if(!room.game) return reject('Start the adventure first.',409,'NOT_STARTED');
          try {const action=validateAction(command.action);room.game=runBots(applyAction(room.game,playerId,action));room.replay=appendReplay(room.replay!,{type:'action',playerId,action});}
          catch(error) {if(error instanceof RoomError)throw error;return reject(error instanceof Error?error.message:'That move is not available.');}
          break;
        case 'skip': {
          requireHost();
          if(!room.game || room.game.status!=='playing') return reject('There is no active turn to skip.');
          const actor=room.game.actors.find(a=>a.id===room.game!.activeActorId);
          const owner=room.players.find(p=>p.id===actor?.playerId);
          if(!actor || !owner || owner.bot || now-owner.lastSeen<OFFLINE_AFTER) return reject('A turn can be skipped only after its player has been offline for 45 seconds.',409,'PLAYER_ONLINE');
          room.game=runBots(applyAction(room.game,owner.id,{type:'end'}));room.replay=appendReplay(room.replay!,{type:'action',playerId:owner.id,action:{type:'end'}});break;
        }
        case 'leave': {
          room.players=room.players.filter(p=>p.id!==playerId);this.revokeSeat(next,playerId);
          if(room.game) {
            const actor=room.game.actors.find(a=>a.playerId===playerId);
            if(actor)actor.bot=true;
            const run=room.players.some(p=>!p.bot);
            if(run)room.game=runBots(room.game);
            room.replay=appendReplay(room.replay!,{type:'depart',playerId,run});
          }
          if(room.hostId===playerId)room.hostId=room.players.find(p=>!p.bot)?.id ?? '';
          break;
        }
        default:return reject('That room command is not supported.');
      }
      if(room.game&&command.type==='leave'&&room.players.filter(p=>!p.bot).length<2&&room.pace){
        delete room.pace.deadline;
      }
      if(room.game&&(command.type==='start'||command.type==='action'||command.type==='skip'||command.type==='leave'&&
        record.room.game?.activeActorId!==room.game.activeActorId)){
        room.pace={since:now,seconds:room.pace?.seconds??DEFAULT_TIMER};
      }
      // One saved telling at chapter boundaries, never on polling or rendering.
      if(room.game?.options.aiEnabled===true&&room.game.story&&room.game.story.narrations.length<NARRATION_LIMIT&&
        (command.type==='start'||command.type==='action'&&((room.game.travel?.furthestScene??room.game.scene)>(record.room.game?.travel?.furthestScene??record.room.game?.scene??0)||room.game.status!==record.room.game?.status))){
        const narration=this.ai?await this.ai.narrate(code,room.game):narrationFixture(room.game);
        if(!room.game.story.narrations.some(n=>n.eventId===narration.eventId)){
          room.game=acceptNarration(room.game,narration);room.replay=appendReplay(room.replay!,{type:'narration',record:narration});
        }
      }
      next.requests.push({id:input.requestId,playerId:command.type==='leave'?`left:${tokenHash}`:playerId});
      next.requests=next.requests.slice(-128);
      room.version++;
      this.bump(next,now);
      if(!room.players.some(p=>!p.bot))next.expiresAt=now+60_000;
      if(await this.store.compareAndSwap(code,record.revision,next)) return command.type==='leave'?{left:true}:{room:publicView(next)};
    }
    return reject('The room is busy. Please try again.',503,'BUSY');
  }

  async assist(codeInput:unknown,token:string,input:{version:unknown;text?:unknown;audio?:unknown;guidance?:unknown;idea?:unknown},signal?:AbortSignal){
    const code=this.code(codeInput),record=await this.load(code),playerId=this.authenticate(record,await hash(token)),room=record.room;
    if(input.version!==room.version)throw new RoomError('The room changed. Try again.',409,'STALE_VERSION',publicView(record));
    if(!room.game)return reject('Start the adventure first.');
    if(input.audio===true){
      const narration=savedReading(room.game);
      const delivery=chapterDelivery(room.options);
      const audio=narration&&this.ai?await this.ai.speak(code,narration,playerId===room.hostId&&room.game.options.aiEnabled!==false,signal,delivery.style,'',false,delivery.key):null;
      const latest=await this.load(code);
      this.authenticate(latest,await hash(token));
      if(latest.room.version!==room.version)throw new RoomError('The room changed. Request the current caption.',409,'STALE_VERSION',publicView(latest));
      return {audio,version:room.version};
    }
    if(typeof input.text!=='string'||!input.text.trim()||input.text.length>PLAYER_PROMPT_LIMIT)return reject('Enter an intention of up to 3,000 characters.');
    if(input.guidance===true){
      const reply=this.ai?await this.ai.guide(code,room.game,playerId,input.text):{reply:guidanceFixture(room.game,input.text,playerId),source:'fixture' as const};
      const latest=await this.load(code);this.authenticate(latest,await hash(token));
      if(latest.room.version!==room.version)throw new RoomError('The room changed. Ask about the current moment.',409,'STALE_VERSION',publicView(latest));
      return {...reply,version:room.version};
    }
    const choices=input.idea===true?trialChoices(room.game,playerId):legalChoices(room.game,playerId);
    if(!choices.length)return reject('Wait for your turn.');
    const choiceId=this.ai?await this.ai.choose(code,room.game,playerId,input.text,input.idea===true):fixtureChoice(input.text,choices);
    const latest=await this.load(code);
    this.authenticate(latest,await hash(token));
    if(latest.room.version!==room.version)throw new RoomError('The room changed. Request a new suggestion.',409,'STALE_VERSION',publicView(latest));
    return {choice:choices.find(c=>c.id===choiceId)??null,version:room.version};
  }

  private code(input:unknown) {
    if(typeof input!=='string')return reject('Enter a six-letter room code.');
    const code=input.trim().toUpperCase();
    if(!/^[A-Z]{6}$/.test(code))return reject('Enter a six-letter room code.');
    return code;
  }
  private async load(code:string) {
    const room=await this.store.read(code);
    if(!room || room.expiresAt<=this.now())return reject('This room could not be found or has expired.',404,'ROOM_NOT_FOUND');
    return room;
  }
  private revokeSeat(record:StoredRoom,playerId:string) {
    const tokenHash=record.tokenHashes[playerId];
    if(!tokenHash)return;
    if(record.transfers)record.transfers=record.transfers.filter(t=>t.fromHash!==tokenHash);
    delete record.movedFrom?.[playerId];
    delete record.tokenHashes[playerId];
  }
  private authenticate(record:StoredRoom,tokenHash:string) {
    const playerId=Object.keys(record.tokenHashes).find(id=>record.tokenHashes[id]===tokenHash);
    if(!playerId&&Object.values(record.movedFrom??{}).includes(tokenHash))
      return reject('Your hero moved to another device. Continue playing there.',401,'SEAT_MOVED');
    if(!playerId || !record.room.players.some(p=>p.id===playerId&&!p.bot))return reject('Your seat is no longer available. Rejoin the lobby with its room code.',401,'UNAUTHORIZED');
    return playerId;
  }
  private replayAdmission(record:StoredRoom,receipt:{playerId:string;payloadHash:string},payloadHash:string,tokenHash:string) {
    if(record.expiresAt<=this.now())return reject('That room has expired. Start a new adventure.',404,'ROOM_NOT_FOUND');
    if(receipt.payloadHash!==payloadHash)return reject('That request ID was already used with different options. Start a new request.',409,'IDEMPOTENCY_CONFLICT');
    if(record.tokenHashes[receipt.playerId]!==tokenHash)return reject('That seat was left or removed. Join again with a new request.',409,'SEAT_LEFT');
  }
  private bump(record:StoredRoom,now:number) {record.revision++;record.expiresAt=now+ROOM_LIFETIME;}
  private transferHost(record:StoredRoom,now:number) {
    const host=record.room.players.find(p=>p.id===record.room.hostId);
    if(host && now-host.lastSeen<HOST_TRANSFER_AFTER)return false;
    const next=record.room.players.find(p=>!p.bot&&now-p.lastSeen<OFFLINE_AFTER);
    if(!next || next.id===record.room.hostId)return false;
    record.room.hostId=next.id;return true;
  }
}
