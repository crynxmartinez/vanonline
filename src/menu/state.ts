// Mutable state shared by the modules split out of src/hub.ts.
// Everything here used to be a top-level `let` there.
import { libraryFilters } from "../workshop";
import type { Run } from "../records";
import type { Hooks } from "../hub";
import type { RecordMode } from "../player";
import type { AIProfile } from "../ai-plans";

export interface MenuState {
  readFailed: boolean;
  audio: AudioContext | undefined;
  playingTone: OscillatorNode|undefined;
  page: string;
  modal: string;
  message: string;
  selection: number;
  lesson: number;
  drill: number;
  classificationBack: {filters:typeof libraryFilters;advanced:string[];lastList:number;cursor:number}|undefined;
  filters: { set: string; era: string; search: string; grade: string; type: string; trigger: string; nation: string; clan: string; race: string; sort: string; };
  cursor: number;
  linked: boolean;
  lastList: number;
  historyIndex: number;
  filterHistory: string;
  historyScroll: number;
  fromLearn: string;
  selectedArt: number;
  pending: Run | undefined;
  result: Run | undefined;
  settingsBack: (() => void) | undefined;
  returnFromTraining: string;
  returnFromReplay: string;
  advanced: string[];
  rivalId: string;
  rank: number;
  group: string;
  replacing: Run | undefined;
  personality: AIProfile;
  toolOpen: boolean;
  fullArt: boolean;
  recordMode: RecordMode;
  hooks: Hooks;
  openingTimer: number;
}

export const menu: MenuState = {
  readFailed: false,
  audio: undefined,
  playingTone: undefined,
  page: "Title",
  modal: "",
  message: "",
  selection: 1,
  lesson: 0,
  drill: 0,
  classificationBack: undefined,
  filters: { ...libraryFilters },
  cursor: 0,
  linked: false,
  lastList: 0,
  historyIndex: -1,
  filterHistory: "All",
  historyScroll: 0,
  fromLearn: "Home",
  selectedArt: 0, // set from saved data by hub.ts once it is loaded
  pending: undefined,
  result: undefined,
  settingsBack: undefined,
  returnFromTraining: "Practice",
  returnFromReplay: "History",
  advanced: [],
  rivalId: "",
  rank: -1,
  group: "Deck revision",
  replacing: undefined,
  personality: "Adaptive",
  toolOpen: false,
  fullArt: false,
  recordMode: "All",
  hooks: undefined as unknown as Hooks, // assigned by mount()
  openingTimer: 0,
};
