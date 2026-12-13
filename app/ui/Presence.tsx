import type {Presence} from '../../game/party';
import './presence.css';

/** The adjacent text or parent button names the status. Bots have a diamond instead of a connection light. */
export function PresenceMark({status}:{status?:Presence}){
 return status?<span className="presence-mark" data-state={status} aria-hidden="true"/>:null;
}
