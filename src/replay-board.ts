import { cards, number } from "./cards";
import type { ReplayFrame } from "./replay-video";
import { artworkUrl } from "./visuals";

const ice = "#50f4ff", rose = "#ff647d", gold = "#ffe18c", white = "#eff7ff";
const colors = [ice, rose];
const names = ["PLAYER", "OPPONENT"];
type Unit = NonNullable<ReplayFrame["players"][number]["field"][number]>;

export class ReplayBoard {
  private images = new Map<number, HTMLImageElement>();
  private history: string[] = [];
  private focus?: number;

  constructor(private ctx: CanvasRenderingContext2D) {}

  async prepare(frame: ReplayFrame) {
    const { rows, check } = frame;
    const highlights = rows.filter(e => e.key);
    this.focus = check ?? highlights.find(e => e.kind === "skill" || e.kind === "reveal")?.key
      ?? highlights.find(e => e.arrival)?.key ?? highlights[0]?.key ?? this.focus
      ?? frame.players[frame.active].field[1]?.key;
    this.history = [...rows.map(e => names[e.seat] + "  /  " + e.text), ...this.history].slice(0, 3);
    const keys = new Set([this.focus, ...frame.players.flatMap(p => p.field.map(c => c?.key))]);
    await Promise.all([...keys].map(async key => {
      if (!key || this.images.has(key)) return;
      const url = artworkUrl("card-" + key, true);
      if (!url) return;
      const image = new Image();
      image.src = url;
      this.images.set(key, image);
      // Missing art still gets its unit name, values and circle.
      try { await image.decode(); } catch { image.removeAttribute("src"); }
    }));
  }

  private text(value: string, x: number, y: number, size: number, color = white,
    width = 232, center = false, italic = false) {
    const c = this.ctx;
    c.fillStyle = color;
    c.font = (italic ? "italic 800 " : "700 ") + size + "px Bar, sans-serif";
    c.textAlign = center ? "center" : "left";
    c.fillText(value, x, y, width);
  }

  private box(x: number, y: number, w: number, h: number, fill: string, stroke = "", radius = 10) {
    const c = this.ctx;
    c.beginPath();
    c.roundRect(x, y, w, h, radius);
    c.fillStyle = fill;
    c.fill();
    if (stroke) {
      c.lineWidth = 2;
      c.strokeStyle = stroke;
      c.stroke();
    }
  }

  private art(key: number, x: number, y: number, w: number, h: number) {
    const c = this.ctx, img = this.images.get(key);
    if (!img?.naturalWidth) return;
    const scale = Math.max(w / img.width, h / img.height);
    c.save();
    c.beginPath();
    c.roundRect(x, y, w, h, 8);
    c.clip();
    c.drawImage(img, x + (w-img.width*scale)/2, y + (h-img.height*scale)*0.24,
      img.width*scale, img.height*scale);
    c.restore();
  }

  private unit(u: Unit | null, slot: number, seat: number, label: string, glow: number) {
    const x = 406 + (slot%3)*202;
    const y = 360 + (seat ? -1 : 1) * (slot < 3 ? 110 : 267);
    const accent = slot === 1 ? gold : colors[seat];
    const c = this.ctx;
    c.save();
    c.translate(x,y);
    c.beginPath();
    c.arc(0,0,72,0,2*Math.PI);
    c.lineWidth = 3;
    c.strokeStyle = accent + "85";
    c.stroke();
    if (!u) {
      this.text(slot === 1 ? "P" : "A",0,13,40,accent+"99",100,true,true);
      c.restore();
      return;
    }
    const w = u.rest ? 180 : 136, h = u.rest ? 106 : 140;
    c.shadowBlur = glow * 32;
    c.shadowColor = accent;
    this.box(-w/2,-h/2,w,h,"#0b1e3d",label ? white : accent);
    c.shadowBlur = 0;
    this.art(u.key,2-w/2,2-h/2,w-4,h-4);
    this.box(-w/2, h/2-48, w,48,"#041127ed","",6);
    this.text(cards[u.key].name.split(", ").at(-1)!,0,h/2-29,18,white,w-10,true);
    this.text(number(u.power),0,h/2-4,28,accent,w-12,true,true);
    const tag = label || (slot===1 ? "PERSONA" : u.rest ? "REST" : "");
    if (tag) {
      this.box(-w/2,-h/2,83,24,label ? white : accent,"",4);
      this.text(tag,41-w/2,18-h/2,17,"#03142c",74,true,true);
    }
    if (u.critical > 1) {
      this.box(w/2-48,-h/2,48,24,"#a51033","",4);
      this.text("★ "+u.critical,w/2-24,18-h/2,17,white,44,true);
    }
    c.restore();
  }

  private side(frame: ReplayFrame, seat: number, glow: number) {
    const p = frame.players[seat], y = seat ? 20 : 458, color = colors[seat];
    this.box(20,y,244,242,"#081b35",color+"77");
    this.text(names[seat],38,y+40,32,color,200,false,true);
    this.text("DAMAGE   "+p.damage+" / 6",38,y+78,23);
    this.text(p.up+" UP",190,y+78,21,gold);
    for (let i=0; i<6; i++) this.box(38+i*36,y+92,29,12,i<p.damage ? color : "#243956","",3);
    for (const [i, key] of (["hand","deck","soul","drop"] as const).entries()) {
      const x = 38 + (i%2)*110, top = y + 150 + Math.floor(i/2)*54;
      this.text(key.toUpperCase(),x,top,19,"#94b0cf");
      this.text(String(p[key]),x+62,top,26);
    }
    p.field.forEach((u,i) => {
      const a = frame.combat;
      const label = a && frame.active===seat && i===a.from ? "ATTACK"
        : a && frame.active!==seat && i===a.to ? "TARGET" : "";
      const active = label || frame.rows.some(e => e.seat===seat && e.slot===i && e.key===u?.key);
      this.unit(u,i,seat,label,active ? glow : 0);
    });
  }

  draw(frame: ReplayFrame, progress: number, glow: number) {
    const c = this.ctx, color = colors[frame.active], a = frame.combat;
    const bg = c.createLinearGradient(0,0,0,720);
    bg.addColorStop(0,"#321229");
    bg.addColorStop(0.5,"#050e23");
    bg.addColorStop(1,"#063655");
    c.fillStyle = bg;
    c.fillRect(0,0,1280,720);
    this.side(frame,1,glow);
    this.side(frame,0,glow);
    this.text("VANONLINE",38,319,39,white,205,false,true);
    this.text("TURN "+frame.turn+"   /   "+frame.phase.toUpperCase(),38,365,24,color,208);
    this.text(frame.result ? "MATCH COMPLETE" : names[frame.active]+" TURN",38,399,21,"#b5c6df");
    this.box(294,335,630,50,"#041329",color+"99",6);
    const score = frame.result ?? (a
      ? number(a.attack)+"  vs  "+number(a.defense)+"    /    "+(a.outcome?.toUpperCase() ?? number(a.shield)+" SHIELD")
      : frame.check ? "CHECK   /   "+cards[frame.check].name : frame.phase.toUpperCase());
    this.text(score,609,371,32,frame.result || a?.outcome ? gold : white,600,true,true);
    this.box(950,20,310,680,"#061427e6","#294860");
    this.text("MATCH REPLAY",974,62,28,ice,260,false,true);
    const key = this.focus;
    if (key) {
      this.art(key,989,84,232,320);
      this.text(cards[key].name,1105,437,24,gold,278,true);
    } else {
      this.text("OPENING HAND",1105,254,30,white,268,true,true);
    }
    for (const [i,line] of this.history.entries()) {
      const words = line.split(" ");
      let first = words.shift()!;
      while (words.length && first.length + words[0].length < 29) first += " " + words.shift();
      this.text(first,970,486+i*68,20,i ? "#adc1da" : white,270);
      this.text(words.join(" "),970,510+i*68,20,i ? "#adc1da" : white,270);
    }
    c.fillStyle = ice;
    c.fillRect(0,714,1280*progress,6);
  }
}
