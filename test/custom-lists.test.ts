import {expect, test} from "vitest";
import {make} from "../core/lists.ts";

test("a list keeps the first position of a repeated game and begins with independent tiers", () => {
 const ids=Array.from({length:1000},(_,i)=>1000-i);
 const a=make("One", [...ids,3,200]);
 const b=make("One", ids);
 expect(a.key).not.toBe(b.key);
 expect(a.items.map(g=>g.id)).toEqual(ids);
 a.groups[0]!.name="Best";
 expect(b.groups[0]!.name).toBe("S");
});
