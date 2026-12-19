import { type Seat, type State } from "../game";
import { checkTiming } from "../cinema";
import { info } from "../cards";
import { root } from "../hub";
import { cueSound } from "../menu/audio";
import { ui } from "./state";
import { layer } from "../fx/layer";
import { hash } from "../fx/rng";
import { triggerFx } from "../fx/scenes";

export function flipCheck(id: Seat, s: State, timing: ReturnType<typeof checkTiming>) {
  const { delay, duration } = timing;
  if (!duration) {
    if (s.check && info(s.check).trigger) cueSound("trigger");
    return;
  }
  const pile = root.querySelector<HTMLElement>(
    `.pile.side${id}[data-action="zone:Deck"] .stack`,
  )!;
  const card = root.querySelector<HTMLElement>(".revealCard")!;
  const source = pile.getBoundingClientRect(),
    dest = card.getBoundingClientRect();
  const x = source.left + source.width / 2 - dest.left - dest.width / 2;
  const y = source.top + source.height / 2 - dest.top - dest.height / 2;
  const flip=card.animate(
    [
      {
        transform: `translate(${x}px,${y}px) rotateY(180deg) scale(${source.width / dest.width})`,
      },
      {
        transform: `translate(${x * 0.46}px,${y * 0.46}px) rotateY(95deg) scale(1.08)`,
        offset: 0.46,
      },
      { transform: "translate(0,0) rotateY(0deg) scale(1)" },
    ],
    { delay, duration, fill: "backwards", easing: "cubic-bezier(.25,.65,.35,1)" },
  );
  // Celestial Eclipse reveal, timed to the moment the card turns face-up.
  if (s.check)
    triggerFx({
      card: () => layer.box(card),
      delay,
      duration,
      trigger: info(s.check).trigger,
      seed: hash(s.check.key, s.players[id].deck.length, s.players[id].damage.length),
    });
  let announced = false;
  const announce = () => {
    if (!announced && card.isConnected && (ui.game===s || ui.waitingResult?.check===s) &&
        s.check && info(s.check).trigger) {
      announced = true;
      cueSound("trigger");
    }
  };
  if (delay) {
    const arena = card.closest<HTMLElement>(".arena")!;
    const reveal = card.parentElement!;
    const deck = pile.parentElement!;
    // Keep the deck back, prompt and highlights neutral until the card
    // actually turns. The animation clock also follows tab suspension.
    arena.classList.add("sixthPending");
    deck.classList.add("lastDeck");
    reveal.setAttribute("aria-hidden", "true");
    const choices=arena.querySelectorAll<HTMLElement>(":is(.unit.target,.damageItem.payable,.actionBox,.targetLabel,.coach):not([inert])");
    choices.forEach(node=>{node.inert=true});
    cueSound("heartbeat");
    const release = () => {
      choices.forEach(node=>{node.inert=false});
      arena.classList.remove("sixthPending");
      deck.classList.remove("lastDeck");
      reveal.removeAttribute("aria-hidden");
    };
    let raf = 0;
    const read = () => {
      if (!card.isConnected) return;
      if (Number(flip.currentTime) >= delay) deck.classList.remove("lastDeck");
      if ((flip.effect?.getComputedTiming().progress ?? 0) >= .5) {
        release();
        announce();
      }
      else raf = requestAnimationFrame(read);
    };
    raf = requestAnimationFrame(read);
    const pauseHidden = () => { if(document.hidden) { announced=true; flip.cancel(); } };
    document.addEventListener("visibilitychange",pauseHidden);
    const clear = () => {
      document.removeEventListener("visibilitychange",pauseHidden);
      cancelAnimationFrame(raf);
      release();
    };
    void flip.finished.then(clear, clear);
  }
  // The movement watchdog can end a slow first paint by cancelling the
  // animation. Its card still becomes visible. Superseded or hidden boards
  // must stay silent.
  void flip.finished.then(announce, () => {
    if (!document.hidden && !card.closest(".moving")) announce();
  });
  return flip;
}
