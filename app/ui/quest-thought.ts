import {encounterCleared,getQuestAction} from '../../game/engine.ts';
import {currentRoom} from '../../game/structure-board.ts';
import type {Actor,GameState} from '../../game/types';

export function questThought(game:GameState,hero:Actor,object:'Chest'|'Gateway'){
 if(game.status!=='playing'||currentRoom(game)||hero.enemy||hero.defeated)return;
 const personality=hero.customHero?.personality??(hero.name===game.options.creation?.hero?.name?game.options.creation.hero.personality:[]);
 const traits=personality.join(' ');
 const curious=/curious|clever|inquisitive/i.test(traits)||hero.heroClass==='mage';
 const bold=/brave|bold|daring/i.test(traits)||hero.heroClass==='knight';
 if(object==='Chest'&&game.chest.opened)return 'We have the shard. On to the gateway!';
 if(object==='Gateway'&&!game.chest.opened)return curious?'I see a socket for a lantern shard. What’s in that chest?':'We need the lantern shard from the chest first.';
 if(!encounterCleared(game))return bold?'Guardians first. Then the treasure is ours!':curious?'A ward on the chest… We need to defeat the guardians.':'The guardians are keeping that chest sealed.';
 const action=getQuestAction(game,hero);
 if(!action)return;
 return action.available?`I’m close enough. Choose “${action.label}”.`:action.hint;
}
