import {it,expect} from "vitest";
import {cards,matchesCard} from "./cards";
import {parseQuery,withoutClause} from "./card-query";
const find=(s:string)=>Object.values(cards).filter(c=>matchesCard(c,s)).map(c=>c.key);
it("searches the catalog by field without treating words in titles as races",()=>{
 const human=Object.values(cards).find(c=>c.name.includes("Lohengrin"))!;
 expect(find("Demon")).toContain(human.key);expect(find("race:Demon")).not.toContain(human.key);
 expect(find("Dinosaur")).toContain(3017);
 expect(find("grade:2 race:Chimera")).toEqual([3028]);
 expect(find('name:"Amber Dragon"')).toEqual(find("name:Amber Dragon"));
 expect(find('clan:"Royal Paladin" nation:"Keter Sanctuary"')).toContain(1);
 expect(find("cost:Flip")).toContain(1);
 expect(find("skill:retire")).toContain(4001);
 expect(find("support:Alfred")).toContain(2);
 expect(find("BT04/006")).toEqual([4006]);
 expect(parseQuery('name:"dragon').error).toBeTruthy();
 expect(withoutClause('grade:2 race:Chimera',1)).toBe("grade:2");
});
