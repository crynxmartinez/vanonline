// Mutable battlefield UI state shared by the battle modules.
// Everything here used to be a top-level `let` in main.ts.
import type { PhantomDraft } from "../payment";
import type { CardPicker } from "../picker";
import type { Row } from "../events";
import type { Combat } from "../battle-scene";
import type { matchmaking } from "../online";
import type { Card } from "../cards";
import type { State, SkillMove, Move, Seat } from "../game";
import type { Run } from "../records";
import type { Training } from "../lessons";
import type { GuardDraft, StrideDraft, DiscardDraft, SkillDraft } from "../match";

export interface UiState {
  strideDraft: StrideDraft | undefined;
  guardDraft: GuardDraft | undefined;
  discard: { draft: DiscardDraft; title: string; cost: Move } | undefined;
  phantom: PhantomDraft | undefined;
  skillDraft: SkillDraft | undefined;
  skillMenu: SkillMove[];
  game: State | undefined;
  timer: number;
  zoneOwner: Seat;
  previewScroll: number;
  inspectMode: boolean;
  inspectReturn: string;
  zone: string;
  selected: string;
  preview: Card | undefined;
  choices: Move[];
  triggerMode: Move["kind"] | undefined;
  picker: CardPicker | undefined;
  inspectingPower: "attack" | "defense" | undefined;
  folded: boolean;
  lessonMoves: Move[];
  run: Run | undefined;
  online: ReturnType<typeof matchmaking> | undefined;
  rivalArt: number;
  burst: Row[];
  turnOnly: boolean;
  lastSequence: number;
  matchKey: string;
  cancelScene: ((draw?:boolean)=>void)|undefined;
  sceneFrame: Combat|undefined;
  liveLayer: boolean;
  waitingCheck: (()=>void)|undefined;
  waitingResult: { check: State; show: () => void } | undefined;
  drawVersion: number;
  staleDraft: boolean;
  inSettings: boolean;
  train: Training | undefined;
  playback: Run | undefined;
  frame: number;
  rate: number;
  playing: boolean;
  tick: number;
  options: boolean;
  confirmLeave: boolean;
  pendingAttack: Extract<Move, { kind: "strike" }> | undefined;
  resumeZone: string;
  replayPoints: Map<number, State>;
  recordingFinished: (() => void) | undefined;
  challenge: number | undefined;
  showHint: boolean;
  branch: { source: Run; frame: number } | undefined;
  paymentIds: string[];
  pendingMove: Move | undefined;
  assisting: boolean;
  reviewOpen: boolean;
  momentType: string;
  committedBoard: State | undefined;
  commitUntil: number;
  hold: number;
  ignoreClick: number;
}

export const ui: UiState = {
  strideDraft: undefined,
  guardDraft: undefined,
  discard: undefined,
  phantom: undefined,
  skillDraft: undefined,
  skillMenu: [],
  game: undefined,
  timer: 0,
  zoneOwner: 0,
  previewScroll: 0,
  inspectMode: false,
  inspectReturn: "",
  zone: "",
  selected: "",
  preview: undefined,
  choices: [],
  triggerMode: undefined,
  picker: undefined,
  inspectingPower: undefined,
  folded: false,
  lessonMoves: [],
  run: undefined,
  online: undefined,
  rivalArt: 1,
  burst: [],
  turnOnly: false,
  lastSequence: 0,
  matchKey: "",
  cancelScene: undefined,
  sceneFrame: undefined,
  liveLayer: false,
  waitingCheck: undefined,
  waitingResult: undefined,
  drawVersion: 0,
  staleDraft: false,
  inSettings: false,
  train: undefined,
  playback: undefined,
  frame: 0,
  rate: 1,
  playing: false,
  tick: 0,
  options: false,
  confirmLeave: false,
  pendingAttack: undefined,
  resumeZone: "",
  replayPoints: new Map<number, State>(),
  recordingFinished: undefined,
  challenge: undefined,
  showHint: false,
  branch: undefined,
  paymentIds: [],
  pendingMove: undefined,
  assisting: false,
  reviewOpen: false,
  momentType: "Key",
  committedBoard: undefined,
  commitUntil: 0,
  hold: 0,
  ignoreClick: 0,
};
