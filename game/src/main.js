// main.js — boots the conservatory, wires rooms, hotspots, satchel and overlays together.

import { ROOMS, ITEMS } from "./world.js";
import { state, resetState, currentGoal } from "./state.js";
import { sceneSVG, itemIcon, winArtSVG, roomName, itemName } from "./render.js";
import { wrenSVG, placeWren, walkWrenTo } from "./character.js";
import { say, continueDialogue, hintLine, setInstantText } from "./dialogue.js";
import { handleHotspot, useItemOn, combineItems, hotspotDone } from "./puzzles.js";
import { installKeyboard, installCursorLabel } from "./input.js";
import { playClick, startAmbience, setSound, soundOn } from "./audio.js";

const sceneEl = document.getElementById("scene");
const hotspotsEl = document.getElementById("hotspots");
const inventoryEl = document.getElementById("inventory");
const goalEl = document.getElementById("goal-chip");
const noteEl = document.getElementById("selected-note");
let busy = false;

const ROOM_LINES = {
  hall: "The Hall smells of wet soil and warm glass. The orchid waits at its heart.",
  shed: "The Potting Shed: compost, seedlings, and Bram's famous clutter.",
  pump: "The Pump Nook hums with pipes. Or it should — the pump sits silent.",
  terrace: "The Roof Terrace. The moon is close enough to touch, almost.",
};

const hooks = {
  refresh: () => renderAll(false),
  win: () => showWin(),
};

function renderScene() {
  sceneEl.innerHTML = sceneSVG(state.room);
  document.getElementById("room-name").textContent = roomName(state.room);
  hotspotsEl.innerHTML = "";
  for (const hs of ROOMS[state.room].hotspots) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "hotspot" + (hotspotDone(hs.id) ? " done" : "");
    btn.style.left = `${hs.x}%`;
    btn.style.top = `${hs.y}%`;
    btn.dataset.hotspot = hs.id;
    btn.setAttribute("aria-label", hs.label);
    btn.innerHTML = `<span class="ring"></span><span class="dot"></span><span class="tag">${hs.label}</span>`;
    btn.addEventListener("click", () => activateHotspot(hs));
    hotspotsEl.appendChild(btn);
  }
  goalEl.innerHTML = `<strong>Tonight:</strong> ${currentGoal()}`;
}

function renderInventory() {
  inventoryEl.innerHTML = "";
  const slots = Math.max(4, state.inventory.length);
  for (let i = 0; i < slots; i++) {
    const itemId = state.inventory[i];
    const btn = document.createElement("button");
    btn.type = "button";
    if (!itemId) {
      btn.className = "slot empty";
      btn.disabled = true;
      btn.innerHTML = `<span class="slot-name">empty</span>`;
    } else {
      btn.className = "slot" + (state.selected === itemId ? " selected" : "");
      btn.dataset.item = itemId;
      btn.title = ITEMS[itemId].blurb;
      btn.setAttribute("aria-label", `${itemName(itemId)}. ${ITEMS[itemId].blurb}`);
      btn.innerHTML = `${itemIcon(itemId)}<span class="slot-name">${itemName(itemId)}</span>`;
      btn.addEventListener("click", () => pickItem(itemId));
    }
    inventoryEl.appendChild(btn);
  }
  noteEl.textContent = state.selected
    ? `Using: ${itemName(state.selected)} — now click a glowing spot, or another item to combine. Esc lets go.`
    : "Click a glowing spot to look and use. Click an item, then a spot, to use it there. Number keys pick items too.";
}

function renderAll(placeAtStart = true) {
  renderScene();
  renderInventory();
  if (placeAtStart) {
    const s = ROOMS[state.room].wrenStart;
    placeWren(s.x, s.y);
  }
}

function pickItem(itemId) {
  playClick();
  startAmbience();
  if (state.selected && state.selected !== itemId) {
    const a = state.selected;
    state.selected = null;
    combineItems(a, itemId, hooks);
    renderInventory();
    return;
  }
  state.selected = state.selected === itemId ? null : itemId;
  if (state.selected) say("wren", `${itemName(itemId)}. ${ITEMS[itemId].blurb}`);
  renderInventory();
}

async function activateHotspot(hs) {
  if (busy) return;
  busy = true;
  state.clicks++;
  playClick();
  startAmbience();
  await walkWrenTo(hs.walkX, 88);
  if (hs.travel) {
    state.room = hs.travel;
    state.selected = null;
    renderAll(true);
    say("wren", ROOM_LINES[state.room]);
  } else if (state.selected) {
    const itemId = state.selected;
    state.selected = null;
    useItemOn(itemId, hs.id, hooks);
    renderAll(false);
  } else {
    handleHotspot(hs.id, hooks);
    renderAll(false);
  }
  busy = false;
}

function showWin() {
  const secs = Math.round((Date.now() - state.startedAt) / 1000);
  document.getElementById("win-art").innerHTML = winArtSVG();
  document.getElementById("win-stats").textContent =
    `Bloomed in ${Math.floor(secs / 60)}m ${secs % 60}s, with ${state.clicks} clicks. Bram is already telling the seedlings about it.`;
  document.getElementById("win-overlay").hidden = false;
  document.getElementById("play-again-btn").focus();
}

function restart() {
  resetState();
  document.getElementById("win-overlay").hidden = true;
  renderAll(true);
  say("wren", "Dusk again. The orchid is thirsty, the vent is shut, and the moths are somewhere out there. Let's begin.");
}

function toggleSound() {
  setSound(!soundOn);
  const btn = document.getElementById("sound-btn");
  btn.textContent = soundOn ? "Sound on" : "Sound off";
  btn.setAttribute("aria-pressed", String(soundOn));
}

function labelFor(target) {
  const hsBtn = target.closest ? target.closest(".hotspot") : null;
  if (!hsBtn) return "";
  const hs = ROOMS[state.room].hotspots.find((h) => h.id === hsBtn.dataset.hotspot);
  if (!hs) return "";
  return state.selected ? `Use ${itemName(state.selected)} on ${hs.label}` : hs.label;
}

function applyShotMode(shot) {
  document.body.classList.add("shot-mode");
  setInstantText(true);
  document.getElementById("intro-overlay").hidden = true;
  const f = state.flags;
  if (shot === "cover") {
    state.inventory = ["wrench", "can"];
    f.tookWrench = true; f.tookCan = true; f.metBram = true;
    state.room = "hall";
    renderAll(false);
    placeWren(42, 88);
    say("bram", "The Moon Orchid blooms tonight, Wren — water, moonlight, and moths. Start with the pump, east door.");
  } else if (shot === "shed") {
    state.inventory = ["wrench", "can"];
    f.tookWrench = true; f.tookCan = true; f.searchedSacks = true;
    state.room = "shed";
    renderAll(false);
    placeWren(38, 88);
    say("wren", "Behind the compost sacks — the pump's red valve wheel! Bram, you old squirrel.");
  } else if (shot === "pump") {
    state.inventory = ["wrench", "oil"];
    f.tookWrench = true; f.tookOil = true; f.wheelFitted = true;
    state.room = "pump";
    renderAll(false);
    placeWren(44, 88);
    say("wren", "The wheel is on, but it wobbles. Bolt by bolt, then — snug and true.");
  } else if (shot === "terrace") {
    state.inventory = ["wrench", "can"];
    f.pumpOn = true; f.orchidWatered = true; f.ventOpen = true; f.lanternLit = true;
    state.room = "terrace";
    renderAll(false);
    placeWren(62, 88);
    say("wren", "There you are, little sun. Come on, moths — follow the light down to her.");
  } else if (shot === "win") {
    state.inventory = ["wrench", "can"];
    f.pumpOn = true; f.orchidWatered = true; f.ventOpen = true; f.lanternLit = true; f.won = true;
    state.room = "hall";
    renderAll(false);
    placeWren(42, 88);
    say("bram", "Look at her. Thirty years I've kept this glass, and she never bloomed like that. Well done, keeper.");
  }
}

function boot() {
  document.getElementById("wren").innerHTML = wrenSVG();
  const params = new URLSearchParams(location.search);
  const shot = params.get("shot");
  renderAll(true);
  if (shot) {
    applyShotMode(shot);
  } else {
    say("wren", "Dusk after the storm. Tonight the Moon Orchid can bloom — if I mend the water, open the vent, and call the moths.");
  }
  document.getElementById("start-btn").addEventListener("click", () => {
    document.getElementById("intro-overlay").hidden = true;
    startAmbience();
    playClick();
  });
  document.getElementById("continue-btn").addEventListener("click", continueDialogue);
  document.getElementById("hint-btn").addEventListener("click", () => say("wren", hintLine()));
  document.getElementById("sound-btn").addEventListener("click", toggleSound);
  document.getElementById("restart-btn").addEventListener("click", restart);
  document.getElementById("play-again-btn").addEventListener("click", restart);
  installKeyboard({
    escape: () => { state.selected = null; renderInventory(); },
    hint: () => say("wren", hintLine()),
    toggleSound,
    pickSlot: (i) => { const id = state.inventory[i]; if (id) pickItem(id); },
  });
  installCursorLabel(document.getElementById("scene-wrap"), labelFor);
}

boot();
