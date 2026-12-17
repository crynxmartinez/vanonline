// Match printed identity independently of words in the title or rules.
type Classification = {
  name: string;
  race: string;
  clan: string;
  nation: string;
  dinosaur?: boolean;
};
export type IdentityField = "race" | "clan" | "nation" | "name";
export function exactly(
  c: Classification,
  field: IdentityField,
  value: string,
) {
  return c[field].toLowerCase() === value.trim().toLowerCase();
}
export function hasTag(c: Classification, tag: string) {
  return exactly(c, "race", tag) || (tag === "Dinosaur" && c.dinosaur === true);
}
export function akaneTarget(
  c: Classification,
  discount: boolean,
  garmore = false,
) {
  if (c.nation !== "Keter Sanctuary") return false;
  return discount
    ? c.name === "Pongal" || (garmore && ["Snogal", "Brugal"].includes(c.name))
    : hasTag(c, "High Beast");
}
// Owner's Grade 3 Bosses sheet, keyed by printing. A P-only support is not automatically a boss.
export const bossKeys = new Set([
  1, 4, 5, 6, 8, 9, 10, 13, 28, 33, 35, 36, 2002, 2004, 2005, 2006, 2007, 2009,
  2011, 2021, 3001, 3002, 3004, 3006, 3008, 3009, 3013, 3018, 3020, 4001, 4004,
  4005, 4006, 4008, 4020, 4027, 4032, 5001, 5002, 5004, 5005, 5006, 5007, 5009,
  5027, 5036, 6001, 6002, 6004, 6005, 6006, 7001, 7002, 7003, 7016,
]);
