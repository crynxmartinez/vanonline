import {parseQuery} from "./card-query";
import {escapeText as esc} from "./visuals";
export function chips(value:string){
 const q=parseQuery(value);
 return '<div class="queryChips">'+(q.error?'<span role="status">'+esc(q.error)+'</span>':q.parts.map((p,i)=>`<button type="button" data-ui="unfilter:${i}" aria-label="Remove ${esc(p.raw)}">${esc(p.raw)} ×</button>`).join(""))+'</div>';
}
