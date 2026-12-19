import { menu } from "./state";
import { data } from "../hub";

export const tones:Record<string,[number,number,OscillatorType]>={
  heartbeat:[92,42,"sine"],repair:[410,980,"sine"],final:[290,58,"triangle"],
  source:[370,880,"sine"],cost:[540,265,"triangle"],trigger:[620,1240,"sine"],
  block:[790,395,"sine"],break:[255,45,"sawtooth"],hit:[138,33,"triangle"],
  ride:[150,640,"triangle"],power:[420,660,"sine"]
};
export function silenceScene(){
  menu.playingTone?.disconnect();
  menu.playingTone=undefined;
}
export function cueSound(key:string){
  const tone=tones[key];
  if(!tone||data.prefs.mute||!data.prefs.volume||!window.AudioContext||document.hidden)return;
  try{
    silenceScene();
    menu.audio??=new AudioContext();
    if(menu.audio.state!=="running"){void menu.audio.resume().catch(()=>{});return}
    const t=menu.audio.currentTime,osc=menu.audio.createOscillator(),gain=menu.audio.createGain();
    menu.playingTone=osc;
    osc.type=tone[2];osc.frequency.setValueAtTime(tone[0],t);
    osc.frequency.exponentialRampToValueAtTime(tone[1],t+.14);
    gain.gain.setValueAtTime(.0001,t);
    gain.gain.linearRampToValueAtTime(data.prefs.volume*(key==="heartbeat"?.00025:key==="break"?.00022:.0006),t+.012);
    gain.gain.exponentialRampToValueAtTime(.0001,t+.19);
    if(key==="heartbeat"){
      osc.frequency.setValueAtTime(79,t+.23);
      osc.frequency.exponentialRampToValueAtTime(40,t+.38);
      gain.gain.linearRampToValueAtTime(data.prefs.volume*.00018,t+.25);
      gain.gain.exponentialRampToValueAtTime(.0001,t+.4);
    }
    osc.connect(gain).connect(menu.audio.destination);osc.start();osc.stop(t+(key==="heartbeat"?.42:.2));
  }catch{silenceScene()}
}
export function sound(frequency = 650) {
  if (data.prefs.mute || !data.prefs.volume || !window.AudioContext) return;
  try {
    menu.audio ??= new AudioContext();
    const osc = menu.audio.createOscillator(),
      gain = menu.audio.createGain();
    osc.frequency.value = frequency;
    osc.frequency.exponentialRampToValueAtTime(
      frequency * 0.58,
      menu.audio.currentTime + 0.06,
    );
    gain.gain.value = data.prefs.volume * 0.00055;
    gain.gain.exponentialRampToValueAtTime(0.0001, menu.audio.currentTime + 0.095);
    osc.connect(gain).connect(menu.audio.destination);
    osc.start();
    osc.stop(menu.audio.currentTime + 0.1);
  } catch {
    console.warn("Local audio is unavailable");
  }
}
