import { importList } from "./lab-lists";
import type { Deck } from "./workshop";
import keter from "../plans/combo-decks/Keter Sanctuary.json?raw";
import dragon from "../plans/combo-decks/Dragon Empire.json?raw";
import brandt from "../plans/combo-decks/Brandt Gate.json?raw";
import dark from "../plans/combo-decks/Dark States.json?raw";
import stoicheia from "../plans/combo-decks/Stoicheia.json?raw";
import lyrical from "../plans/combo-decks/Lyrical Monasterio.json?raw";

// Indices also identify the corresponding practice scenarios.
export const recommendations: Deck[] = [
  keter,
  dragon,
  brandt,
  dark,
  stoicheia,
  lyrical,
].map((source, i) => {
  const deck = importList(source, "recommendation-" + i);
  deck.units.forEach((row) => Object.freeze(row));
  Object.freeze(deck.units);
  Object.freeze(deck.ride);
  Object.freeze(deck.g);
  return Object.freeze(deck);
});
Object.freeze(recommendations);
