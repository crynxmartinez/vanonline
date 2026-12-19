// One attack signature per nation.
import type { Nation } from "../palettes";
import type { Signature } from "../signature";
import { keter } from "./keter";
import { dragon } from "./dragon";
import { dark } from "./dark";
import { brandt } from "./brandt";
import { stoicheia } from "./stoicheia";
import { lyrical } from "./lyrical";

export const SIGNATURES: Readonly<Record<Nation, Signature>> = Object.freeze({
  "Keter Sanctuary": keter,
  "Dragon Empire": dragon,
  "Dark States": dark,
  "Brandt Gate": brandt,
  Stoicheia: stoicheia,
  "Lyrical Monasterio": lyrical,
});

export const signatureFor = (nation: Nation) => SIGNATURES[nation];
