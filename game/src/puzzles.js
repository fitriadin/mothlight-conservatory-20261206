// puzzles.js — what every hotspot and satchel item does, including the wrong tries.

import { state, has, give, take, replaceItem } from "./state.js";
import { say, sayQueue, talkToBram } from "./dialogue.js";
import { playPickup, playNope, playWater, playPump, playCreak, playWin } from "./audio.js";
import { ITEMS } from "./world.js";

function nope(text) {
  playNope();
  say("wren", text);
}

export function combineItems(a, b, hooks) {
  const pair = [a, b].sort().join("+");
  if (pair === "crank+oil") {
    replaceItem("crank", "crankOiled");
    take("oil");
    state.flags.crankOiled = true;
    playPickup();
    say("wren", "A few drops on the teeth, a slow turn… the crank moves sweetly now. The winch will like this.");
    hooks.refresh();
    return true;
  }
  nope(`The ${ITEMS[a].name.toLowerCase()} and the ${ITEMS[b].name.toLowerCase()} have nothing to say to each other.`);
  return false;
}

export function useItemOn(itemId, hotspotId, hooks) {
  const f = state.flags;
  const key = `${itemId}->${hotspotId}`;

  switch (key) {
    case "wheel->pump":
      if (f.wheelFitted) return nope("The wheel is already on the shaft.");
      f.wheelFitted = true;
      take("wheel");
      playPickup();
      say("wren", "The wheel slides onto the shaft — but it wobbles. Its bolts want a wrench.");
      return hooks.refresh();
    case "wrench->pump":
      if (!f.wheelFitted) return nope("Nothing to tighten — the pump shaft is bare. It needs its wheel first.");
      if (f.wheelTight) return nope("Already snug. The pump is ready to run.");
      f.wheelTight = true;
      playPump();
      say("wren", "Bolt by bolt, snug and true. Now — switch her on.");
      return hooks.refresh();
    case "can->fountain":
      if (!f.pumpOn) return nope("The fountain is dry as bone. No water until the pump runs.");
      replaceItem("can", "canFull");
      playWater();
      say("wren", "Full to the brim. The orchid is waiting.");
      return hooks.refresh();
    case "canFull->orchid":
      f.orchidWatered = true;
      replaceItem("canFull", "can");
      playWater();
      sayQueue([
        { who: "wren", text: "Drink deep, little moon. There — the soil darkens, and the bud already looks less afraid." },
        { who: "wren", text: "Now she needs moonlight. The roof vent, up on the terrace." },
      ]);
      return hooks.refresh();
    case "can->orchid":
      return nope("The can is empty. The orchid needs real water — from the fountain, once the pump runs.");
    case "crank->winch":
      return nope("The rusty crank screeches and refuses to turn. It needs oil before it will work the winch.");
    case "crankOiled->winch":
      if (f.ventOpen) return nope("The vent already stands open to the moon.");
      f.ventOpen = true;
      take("crankOiled");
      playCreak();
      sayQueue([
        { who: "wren", text: "Turn… turn… there! The vent sighs open." },
        { who: "wren", text: "Moonlight is falling straight onto the orchid now. All that is missing is the moths." },
      ]);
      return hooks.refresh();
    case "matches->lantern":
      if (!f.ventOpen) return nope("Not yet — light it before the vent opens and the moths will batter the glass. Vent first.");
      f.lanternLit = true;
      take("matches");
      playPickup();
      sayQueue([
        { who: "wren", text: "There you are, little sun. Come on, moths — follow the light down." },
        { who: "wren", text: "They're coming… they're drifting through the vent, silver as dust…" },
      ]);
      hooks.refresh();
      return setTimeout(() => winGame(hooks), 1600);
    case "oil->winch":
      return nope("Oil alone won't turn the winch. The crank handle does that — oil the crank itself.");
    case "wrench->winch":
      return nope("The winch wants its crank handle, not a wrench.");
    case "wheel->orchid":
    case "wrench->orchid":
    case "matches->orchid":
      return nope("Absolutely not. The orchid has survived a storm tonight; she does not need that.");
    default:
      return nope(`That won't help here. The ${ITEMS[itemId].name.toLowerCase()} stays in the satchel.`);
  }
}

function winGame(hooks) {
  state.flags.won = true;
  playWin();
  hooks.refresh();
  hooks.win();
}

export function handleHotspot(hotspotId, hooks) {
  const f = state.flags;
  switch (hotspotId) {
    case "orchid":
      if (f.won) return say("wren", "She glows like a small moon of her own. The moths are still dancing.");
      if (has("canFull")) return useItemOn("canFull", "orchid", hooks);
      if (f.orchidWatered && !f.ventOpen) return say("wren", "Watered and waiting. She needs the moon — the vent above her is still shut.");
      if (f.orchidWatered && f.ventOpen) return say("wren", "Moonlight on her petals. Now the moths — the terrace lantern will call them.");
      return say("wren", "The Moon Orchid. Her soil is cracked and dry — the storm drank the fountain and left her thirsty.");
    case "fountain":
      if (has("can")) return useItemOn("can", "fountain", hooks);
      if (f.pumpOn) return say("wren", "The fountain sings again, clear and cold. Perfect orchid water.");
      return say("wren", "Dry stone and a sad drip. The pump in the east nook feeds this fountain.");
    case "bench":
      if (!f.tookWrench) {
        f.tookWrench = true;
        give("wrench");
        playPickup();
        say("wren", "Bram's brass wrench. He won't mind — the pump bolts are exactly its size.");
        return hooks.refresh();
      }
      return say("wren", "Seed trays, twine, and Bram's half-finished sandwich. The drawer below might hold more.");
    case "drawer":
      if (!f.tookCrank) {
        f.tookCrank = true;
        give("crank");
        playPickup();
        say("wren", "The roof-vent crank handle! Rusty as an old gate, though. It will need oil.");
        return hooks.refresh();
      }
      return say("wren", "Just spare labels and a pencil stub now.");
    case "bram": {
      const r = talkToBram();
      if (r === "refresh") hooks.refresh();
      return;
    }
    case "sacks":
      if (!f.searchedSacks) {
        f.searchedSacks = true;
        give("wheel");
        playPickup();
        say("wren", "Behind the compost sacks — the pump's red valve wheel! Bram, you old squirrel.");
        return hooks.refresh();
      }
      return say("wren", "Compost, bark chips, and one very surprised woodlouse.");
    case "can-spot":
      if (!f.tookCan) {
        f.tookCan = true;
        give("can");
        playPickup();
        say("wren", "The watering can. Empty, but the fountain can fix that — once the pump runs.");
        return hooks.refresh();
      }
      return say("wren", "The can's hook is empty. I have the can itself.");
    case "pots":
      return say("wren", "Tomato seedlings, all leaning toward the window like they're listening for the storm to leave.");
    case "window":
      return say("wren", "The rain has stopped. The city below is washing itself in lamplight.");
    case "pump":
      if (f.pumpOn) return say("wren", "She hums a low, contented note. The fountain upstairs is flowing.");
      if (f.wheelTight) {
        f.pumpOn = true;
        playPump();
        sayQueue([
          { who: "wren", text: "Switch on… come on, old girl…" },
          { who: "wren", text: "There! Pipes singing, gauge climbing. The fountain will be running in the Hall." },
        ]);
        return hooks.refresh();
      }
      if (f.wheelFitted) return say("wren", "The wheel is on but loose. Tighten its bolts with the brass wrench, then switch her on.");
      if (has("wheel")) return useItemOn("wheel", "pump", hooks);
      return say("wren", "The pump shaft is bare — its valve wheel is missing. Bram stores spares with the compost sacks.");
    case "oil-spot":
      if (!f.tookOil) {
        f.tookOil = true;
        give("oil");
        playPickup();
        say("wren", "The pump-room oil can. Just the thing for a rusty crank.");
        return hooks.refresh();
      }
      return say("wren", "Bottles of feed and a tin of screws. Nothing else I need.");
    case "pipes":
      return say("wren", f.pumpOn ? "Warm, humming, alive. The water is on its way up." : "Cold and silent. These pipes carry fountain water — when the pump lets them.");
    case "gauge":
      return say("wren", f.pumpOn ? "The needle sits happily in the green. Pressure's good." : "The needle rests at zero, sulking.");
    case "winch":
      if (f.ventOpen) return say("wren", "The vent stands open. Moonlight pours through like slow silver.");
      if (has("crankOiled")) return useItemOn("crankOiled", "winch", hooks);
      if (has("crank")) return useItemOn("crank", "winch", hooks);
      return say("wren", "The roof-vent winch. It turns with a crank handle — there should be one in the Hall.");
    case "lantern":
      if (f.lanternLit) return say("wren", "The lantern glows warm, and the moths circle it like tiny moons.");
      if (has("matches")) return useItemOn("matches", "lantern", hooks);
      return say("wren", "An unlit lantern. I need matches — Bram always carries some.");
    case "telescope":
      return say("wren", "Through the brass telescope: the moon, huge and kind. She's ready when we are.");
    case "rail":
      return say("wren", "The whole city below, wet roofs shining. Our little glasshouse floats above it all.");
    default:
      return say("wren", "Nothing to do there.");
  }
}

export function hotspotDone(hotspotId) {
  const f = state.flags;
  const done = {
    bench: f.tookWrench, drawer: f.tookCrank, sacks: f.searchedSacks,
    "can-spot": f.tookCan, "oil-spot": f.tookOil, pump: f.pumpOn,
    orchid: f.orchidWatered, fountain: f.pumpOn, winch: f.ventOpen, lantern: f.lanternLit,
  };
  return Boolean(done[hotspotId]);
}
