import { cards, packs, rules, serial, teams } from "./cards";
import { keys, quantity, totals, eligible } from "./deck-tools";
import { escapeText as esc } from "./visuals";
import { checkDeck, deckNations, type Deck } from "./workshop";

const prefix = "VO1.";
const format = "vanonline.deck.1";
const maxLength = 16384;
export function exportList(d: Deck) {
  checkDeck(d);
  const { name, nation, units, ride, g } = d;
  const cover = d.cover && keys(d).includes(d.cover) ? d.cover : undefined;
  return JSON.stringify({ format, name, nation, units, ride, g, cover });
}
export function listCode(d: Deck) {
  const bytes = new TextEncoder().encode(exportList(d));
  return (
    prefix +
    btoa(String.fromCharCode(...bytes))
      .replaceAll("+", "-")
      .replaceAll("/", "_")
      .replace(/=+$/, "")
  );
}
// VO2 uses a compact tuple and a fixed field allowlist. VO1 and JSON stay readable.
export function shareCode(d: Deck) {
  checkDeck(d);
  const bytes = new TextEncoder().encode(
    JSON.stringify([d.name, d.nation, d.ride, d.units, d.g]),
  );
  return (
    "VO2." +
    btoa(String.fromCharCode(...bytes))
      .replaceAll("+", "-")
      .replaceAll("/", "_")
      .replace(/=+$/, "")
  );
}
function decode(input: string): unknown {
  if (!input || input.length > maxLength)
    throw Error("Paste a list code or JSON file up to 16 KB.");
  const compact = input.startsWith("VO2.");
  if (/^VO\d+\./.test(input) && !input.startsWith(prefix) && !compact)
    throw Error("Incompatible list code version.");
  try {
    if (!compact && !input.startsWith(prefix)) return JSON.parse(input);
    if (compact && !/^VO2\.[A-Za-z0-9_-]+$/.test(input)) throw Error();
    const bytes = atob(
      input.slice(prefix.length).replaceAll("-", "+").replaceAll("_", "/"),
    );
    const decoded = JSON.parse(
      new TextDecoder("utf-8", { fatal: true }).decode(
        Uint8Array.from(bytes, (c) => c.charCodeAt(0)),
      ),
    );
    if (!compact) return decoded;
    if (!Array.isArray(decoded) || decoded.length !== 5) throw Error();
    const [name, nation, ride, units, g] = decoded;
    return { format, name, nation, ride, units, g };
  } catch {
    throw Error("Unreadable deck. Check the complete VO2 or VO1 code or JSON.");
  }
}
function validKey(k: unknown): k is number {
  return typeof k === "number" && Number.isSafeInteger(k) && !!cards[k];
}
function restoreDeck(value: unknown, id: string, draft: boolean): Deck {
  if (!value || typeof value !== "object") throw Error("Invalid deck.");
  const d = value as Partial<Deck>;
  if (
    typeof d.name !== "string" ||
    !d.name.trim() ||
    d.name.length > 64 ||
    typeof d.nation !== "string" ||
    !deckNations.includes(d.nation)
  )
    throw Error("Invalid deck name or nation.");
  if (
    !Array.isArray(d.units) ||
    d.units.length > rules.main ||
    !d.units.every(
      (row) =>
        Array.isArray(row) &&
        row.length === 2 &&
        validKey(row[0]) &&
        Number.isSafeInteger(row[1]) &&
        row[1] >= 1 &&
        row[1] <= rules.limit,
    )
  )
    throw Error("Invalid Main card or quantity.");
  if (
    !Array.isArray(d.ride) ||
    d.ride.length !== rules.rides ||
    !d.ride.every((k) => validKey(k) || (draft && k === 0))
  )
    throw Error("Expected four Ride cards.");
  if (!Array.isArray(d.g) || d.g.length > rules.gMax || !d.g.every(validKey))
    throw Error("Invalid G deck.");
  const result: Deck = {
    id,
    name: d.name.trim(),
    nation: d.nation,
    team: teams.find((t) => packs[t].nation === d.nation) ?? teams[0],
    units: d.units,
    ride: d.ride,
    g: d.g,
  };
  if (d.cover !== undefined) {
    if (!validKey(d.cover) || !keys(result).includes(d.cover))
      throw Error("Cover must belong to the list.");
    result.cover = d.cover;
  }
  if (!draft) checkDeck(result);
  else {
    if (typeof d.folder === "string") result.folder = d.folder.slice(0, 32);
    if (typeof d.notes === "string") result.notes = d.notes.slice(0, 1500);
    if (d.favorite === true) result.favorite = true;
  }
  return result;
}
export function importList(input: string, id: string) {
  if (input.length > maxLength) throw Error("Deck exceeds 16 KB.");
  const value = decode(input.trim());
  if ((value as { format?: unknown })?.format !== format)
    throw Error("Expected VanOnline deck version 1.");
  const d = restoreDeck(value, id, false);
  if (!d.units.every(([k]) => eligible(d, "Main", k)))
    throw Error("Unsupported Main card.");
  return d;
}
export function compareDecks(old: Deck | undefined, next: Deck) {
  const lines: string[] = [];
  if (old)
    lines.push(
      "<li>Shield · " +
        totals(old).shield +
        "K → " +
        totals(next).shield +
        "K</li>",
    );
  const change = (zone: string, key: number, before: number, after: number) => {
    if (before === after) return;
    lines.push(
      `<li>${zone} · ${esc(cards[key]?.name ?? "Unknown")} (${serial(key)}) · ${before} → ${after}</li>`,
    );
  };
  const set = new Set([...(old ? keys(old) : []), ...keys(next)]);
  for (const zone of ["Ride0", "Ride1", "Ride2", "Ride3", "Main", "G"])
    for (const k of set)
      change(
        zone,
        k,
        old ? quantity(old, zone, k) : 0,
        quantity(next, zone, k),
      );
  return `<div class="labCompare"><b>${old ? esc(old.name) + " → " : ""}${esc(next.name)}</b>
    <p>${esc(next.nation)} · ${totals(next).main} Main · ${next.ride.filter(Boolean).length} Ride · ${next.g.length} G</p>
    <ul>${lines.join("") || "<li>Same card counts in each zone</li>"}</ul></div>`;
}

type Snapshot = { stamp: number; deck: Deck; label?: string };
const revisionKey = (id: string) => "vanonline.revisions.1." + id;
export function revisions(id: string): Snapshot[] {
  try {
    const source: unknown = JSON.parse(
      localStorage.getItem(revisionKey(id)) ?? "[]",
    );
    if (!Array.isArray(source)) throw Error();
    return source.map((row) => {
      if (!Number.isSafeInteger(row?.stamp)) throw Error();
      return {
        stamp: row.stamp,
        label:
          typeof row.label === "string" ? row.label.slice(0, 48) : undefined,
        deck: restoreDeck(row.deck, id, true),
      };
    });
  } catch {
    throw Error("Unable to read this deck’s revisions. Check local storage.");
  }
}
export function snapshot(d: Deck, label?: string) {
  label = label?.trim().slice(0, 48) || undefined;
  const deck = restoreDeck(d, d.id, true);
  const list = revisions(d.id);
  if (!label && JSON.stringify(list[0]?.deck) === JSON.stringify(deck)) return;
  const next = [{ stamp: Date.now(), deck, label }, ...list].slice(0, 20);
  try {
    localStorage.setItem(revisionKey(d.id), JSON.stringify(next));
  } catch {
    throw Error("Revision unavailable. Check local storage.");
  }
}
export function downloadList(d: Deck) {
  const url = URL.createObjectURL(
    new Blob([exportList(d)], { type: "application/json" }),
  );
  const link = document.createElement("a");
  link.download = "vanonline-deck.json";
  link.href = url;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
