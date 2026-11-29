import type {ChapterStructure,PassageKind} from '../../game/structure-recipe';

const ENTRANCE:Record<PassageKind,string>={door:'Door',trapdoor:'Trapdoor',cave:'Cave entrance',secret:'Secret passage'};

export default function RequestedStructures({structures}:{structures?:ChapterStructure[]}){
 if(!structures?.length)return null;
 return <div className="qs-structures">
  {structures.map(({chapter,recipe})=><details key={chapter}>
   <summary>Chapter {chapter} · {recipe.name}</summary>
   <ul>{recipe.rooms.map(room=><li key={room.name}>
    <strong>{room.name}</strong>
    <span>{ENTRANCE[room.entrance]} from {room.parent===-1?'the chapter board':recipe.rooms[room.parent].name} · {room.terrain}{room.guarded?' · guarded':''}</span>
    <span>{room.description}</span>
   </li>)}</ul>
  </details>)}
 </div>;
}
