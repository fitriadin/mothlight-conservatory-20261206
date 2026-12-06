// dialogue.js — spoken lines with a typewriter, and Bram, who remembers what you did.

import { state, give, has } from "./state.js";
import { portraitSVG } from "./render.js";

let typeTimer = null;
let instantText = false;
let lineQueue = [];

export function setInstantText(v) { instantText = v; }

export function say(who, text) {
  lineQueue = [{ who, text }];
  showNext();
}

export function sayQueue(lines) {
  lineQueue = lines.slice();
  showNext();
}

function showNext() {
  const item = lineQueue.shift();
  if (!item) return;
  const speakerEl = document.getElementById("speaker");
  const lineEl = document.getElementById("line");
  const portraitEl = document.getElementById("portrait");
  const btn = document.getElementById("continue-btn");
  speakerEl.textContent = item.who === "bram" ? "Bram" : "Wren";
  speakerEl.className = item.who === "bram" ? "bram" : "";
  portraitEl.innerHTML = portraitSVG(item.who);
  btn.hidden = lineQueue.length === 0;
  clearInterval(typeTimer);
  if (instantText) {
    lineEl.textContent = item.text;
    return;
  }
  lineEl.textContent = "";
  let i = 0;
  typeTimer = setInterval(() => {
    i += 2;
    lineEl.textContent = item.text.slice(0, i);
    if (i >= item.text.length) clearInterval(typeTimer);
  }, 14);
}

export function continueDialogue() {
  if (lineQueue.length) showNext();
}

export function hintLine() {
  const f = state.flags;
  if (f.won) return "She bloomed. Nothing left but to enjoy the moths.";
  if (!f.pumpOn) {
    if (!f.wheelFitted && !has("wheel")) return "The pump's wheel is missing. Bram stores spares with the compost sacks in the Potting Shed.";
    if (has("wheel") && !f.wheelFitted) return "Fit the valve wheel onto the pump shaft, in the Pump Nook.";
    if (f.wheelFitted && !f.wheelTight) return "The wheel wobbles loose. Tighten its bolts with the brass wrench from the workbench.";
    return "Everything is mended — switch the pump on.";
  }
  if (!f.orchidWatered) {
    if (!has("can") && !has("canFull")) return "Fetch the watering can from the Potting Shed.";
    if (has("can")) return "Fill the can at the fountain — it runs again now — then water the orchid.";
    return "Pour the fountain water over the orchid's roots.";
  }
  if (!f.ventOpen) {
    if (!has("crank") && !has("crankOiled")) return "The roof vent needs its crank handle. Try the workbench drawer.";
    if (has("crank")) return "That crank is rusty. Oil it — there is an oil can on the pump-room shelf. Use the oil on the crank in your satchel.";
    return "Take the oiled crank up to the Roof Terrace winch.";
  }
  if (!f.lanternLit) {
    if (!has("matches")) return "Ask Bram in the Hall. He always carries matches, and he owes you a favour now.";
    return "Light the terrace lantern with the matches. The moths will do the rest.";
  }
  return "Watch the moths.";
}

export function talkToBram() {
  const f = state.flags;
  if (!f.metBram) {
    f.metBram = true;
    sayQueue([
      { who: "bram", text: "Evening, Wren. Storm took the pump, the vent, and half my temper. But the Moon Orchid — tonight is her night, if we can manage it." },
      { who: "wren", text: "Water, moonlight, and moths. I'll see to all three, Bram." },
      { who: "bram", text: "Start with the pump, east door. Its wheel's gone missing — check my compost sacks in the shed, west door." },
    ]);
    return;
  }
  if (f.won) {
    say("bram", "Look at her. Thirty years I've kept this glass, and she never bloomed like that. Well done, keeper.");
    return;
  }
  if (f.orchidWatered && !f.bramGaveMatches) {
    f.bramGaveMatches = true;
    give("matches");
    sayQueue([
      { who: "bram", text: "You got her watered — I can smell the wet soil from here. Good work." },
      { who: "bram", text: "Here, take my matches. Light the terrace lantern once the vent is open, and the moths will find her." },
      { who: "wren", text: "Thank you, Bram. Nearly there." },
    ]);
    return "refresh";
  }
  if (f.pumpOn && !f.orchidWatered) {
    say("bram", "Hear that? The fountain's singing again. Fill your can there and give the orchid a proper drink.");
    return;
  }
  if (f.ventOpen && !f.lanternLit) {
    say("bram", "Moonlight's pouring in. Now the lantern, up on the terrace — the moths follow a kind light.");
    return;
  }
  if (f.wheelTight && !f.pumpOn) {
    say("bram", "Wheel's tight? Then throw the pump switch, keeper. Let's hear her hum.");
    return;
  }
  say("bram", "Pump first, Wren: wheel from the sacks, wrench from my bench. The orchid can wait a little — but only a little.");
}
