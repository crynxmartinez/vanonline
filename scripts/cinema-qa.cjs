const { chromium } = require(
  process.env.PLAYWRIGHT_PATH ||
    process.env.USERPROFILE +
      "/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright",
);
const fs = require("node:fs"),
  assert = require("node:assert/strict");
const dir = process.env.SHOT_DIR || "qa-temp/cinema/screens";
fs.mkdirSync(dir, { recursive: true });
const extra = `
import {ready as qaReady} from "./game";import {duel,play as testPlay,pass as testPass,strike as testStrike,scene as qaScene} from "./test-support/battle-scene";
import {publicEvents as qaEvents} from "./events";
import {beginRun as qaRun} from "./records";
import {builtins as qaLists} from "./workshop";
import {practice as qaPractice} from "./game";
import {apply, legal} from "./game";
import {policy} from "./ai";
import {record, reconstruct} from "./records";
import {commit} from "./battlefield/commit";
window.qaMode=(mode,manual=false)=>{data.prefs.presentation=mode;data.prefs.stepEffects=manual;data.prefs.mute=true;data.prefs.shake=false};window.qaIgnite=()=>{
 resetMatch();root.className="";data.prefs.speed=1;data.prefs.reduced=false;
 const s=qaPractice(4,8);ui.game=s;render(s);
 commit(s,legal(s).find(m=>m.kind==="skill"&&m.effect==="ignite"),true);
};
window.qaLesson=()=>{root.className="";data.prefs.speed=2;data.prefs.reduced=false;trainAt(3,true,0,554)};
window.qaReplay=()=>{
 const r=qaRun(qaLists[0],qaLists[1],1,116);
 let s=reconstruct(r,0);
 for(let i=0;i<160 && s.phase!=="over";i++){
   const m=s.phase==="opening"?legal(s)[0]:policy(s,1);
   record(r,s,m);
   s=apply(s,m);
   if(s.battles?.length)break;
 }
 if(!s.battles?.length)throw Error("no battles");
 replay(r);seek(r.events.length-1);
};
window.qaState=()=>[ui.game.phase,!!ui.cancelScene,!!ui.train?.done,ui.frame,ui.playing];
window.qaEnableCues=()=>{data.prefs.mute=false;data.prefs.volume=50};
window.qaJump=()=>{ui.playing=false;seek(ui.playback.events.length)};
window.qaPhantom=()=>{
  resetMatch();root.className="";data.prefs.speed=1;data.prefs.reduced=false;
  const s=duel();s.phase="main";s.active=0;
  const p=s.players[0];p.approvedSet=p.roundTwo=p.personaSet=p.supportSet=p.chainSet=true;
  p.field[1]=qaReady({key:4001,id:"boss"});
  p.hand=[{id:"copy",key:4001},{id:"otherCopy",key:4001}];
  p.damage=[0,1].map(i=>({id:"damage"+i,key:2,up:true}));
  for(const slot of [0,2,3])p.field[slot]=qaReady({key:42,id:"ally"+slot});
  ui.game=s;render(s);
  window.qaCost=()=>[ui.game.players[0].drop.length,ui.game.players[0].damage.filter(c=>c.up).length,ui.game.skillCues?.length??0];
};
import { cards as faceCatalog } from "./cards";
window.qaFrames=(size=6,nations)=>{
 resetMatch();root.className="";data.prefs.mute=true;
 const s=duel(), [p,q]=s.players;
 s.active=0;s.turn=2;s.phase="ride";
 const make=(key,i)=>({key,id:"frame-"+i});
 p.field[1]=qaReady(make(4031,91));
 q.field[0]=null;
 q.field[1]=qaReady(make(48,92));
 q.field[3]=qaReady(make(50,93));
 q.field[4]=qaReady(make(16,94));
 nations?.forEach((nation,seat)=>{
   const card=Object.values(faceCatalog).find(c=>c.nation===nation && c.grade===1);
   s.players[seat].field[1]=qaReady(make(card.key,95+seat));
 });
 p.hand=Array.from({length:size},(_,i)=>make([4054,4056,4004,4030,5075,4012,50][i%7],i));
 ui.game=s;render(s);clearTimeout(ui.timer);
};
window.qaGuard=(from=0,bonus=10,restrict=false)=>{
 resetMatch();root.className="";data.prefs.speed=1;data.prefs.reduced=false;
 const s=duel();s.players[1].field[from].bonus=bonus;
 ui.game=testPlay(s,testStrike(from));
 if(restrict){
   ui.game.players[0].approvedSet=true;
   ui.game.players[0].hand=[4056,4056,5076,5076].map((key,i)=>({key,id:"guard-"+i}));
   ui.game.attack.approvedData={blockG2:true};
 }
 render(ui.game);
};
window.qaStart=(name,speed=1,reduced=false)=>{
 resetMatch(); root.className="";data.prefs.speed=speed;data.prefs.reduced=reduced;
 document.documentElement.style.setProperty("--speed",String(speed));
 let [a,b]=qaScene(name), m={kind:name==="block"?"pass":"main"};
 if(["miracle","final","critical","danger","denied"].includes(name)){
   const s=duel();
   const fill=(p,count)=>{p.damage=p.deck.splice(0,count).map(c=>({...c,up:true}))};
   fill(s.players[0],name==="denied"?4:5);
   if(["danger","denied"].includes(name))fill(s.players[1],5);
   if(name==="critical")s.players[1].field[0].critical=2;
   s.players[0].deck.push({id:"last",key:name==="final"?42:53});
   a=testPlay(s,testStrike());m=testPass;
   if(["miracle","final","denied"].includes(name)){
     a=testPlay(a,testPass,{kind:"reveal"});
     m={kind:"collect"};
     if(name!=="final")a=apply(a,{kind:"power",slot:1});
     if(name==="miracle")m={kind:"heal",slot:0};
   }
   b=apply(a,m);
 }
 if(name==="perfect"){
   const s=duel(true);s.players[1].field[1].bonus=21;
   a=testPlay(s,testStrike(1),{kind:"sentinel",id:"private-2",discard:"private-4"},testPass,{kind:"reveal"},{kind:"power",slot:1});
   m={kind:"critical",slot:0};b=apply(a,m);
 }
 if(name==="paid"){
  a=qaPractice(4,8);m=legal(a).find(m=>m.kind==="skill"&&m.effect==="ignite");b=apply(a,m);
 }
 if(name==="summon"||name==="peekCall"){
  a=duel();a.active=0;a.phase="main";
  const owner=a.players[0];
  owner.damage=owner.deck.splice(0,2).map(c=>({...c,up:true}));
  owner.hand.push({id:"caller",key:name==="peekCall"?7:2});
  m={kind:"deploy",id:"caller",slot:2};b=apply(a,m);
 }
 if(name==="deckRide"){
  a=duel();a.active=0;a.phase="ride";
  a.players[0].field[1]=qaReady({id:"g0",key:3});
  m={kind:"ride",id:"private-0"};b=apply(a,m);
 }
 if(name==="ride"){
  a=duel();a.active=0;a.phase="ride";a.players[0].field[1]=qaReady({id:"g2",key:2});a.players[0].hand.push({id:"rider",key:1});
  m={kind:"handRide",id:"rider"};b=apply(a,m);
 }
 if(name==="hit"||name==="ally"){
  const s=duel();s.players[0].field[0]=qaReady({id:"ally",key:42});
  a=testPlay(s,testStrike(0,name==="hit"?1:0));m=testPass;b=apply(a,m);
 }
 if(name==="lastCritical"||name==="finish"||name==="survive"||name==="ordinary"){
  const s=duel();s.players[0].damage=Array.from({length:name==="ordinary"?4:5},(_,i)=>({key:42,id:"old-"+i,up:true}));s.players[0].deck.push({key:name==="survive"?53:42,id:"last"});
  if(name==="lastCritical")s.players[0].deck.push({key:12,id:"lethal"});
  a=testPlay(s,testStrike(),testPass);m={kind:"reveal"};b=apply(a,m);
 }
 data.prefs.mute=true; data.prefs.shake=false;
 if(name==="crowd") for(let i=0;i<16;i++)a.players[0].hand.push({key:47,id:"crowd"+i});ui.game=a;render(a);clearTimeout(ui.timer);
 window.qaPlay=()=>{ui.burst=qaEvents(a,b,m).map((e,i)=>({...e,seq:i+1}));ui.game=b;render(b,a,m.kind==="reveal")};
};
`;
(async () => {
  const journey = process.argv.includes("journey");
  const port=journey?5249:5237;
  const { createServer } = await import("vite");
  const server = await createServer({
    envFile:false,
    server: { port, host: "127.0.0.1", strictPort: true, hmr:false, watch:null },
    plugins: [
      {
        name: "only-in-test",
        enforce: "pre",
        transform(code, id) {
          if (id.endsWith("/src/main.ts")) return code + extra;
        },
      },
    ],
  });
  await server.listen();
  let b;
  try {
    b = await chromium.launch({
      executablePath: process.env.LOCALAPPDATA + "/Programs/Opera GX/opera.exe",
      headless: true,
      timeout: 35000,
    });
    const p = await b.newPage({
      viewport: { width: 844, height: 390 },
      hasTouch: true,
    });
    await p.route("**/api/**", (r) => r.abort());
    const errors = [];
    p.on("pageerror", (e) => {
      console.error(e.message);
      errors.push(e.message);
    });
    p.on("console", (m) => {
      if (m.type() === "error") console.log(m.text().slice(0, 240));
    });
    await p.goto("http://127.0.0.1:"+port);
    await p.waitForFunction(() => !!window.qaStart, undefined, { timeout: 90000 });
    if (process.argv.includes("hand")) {
      for (const [width,height] of [[1920,889],[844,390],[667,375]]) {
        await p.setViewportSize({width,height});
        await p.evaluate(async () => {
          qaGuard(0,10,true);
          await document.fonts.ready;
          await Promise.all([...document.images].map(i=>i.decode()));
        });
        const disabled = p.locator(".guardHand .handCard:disabled");
        const enabled = p.locator(".guardHand .handCard:enabled");
        assert.equal(await disabled.count(),2);
        assert.equal(await enabled.count(),2);
        const card = await disabled.first().boundingBox();
        const footer = await p.locator(".arena footer").boundingBox();
        assert.ok(card.y < footer.y && footer.y < card.y + card.height);
        const clip = {x:Math.ceil(card.x+5),y:Math.floor(footer.y)-2,width:Math.floor(card.width)-11,height:6};
        for (const phase of ["guard","impact"]) {
          if (phase==="impact") await p.locator(".arena").evaluate(el=>el.dataset.beat="contact");
          await p.screenshot({path:dir+"/"+phase+"-"+width+".png"});
          const visible = await p.screenshot({clip});
          const hidden = await p.screenshot({clip,style:".arena footer{visibility:hidden}"});
          assert.ok(visible.equals(hidden), "Footer shows through a disabled card during "+phase+" at "+width);
        }
        console.log(width,"guard choices and animation keep the footer behind the cards");
      }
      assert.deepEqual(errors,[]);
      return;
    }
    if (process.argv.includes("duelists")) {
      const pairs = [["Keter Sanctuary","Dragon Empire"],["Brandt Gate","Dark States"],["Stoicheia","Lyrical Monasterio"]];
      for (const [i,nations] of pairs.entries()) {
        await p.setViewportSize({width: 1600,height: 741});
        await p.evaluate(pair=>qaFrames(6,pair),nations);
        const actors = p.locator(".duelist");
        assert.deepEqual(await actors.evaluateAll(nodes=>nodes.map(n=>n.dataset.nation)),nations);
        await p.evaluate(async()=>{
          await document.fonts.ready;
          const nodes = [...document.querySelectorAll(".duelist")];
          await Promise.all(nodes.map(node=>{
            const url=getComputedStyle(node,"::before").backgroundImage;
            const img=new Image();
            img.src=url.slice(5,-2);
            return img.decode();
          }));
        });
        await p.screenshot({path:dir+"/duelists-"+i+".png"});
        if (process.argv.includes("portrait")) {
          for (const pair of [nations, [...nations].reverse()]) {
            await p.evaluate(list=>qaFrames(6,list),pair);
            const rival = p.locator(".duelist.side1");
            await rival.evaluate(async node=>{
              for (const layer of ["::before","::after"]) {
                const image = new Image();
                image.src = getComputedStyle(node,layer).backgroundImage.slice(5,-2);
                await image.decode();
              }
            });
            for (const face of ["focus","attack","pressure","confident"]) {
              await rival.evaluate((node,face)=>{node.dataset.expression=face},face);
              await p.screenshot({path:dir+"/"+pair[1].split(" ")[0]+"-"+face+".png",
                clip:{x:1100,y:0,width:500,height:205}});
            }
          }
          for (const [width,height] of [[844,390],[667,375]]) {
            await p.setViewportSize({width,height});
            await p.evaluate(list=>qaFrames(6,list),nations);
            const plate=p.locator(".profile.side1");
            assert.ok(await plate.evaluate(node=>[...node.querySelectorAll("small,strong")].every(el=>{
              const range = document.createRange();
              range.selectNodeContents(el);
              return range.getBoundingClientRect().width <= el.getBoundingClientRect().width + 0.1;
            })), "Rival numbers or name clipped");
            await p.screenshot({path:dir+"/rival-"+i+"-"+width+".png"});
          }
        }
      }
      assert.deepEqual(errors,[]);
      console.log("All six public nation portraits loaded");
      return;
    }
    if (process.argv.includes("frames")) {
      for (const [width,height] of [[1920,889],[844,390],[667,375]]) {
        await p.setViewportSize({width,height});
        const capture = async name => {
          await p.evaluate(async () => {
            await document.fonts.ready;
            await Promise.all([...document.images].map(i => i.decode()));
          });
          await p.screenshot({path:dir+"/"+name+"-"+width+".png"});
        };
        await p.evaluate(()=>qaFrames());
        await capture("ride");
        assert.ok(await p.evaluate(()=>{
          const reachable = [".matchGear",".readMode",".edge"].every(selector=>{
            const control=document.querySelector(selector);
            const r=control.getBoundingClientRect();
            return control.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
          });
          const panel=document.querySelector(".profile.withDuelist.side0");
          const name=panel.querySelector("strong");
          return reachable && name.scrollWidth<=name.clientWidth &&
            getComputedStyle(panel,"::before").backgroundImage.includes("url(") &&
            getComputedStyle(document.querySelector(".turn")).backgroundImage.includes("url(");
        }),"Left panels or controls obscured at "+width);
        assert.equal(await p.locator(".unit .physical .frameName").count(),4);
        assert.equal(await p.locator(".unit .physical .framePower").count(),4);
        assert.equal(await p.locator(".handCard .framePower").count(),6);
        assert.equal(await p.locator(".unitName, .unit > strong").count(),0);
        assert.ok(await p.evaluate(()=>{
          const board=document.querySelector(".arena").getBoundingClientRect();
          return [...document.querySelectorAll(".unit .physical .picture,.handCard .picture")].every(el=>{
            const r=el.getBoundingClientRect();
            return r.top>=board.top-1 && r.bottom<=board.bottom+1 &&
              el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height*.92));
          });
        }),"Each card's Power row is on screen and unobstructed at "+width);
        await p.evaluate(()=>qaStart("final"));
        await capture("damage");
        assert.ok(await p.evaluate(()=>{
          const text=document.createRange();
          text.selectNodeContents(document.querySelector(".turn strong"));
          return text.getBoundingClientRect().right < document.querySelector(".damage.side1 strong").getBoundingClientRect().left;
        }),"Damage Check label overlaps damage at "+width);
        await p.evaluate(()=>qaFrames(14));
        await p.locator(".wideHand .handCard").last().scrollIntoViewIfNeeded();
        await capture("crowded");
        await p.evaluate(()=>qaGuard());
        await capture("guard");
        assert.equal(await p.locator('[data-action="unit:1:0"] .framePower').textContent(),"18,000");
        assert.equal(await p.locator(".guardHand .framePower").count(),0);
        assert.equal(await p.locator(".guardHand .shieldBadge").count(),5);
        await p.locator(".guardHand .handCard").first().tap();
        await p.waitForSelector(".draftGuard");
        const guard = await p.locator(".draftGuard").boundingBox();
        const damage = await p.locator(".damage.side0 strong").boundingBox();
        await capture("guarded");
        assert.ok(guard.x >= damage.x + damage.width - 1, "Guard obscures damage " + JSON.stringify({guard,damage}));
        await p.evaluate(()=>qaReplay());
        await p.waitForSelector(".transport");
        await capture("replay");
        const transport = await p.locator(".transport").boundingBox();
        const portrait = await p.locator(".profile.side0").boundingBox();
        const inspect = await p.locator(".readMode").boundingBox();
        assert.ok(inspect.y + inspect.height <= portrait.y, "Inspect obscures replay profile");
        for (const card of await p.locator(".handCard").all()) {
          const box = await card.boundingBox();
          assert.ok(box.y + box.height <= transport.y + 1, "Replay controls obscure hand");
        }
        await p.evaluate(()=>qaJump());
        assert.equal(await p.locator(".transport").count(),1);
        console.log(width,"field, hand and guard frames OK");
      }
      assert.deepEqual(errors,[]);
      return;
    }
    if (process.argv.includes("clarity")) {
      const start = new Date("2026-12-18T09:00:00Z");
      await p.clock.install({time:start});
      await p.clock.pauseAt(new Date(+start+10000));
      await p.evaluate(()=>qaMode("Cinematic"));
      const capture=async name=>{
        await p.waitForTimeout(150);
        await p.screenshot({path:dir+"/"+name+".png"});
        console.log(name,await p.evaluate(()=>document.querySelector("[data-beat]")?.dataset.beat));
      };
      for(const [name,times] of Object.entries({
        paid:[670,1480,2730],buff:[2220],summon:[180,950],block:[2150,3010],tie:[450,3200],miracle:[680]
      })){
        await p.evaluate(n=>qaStart(n),name);
        await p.clock.runFor(500);
        if(name==="summon")await capture("idle");
        if(name==="block")await capture("guard-edit");
        await p.evaluate(()=>qaPlay());
        let t=0;
        for(const ms of times){
          await p.clock.runFor(ms-t);t=ms;
          await capture(name+"-"+ms);
        }
        await p.clock.runFor(4600);
        if(name==="summon")await capture("selection");
      }
      const tap=async id=>{
        const button=p.locator('[data-action="'+id+'"]');
        const box=await button.boundingBox({timeout:2500});
        assert.ok(box,id);
        await p.touchscreen.tap(box.x+box.width/2,box.y+box.height/2);
        await p.clock.runFor(100);
      };
      for (const route of ["flip","copy"]) {
        await p.setViewportSize(route==="flip"?{width:667,height:375}:{width:844,height:390});
        await p.evaluate(()=>qaPhantom());
        await tap("unit:0:1");await tap("skill");
        await capture(route+"-choose");
        await tap("phantom:"+route);
        const cost=route==="flip"?"pay:0":"hand:otherCopy";
        await tap(cost);await tap(cost);
        await p.keyboard.press("Escape");await p.keyboard.press("Escape");
        assert.deepEqual(await p.evaluate(()=>qaCost()),[0,2,0]);
        assert.equal(await p.locator(".unit.target,.arena.choosing").count(),0);
        await tap("unit:0:1");await tap("skill");await tap("phantom:"+route);
        await tap(cost);if(route==="flip")await tap("pay:1");
        await tap("unit:0:2");await tap("unit:0:2");
        for(const i of [3,0,2])await tap("unit:0:"+i);
        await capture(route+"-selected");
        assert.deepEqual(await p.evaluate(()=>qaCost()),[0,2,0]);
        await tap("phantom:confirm");
        let t=100;
        for(const ms of [880,1440,2110,3210,3920]){
          await p.clock.runFor(ms-t);t=ms;
          await capture(route+"-"+ms);
          if(route==="flip" && ms===3210){
            assert.equal(await p.locator(".side0.damage .damageItem.back").count(),2);
            assert.equal(await p.locator('.cardFlight[data-motion="flip"]').count(),0);
          }
        }
        assert.deepEqual(await p.evaluate(()=>qaCost()),route==="flip"?[3,0,1]:[4,2,1]);
        await p.clock.runFor(4500);
      }
      assert.deepEqual(errors,[]);
      return;
    }
    if (journey) {
      const output="qa-temp/nine/visual";
      fs.mkdirSync(output,{recursive:true});
      p.setDefaultTimeout(12000);
      const tap=ui=>p.locator('[data-ui="'+ui+'"]').first().tap();
      const act=id=>p.locator('[data-action="'+id+'"]').first();
      for(const [width,height] of [[568,320],[667,375],[844,390],[1440,810]]){
        const snap=name=>p.screenshot({path:output+"/"+width+"-"+name+".png"});
        await p.setViewportSize({width,height});
        await p.emulateMedia({reducedMotion:width===667?"reduce":"no-preference"});
        await p.evaluate(async()=>{
          const {fresh}=await import("/src/records.ts");
          const data=fresh();data.prefs.mute=true;data.equipped="starter1";
          localStorage.setItem("vanonline.local.1",JSON.stringify(data));
          localStorage.setItem("vanonline.campaign.1",JSON.stringify({cleared:2,equipped:[0],stars:[]}));
        });
        await p.reload();
        await tap("Home");
        await p.waitForTimeout(360);
        await snap("home");
        await tap("Player");await tap("progress");
        await tap("scope:1");await tap("sampleReward:3");
        assert(await p.locator('[data-ui="equipReward"]').isDisabled());
        await snap("collection");
        await tap("sampleReward:5");await tap("equipReward");
        await tap("cancel");await tap("Home");await tap("quick");
        await p.waitForSelector(".versus");
        await snap("intro");
        await tap("skipIntro");
        await p.waitForSelector(".arena");
        await p.evaluate(()=>{qaMode("Cinematic");qaStart("crowd")});
        await act("inspectMode").tap();
        await act("unit:0:1").tap();
        await p.waitForSelector(".readCard");
        await snap("inspect");
        await p.keyboard.press("Escape");
        await act("unit:0:1").focus();
        await p.keyboard.press("i");
        await p.waitForSelector(".readCard");
        await p.locator('.readCard [data-action="close"]').tap();
        await act("options").tap();
        assert(await act("resumePlay").isVisible());
        await p.reload();await tap("Home");await tap("resume");
        await p.waitForSelector(".arena");
        const choose=act("first:0");
        if(await choose.isVisible())await choose.tap();
        await act("keepAll").tap({timeout:25000});
        await p.waitForSelector(".matchGear",{timeout:25000});
        await p.keyboard.press("Escape");
        await act("quit").tap();await act("forfeit").tap();
        await p.waitForSelector(".finishStats");
        await snap("result");
        await tap("Home");await tap("Player");
        await tap("progress");
        assert.match(await p.locator(".journey").innerText(),/1 offline finish/i);
        console.log("PASS journey",width);
      }
      assert.deepEqual(errors,[]);
      return;
    }
    if (process.argv.includes("arrivals")) {
      // This page belongs to the disposable browser context above.
      await p.evaluate(async () => {
        const {fresh} = await import("/src/records.ts");
        localStorage.setItem("vanonline.local.1", JSON.stringify({...fresh(),equipped:"starter1"}));
      });
      await p.reload();
      await p.waitForSelector('[data-ui="Home"]');
      const line = () => p.locator(".fan .picture").evaluateAll(cards=>cards.map(c=>c.getAttribute("aria-label").split(", grade")[0]));
      const expected = await p.evaluate(async () => {
        const {cards} = await import("/src/cards.ts");
        return [14,4,48].map(k=>cards[k].name);
      });
      assert.deepEqual(await line(), expected);
      await p.locator('[data-ui="Home"]').first().tap();
      await p.waitForSelector(".screenHome");
      assert.deepEqual(await line(), expected);
      await p.evaluate(()=>Promise.all([...document.querySelectorAll(".fan img")].map(i=>i.decode())));
      await p.waitForTimeout(300);
      await p.screenshot({path:dir+"/home-ride-line.png"});
      const start = (name) => p.evaluate(n => {
        qaMode("Cinematic"); qaStart(n); qaPlay();
      }, name);
      for (const [width, height] of [[844,390],[667,375],[1440,810]]) {
        await p.setViewportSize({width,height});
        await start("ride");
        await p.waitForSelector(".rideArt");
        const delta = await p.evaluate(() => {
          const el = document.querySelector(".rideArt");
          const motion = el.getAnimations()[0];
          motion.pause();
          const box = document.querySelector('[data-action="unit:0:1"]').getBoundingClientRect();
          return [.5,.99].map(t=>{
            motion.currentTime = motion.effect.getTiming().duration*t;
            const rect = el.getBoundingClientRect();
            return Math.round(Math.hypot(rect.x+rect.width/2-box.x-box.width/2,rect.y+rect.height/2-box.y-box.height/2));
          });
        });
        console.log("ride center and landing distances (px)",width,delta);
        assert.ok(delta.every(d=>d<4));
        await p.screenshot({path:dir+"/ride-land-"+width+".png"});
        await start("summon");
        await p.waitForSelector('[data-beat="call"]');
        assert.equal(await p.locator('[data-action="resolve"]:visible,.shade:visible,.skillCue:visible').count(),0);
        await p.waitForSelector('[data-action="resolve"]:visible');
        assert.equal(await p.locator(".cardFlight").count(),0);
        assert.equal(await p.locator('[data-action="unit:0:2"] .physical:visible').count(),1);
        await p.screenshot({path:dir+"/summon-prompt-"+width+".png"});
      }
      await start("peekCall");
      await p.waitForSelector('[data-beat="call"] .cardFlight');
      assert.equal(await p.locator(".shade:visible").count(),0);
      await p.waitForSelector(".shade:visible");
      assert.equal(await p.locator(".cardFlight").count(),0);
      assert.ok(await p.locator('[data-action="unit:0:2"] .physical').count());
      await start("deckRide");
      await p.waitForSelector(".rideArt.grade1");
      await p.waitForFunction(()=>!document.querySelector(".rideArt"));
      assert.equal(await p.locator('[data-action="unit:0:1"] .frameGrade').innerText(),"1");
      await start("lastCritical");
      await p.waitForFunction(()=>document.querySelector(".reveal") && !document.querySelector(".sixthPending"));
      assert.match(await p.locator(".reveal").innerText(),/critical/i);
      assert.equal(await p.locator('[data-action^="trigger:"],.unit.target').count(),0);
      await p.waitForFunction(()=>qaState()[0]==="over",undefined,{timeout:10000});
      assert.deepEqual(errors,[]);
      return;
    }
    const before = process.argv.includes("before");
    if(before)throw Error("The archived baseline belongs to the pre-change checkout. Run approval for current evidence.");
    if(process.argv.includes("persona")){
      await require("./persona-qa.cjs")(p,dir,assert);
      assert.deepEqual(errors,[]);
      return;
    }
    if (process.argv.includes("glass")) {
      p.setDefaultTimeout(8500);
      const open = (name,mode="Cinematic")=>p.evaluate(([n,m])=>{
        qaMode(m);qaStart(n);
        window.glassTrace=[];
        const arena=document.querySelector(".arena");
        new MutationObserver(()=>{
          glassTrace.push({
            beat:arena.dataset.beat,
            glass:arena.querySelectorAll(".defender .physical .fracturedGlass").length,
            shards:arena.querySelectorAll(".glassSpray i").length,
            yellow:arena.querySelectorAll(".clashSpark.pierced,.reaction.direct,.reaction.broken").length
          });
        }).observe(arena,{attributes:true,attributeFilter:["data-beat"]});
        qaPlay();
      },[name,mode]);
      for (const [name,mode] of [["hit","Cinematic"],["tie","Cinematic"],["block","Cinematic"],["ally","Standard"],["hit","Reduced Motion"]]) {
        await open(name,mode);
        const broken=name==="hit"||name==="tie";
        await p.waitForFunction(()=>window.glassTrace.some(x=>x.beat==="result"));
        const trace=await p.evaluate(()=>window.glassTrace);
        const verdict=trace.find(x=>x.beat==="result");
        assert.equal(verdict.glass,Number(broken));
        if(broken)assert.ok(trace.every(x=>!x.yellow));
        if (broken && mode==="Cinematic") assert.equal(verdict.shards,9);
        if (mode==="Reduced Motion") assert.equal(verdict.shards,0);
        console.log(name,mode,"Persona glass",broken);
      }
      for(const name of ["ordinary","finish","survive"]){
        await open(name);
        const sixth=name!=="ordinary";
        const result=await p.evaluate(()=>{
          const card=document.querySelector(".revealCard"), a=card.getAnimations()[0];
          window.testFlip=a;
          const {delay,duration}=a.effect.getTiming();
          return [delay,duration];
        });
        assert.deepEqual(result,[sixth?1000:0,850]);
        if(sixth){
          await p.waitForFunction(()=>window.testFlip.currentTime>=530);
          assert.equal(await p.locator(".sixthPending .lastDeck").count(),1);
          assert.equal(await p.locator(".reveal .picture:visible,.reveal small:visible,.actionBox:visible,.eventReceipt:visible").count(),0);
          const elapsed=await p.evaluate(()=>new Promise(resolve=>{
            const check=()=>document.querySelector(".lastDeck")?requestAnimationFrame(check):resolve(window.testFlip.currentTime);
            check();
          }));
          assert.ok(elapsed>=995 && elapsed<1350,elapsed);
          console.log(name,"deck released at",Math.round(elapsed),"ms");
        }
        await p.waitForFunction(()=>!document.querySelector(".moving,.sixthPending"));
        assert.match(await p.locator(".reveal").innerText(),name==="survive"?/heal/i:/normal/i);
        await p.screenshot({path:dir+"/"+name+"-open.png"});
        console.log(name,"flip",result[1]);
      }
      assert.deepEqual(errors,[]);
      return;
    }
    if (process.argv.includes("guard")) {
      p.setDefaultTimeout(8500);
      const tap = (key) => p.locator('[data-action="' + key + '"]:visible').first().tap();
      for (const [width,height,mode] of [[844,390,"Cinematic"],[667,375,"Cinematic"],[1366,768,"Standard"],[667,375,"Reduced Motion"]]) {
        await p.setViewportSize({width,height});
        await p.evaluate(mode=>{qaMode(mode);qaGuard()},mode);
        await tap("hand:private-0");
        assert.equal(await p.locator(".draftGuard").count(),1);
        const faces=()=>p.locator(".arena:not(.liveScene) .duelist").evaluateAll(nodes=>nodes.map(n=>n.dataset.expression));
        assert.deepEqual(await faces(),["pressure","attack"]);
        await p.evaluate(()=>{
          const arena=document.querySelector(".arena");
          window.contact=null;
          const trace=new MutationObserver(()=>{
            if(arena.dataset.beat!=="contact")return;
            const a=arena.querySelector(".attacking").getBoundingClientRect();
            const t=arena.querySelector(".targeted").getBoundingClientRect();
            window.contact={dx:Math.abs(a.x+a.width/2-t.x-t.width/2),gap:t.top-a.bottom,shield:!!arena.querySelector(".guardBarrier"),cards:arena.querySelectorAll(".guardFace").length};
            trace.disconnect();
          });
          trace.observe(arena,{attributes:true,attributeFilter:["data-beat"]});
        });
        await tap("advance");
        if(mode!=="Reduced Motion"){
          await p.waitForFunction(()=>document.querySelector('[data-beat="lock"]'));
          // An accidental second tap on Confirm must not dismiss the block.
          await p.locator('[data-action="advance"]').first().dispatchEvent("click");
          assert.ok(await p.evaluate(()=>qaState()[1]),"Confirm guard was able to skip its own animation");
          await p.waitForFunction(()=>window.contact);
          const clash=await p.evaluate(()=>window.contact);
          assert.ok(clash.shield && clash.cards===1 && clash.dx<4 && clash.gap<width*.035,JSON.stringify(clash));
        }
        await p.waitForFunction(()=>document.querySelector('[data-beat="result"] .guardFace'));
        assert.deepEqual(await faces(),["confident","pressure"]);
        const score=await p.locator(".sceneScore").innerText();
        assert.match(score,/BLOCKED/i);
        assert.match(score,/5,000 SHORT/i);
        assert.equal(await p.locator(".guardBarrier").count(),1);
        await p.screenshot({path:dir+"/guard-"+width+"-"+mode+".png"});
        await p.waitForSelector(".guardFace",{state:"detached"});
        console.log(width,mode,"guard confirmed, verdict, departure",await p.evaluate(()=>window.contact));
      }
      assert.deepEqual(errors,[]);
      return;
    }
    if (process.argv.includes("approval")) {
      const start = new Date("2026-12-16T09:00:00Z");
      await p.clock.install({ time: start });
      await p.clock.pauseAt(new Date(+start + 10000));
      const shots = before
        ? {
            block: [1050],
            tie: [1070],
            buff: [690],
            paid: [660],
            ride: [370],
            finish: [540],
          }
        : {
            hit: [1050, 1260, 1850],
            block: [750, 2030, 2250, 3010],
            tie: [450, 3200],
            buff: [2300],
            paid: [980, 1480, 2730],
            ride: [1560],
            finish: [600, 1150, 1810],
          };
      for (const [name, samples] of Object.entries(shots)) {
        await p.evaluate((n) => qaStart(n), name);
        await p.clock.runFor(360);
        await p.waitForTimeout(200);
        await p.evaluate(() => window.qaPlay());
        let last = 0;
        for (const ms of samples) {
          await p.clock.runFor(ms - last);
          last = ms;
          await p.evaluate((ms) => {
            for (const a of document.getAnimations())
              if (a.effect?.target.matches(".glassSpray i")) {
                a.currentTime = 130;
                a.pause();
              } else if (a.effect?.target.matches(".revealCard")) {
                a.currentTime = ms;
                a.pause();
              }
          }, ms);
          if (name==="finish") await p.clock.runFor(17);
          const phase = await p.evaluate(
            () => document.querySelector("[data-beat]")?.dataset.beat,
          );
          if(name==="tie"&&ms===3200){
            assert.equal(phase,"result");
            assert.match(await p.locator(".middle").innerText(),/Equal Power/i);
          }
          if(name==="buff")assert.equal(await p.locator(".powerBeat").count(),3);
          if(name==="paid"&&ms===1480)assert.equal(await p.locator('.cardFlight[data-motion="flip"]').count(),3);
          if(name==="block"&&ms===3010)assert.equal(phase,"result");

          await p.screenshot({
            path:
              dir +
              (before ? "/before-" : "/after-") +
              name +
              "-" +
              ms +
              "ms.png",
          });
          console.log(name, ms, phase);
        }
      }
      assert.deepEqual(errors, []);
      return;
    }
    if (process.argv.includes("modes")) {
      p.setDefaultTimeout(13000);
      const start = async (mode, manual = false, n = "block") =>
        p.evaluate(
          ([m, t, n]) => {
            qaMode(m, t);
            qaStart(n);
            window.trace = [];
            window.ob?.disconnect();
            window.ob = new MutationObserver(() => {
              const beat = document.querySelector("[data-beat]")?.dataset.beat;
              if (beat && trace.at(-1) !== beat) trace.push(beat);
            });
            ob.observe(document.querySelector("#app"), {
              subtree: true,
              attributes: true,
              attributeFilter: ["data-beat"],
            });
            qaPlay();
          },
          [mode, manual, n],
        );
      for (const [width, height] of [
        [667, 375],
        [844, 390],
        [1366, 768],
      ]) {
        await p.setViewportSize({ width, height });
        await p.evaluate(() => {
          qaMode("Cinematic");
          qaStart("crowd");
        });
        const hands = p.locator(".handStrip .handCard");
        assert.ok((await hands.count()) >= 16);
        await hands.last().scrollIntoViewIfNeeded();
        await p.locator(".matchGear").tap();
        await p.waitForSelector("text=Match Options");
        await p.keyboard.press("Escape");
        await start("Learning", true);
        await p.waitForSelector('[data-beat="lock"]');
        await p.locator(".sceneNext").tap();
        await p.waitForSelector('[data-beat="shield"]');
        await p.waitForTimeout(510);
        assert.equal(await p.locator('[data-beat="shield"]').count(), 1);
        await p.screenshot({ path: dir + "/learning-" + width + ".png" });
        console.log("Crowded hand, settings and Learning step", width);
        await start("Quick");
        await p.waitForFunction(() => trace.includes("result"));
        await p.waitForSelector("[data-beat]", { state: "detached" });
        assert.equal(await p.locator("[data-beat]").count(), 0);
      }
      await start("Standard");
      await p.waitForFunction(() => trace.includes("result"));
      assert.deepEqual(await p.evaluate(() => trace.slice(0, 5)), [
        "lock",
        "count",
        "strike",
        "contact",
        "result",
      ]);
      console.log("Standard passed");
      await start("Cinematic");
      await p.waitForSelector('[data-beat="lock"]');
      const box = await p.locator(".sceneNext").boundingBox();
      await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await p.mouse.down();
      await p.waitForFunction(() =>
        document.querySelector(".sceneNext")?.textContent.includes("Fast"),
      );
      await p.waitForSelector("[data-beat]", {
        state: "detached",
        timeout: 2800,
      });
      await p.mouse.up();
      console.log("Hold and release");
      await p.emulateMedia({ reducedMotion: "reduce" });
      await start("Cinematic");
      await p.waitForFunction(() => trace.includes("result"));
      assert.equal(await p.locator(".reaction").count(), 0);
      await p.screenshot({ path: dir + "/os-reduced.png" });
      await p.emulateMedia({ reducedMotion: "no-preference" });
      await start("Learning", true, "paid");
      await p.waitForSelector('[data-beat="focus"]');
      for (let i = 0; i < 3; i++) await p.locator(".sceneNext").tap();
      await p.locator(".inspectSkill").tap();
      await p.waitForSelector(".dialog .inspect");
      console.log("OS motion override and source inspection");
      await start("Cinematic", false, "finish");
      await p.waitForSelector(".reveal");
      const t = await p.evaluate(() => performance.now());
      await p.waitForTimeout(1700);
      const dt = await p.evaluate(
        (start) => Math.round(performance.now() - start),
        t,
      );
      await p.screenshot({ path: dir + "/actual-sixth-" + dt + "ms.png" });
      console.log("Sixth reveal", dt, await p.locator(".reveal").innerText());
      assert.deepEqual(errors, []);
      return;
    }
    if (process.argv.includes("flows")) {
      p.setDefaultTimeout(14000);
      const act = (k) =>
        p
          .locator('[data-action="' + k + '"]:visible')
          .first()
          .tap();
      await p.evaluate(() => qaLesson());
      await act("hand:lessonShield");
      assert.equal(await p.locator("[data-beat]").count(), 0);
      await act("zone:Guardians");
      await act("removeGuard:0");
      assert.equal(await p.locator("[data-beat]").count(), 0);
      await act("hand:lessonShield");
      await act("advance");
      await p.waitForFunction(() => qaState()[2] && !qaState()[1]);
      console.log(
        "Training edits, AI auto checks, lesson complete",
        await p.evaluate(() => qaState()),
      );
      await p.evaluate(() => qaReplay());
      assert.equal(await p.locator("[data-beat]").count(), 0);
      await act("player");
      await p.waitForSelector('[data-beat="result"]');
      await p.evaluate(() => qaJump());
      assert.equal(await p.locator("[data-beat]").count(), 0);
      console.log(
        "Replay finished and manual seek silent",
        await p.evaluate(() => qaState()),
      );
      await p.evaluate(() => {
        qaStart("block");
        qaPlay();
      });
      await p.waitForSelector('[data-beat="result"]');
      await act("finishScene");
      assert.equal((await p.evaluate(() => qaState()))[1], false);
      await p.waitForSelector('.turn:has-text("Guard")');
      console.log(
        "Verdict skip, AI resumed",
        await p.evaluate(() => qaState()),
      );
      await p.evaluate(() => {
        qaStart("block");
        qaPlay();
      });
      await p.waitForSelector("[data-beat]");
      await p.keyboard.press("Escape");
      await p.waitForSelector("text=Match Options");
      assert.equal(await p.locator("[data-beat]").count(), 0);
      console.log("Escape during animation passed");
      await p.evaluate(() => qaIgnite());
      await p.waitForSelector('[data-beat="source"]');
      await p.waitForSelector('[data-beat="cost"]');
      assert.equal(
        await p.locator('.cardFlight[data-motion="flip"]').count(),
        3,
      );
      await p.waitForSelector('[data-beat="power"]');
      assert.equal(await p.locator(".powerBeat").count(), 1);
      await p.waitForSelector("[data-beat]", { state: "detached" });
      assert.equal(
        await p.locator('.cardFlight[data-motion="flip"]').count(),
        0,
      );
      console.log("ACT, 3 flips, Power and no duplicate cost flights passed");
      await p.evaluate(() => {
        qaStart("block", 0.5);
        qaPlay();
      });
      await p.waitForSelector('[data-beat="lock"]');
      await p.evaluate(() => {
        Object.defineProperty(document, "hidden", {
          value: true,
          configurable: true,
        });
        document.dispatchEvent(new Event("visibilitychange"));
        delete document.hidden;
      });
      assert.equal(await p.locator("[data-beat]").count(), 0);
      console.log("Simulated hidden tab released");
      await p.evaluate(() => {
        qaStart("buff", 1.5);
        qaPlay();
      });
      await p.waitForSelector('[data-beat="power"]');
      assert.equal(await p.locator(".powerBeat").count(), 3);
      console.log("1.5x grouped recipients passed");
      assert.deepEqual(errors, []);
      return;
    }
    for (const [width, height, speed, reduced] of before
      ? [[844, 390, 1, false]]
      : [
          [844, 390, 1, false],
          [667, 375, 2, false],
          [1366, 768, 1, true],
        ]) {
      await p.setViewportSize({ width, height });
      for (const name of ["block", "paid", "ride"]) {
        const tag = (before ? "before" : "final") + "-" + width + "-" + name;
        await p.evaluate(
          ([n, s, r]) => window.qaStart(n, s, r),
          [name, speed, reduced],
        );
        await p.waitForTimeout(350);
        await p.evaluate(async () => {
          await document.fonts.ready;
          window.trace = [];
          window.t0 = performance.now();
          let last;
          window.mo = new MutationObserver(() => {
            const beat =
              document.querySelector("[data-beat]")?.dataset.beat ?? "idle";
            if (beat !== last) {
              last = beat;
              trace.push([beat, Math.round(performance.now() - t0)]);
            }
          });
          mo.observe(document.querySelector("#app"), {
            subtree: true,
            childList: true,
            attributes: true,
            attributeFilter: ["data-beat"],
          });
          window.qaPlay();
        });
        const target = before
          ? 250
          : name === "paid"
            ? 2650
            : name === "ride"
              ? 1400
              : 2900;
        await p.waitForTimeout(
          reduced
            ? name === "buff"
              ? 285
              : name === "tie"
                ? 315
                : 150
            : target / speed,
        );
        const time = await p.evaluate(() => Math.round(performance.now() - t0));
        await p.screenshot({ path: dir + "/" + tag + "-" + time + "ms.png" });
        await p.waitForTimeout(
          before ? 150 : Math.max(1250, (5450 - target) / speed),
        );
        const res = await p.evaluate(() => {
          mo.disconnect();
          return trace;
        });
        console.log(tag, JSON.stringify(res));
        if(name==="block"){
          assert.ok(res.some(([beat])=>beat==="result"));
          if(!reduced)assert.ok(res.some(([beat])=>beat==="reaction"));
        }
      }
    }
    assert.deepEqual(errors, []);
  } finally {
    await b?.close();
    await server.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
