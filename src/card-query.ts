import {exactly} from "./eligibility";
import {supports} from "./relationships";
import {cards,serial} from "./cards";
const fields=["name","grade","race","nation","clan","skill","cost","support"];
type Clause={key:string;value:string;raw:string};
let recent:{source:string;parts:Clause[];error:string;targets:Map<string,number[]>}|undefined;
export function parseQuery(source:string){
 if(recent?.source===source)return recent;
 const parts:Clause[]=[],targets=new Map<string,number[]>();
 let error="";
 const add=(raw:string,key="")=>{
 const text=raw.trim();if(!text)return;
 let value=text.slice(key?key.length+1:0).trim();
 if(key&&!fields.includes(key))error="Unknown field. Use "+fields.join(", ")+".";
 if(value.startsWith('"')&&value.endsWith('"')&&value.length>1)value=value.slice(1,-1);
 if(value.includes('"'))error="Check quotes around the search value.";
 if(!value||key==="grade"&&!/^[0-4]$/.test(value))error=key==="grade"?"Enter grade 0 to 4.":"Enter a value for "+key+".";
 if(key==="support")targets.set(value,Object.values(cards).filter(c=>c.name.toLowerCase().includes(value.toLowerCase())).map(c=>c.key));
 parts.push({raw:text,key,value});
 };
 let start=0,key="";
 for(const m of source.matchAll(/(?:^|\s+)([a-z]+):/gi)){
 add(source.slice(start,m.index),key);start=m.index!;key=m[1].toLowerCase();
 }
 add(source.slice(start),key);
 return recent={source,parts,error,targets};
}
export function withoutClause(source:string,i:number){return parseQuery(source).parts.filter((_,index)=>index!==i).map(c=>c.raw).join(" ")}
const normalize=(s:string)=>s.toLowerCase().replace(/[’']/g,"").replace(/\s*\/\s*/g,"/").replace(/[,\s“”"\[\]]+/g," ").trim();
const cache=new Map<number,string[]>();
export function queryMatches(key:number,source:string){
 if(!source.trim())return true;
 const q=parseQuery(source),c=cards[key];if(q.error||!c)return false;
 const includes=(s:string,v:string)=>normalize(s).includes(normalize(v));
 return q.parts.every(({key:field,value})=>{
 switch(field){
 case "grade":return String(c.grade)===value;
 case "race":case "clan":case "nation":return exactly(c,field,value);
 case "name":return includes(c.name,value);
 case "skill":return c.skills.some(a=>includes(a.text,value));
 case "cost":return c.skills.some(a=>a.cost!=="none"&&includes(a.cost.replace(/counter flip/gi,"counterflipgain"),value)&&(!/^flip\b/i.test(value)||/\bflip\b/i.test(a.cost.replace(/counter flip/gi,""))));
 case "support":return q.targets.get(value)?.some(k=>supports(key,k));
 default:{
 let values=cache.get(key);
 if(!values){values=[c.name+" "+serial(key),[c.race,c.clan,c.nation].join("/"),...(c.dinosaur?["Dinosaur"]:[]),...c.skills.map(a=>a.text)].map(normalize);cache.set(key,values)}
 return values.some(v=>v.includes(normalize(value)));
 }
 }
 });
}
