// state.js — one mutable game state: room, satchel, puzzle flags and counters.

export function freshState() {
  return {
    room: "hall",
    inventory: [],
    selected: null,
    flags: {
      tookWrench: false,
      tookCrank: false,
      tookCan: false,
      searchedSacks: false,
      tookOil: false,
      wheelFitted: false,
      wheelTight: false,
      pumpOn: false,
      orchidWatered: false,
      crankOiled: false,
      ventOpen: false,
      lanternLit: false,
      bramGaveMatches: false,
      metBram: false,
      won: false,
    },
    clicks: 0,
    startedAt: Date.now(),
  };
}

export const state = freshState();

export function resetState() {
  Object.assign(state, freshState());
}

export function has(itemId) {
  return state.inventory.includes(itemId);
}

export function give(itemId) {
  if (!has(itemId)) state.inventory.push(itemId);
}

export function take(itemId) {
  state.inventory = state.inventory.filter((id) => id !== itemId);
  if (state.selected === itemId) state.selected = null;
}

export function replaceItem(fromId, toId) {
  const i = state.inventory.indexOf(fromId);
  if (i >= 0) state.inventory[i] = toId;
  else give(toId);
  if (state.selected === fromId) state.selected = toId;
}

export function currentGoal() {
  const f = state.flags;
  if (f.won) return "The Moon Orchid blooms. The evening is yours.";
  if (!f.pumpOn) return "Restore the water: mend the pump in the Pump Nook.";
  if (!f.orchidWatered) return "Water the Moon Orchid in the Hall.";
  if (!f.ventOpen) return "Open the roof vent so moonlight reaches the orchid.";
  if (!f.lanternLit) return "Light the terrace lantern to call the night moths.";
  return "Watch the moths find the orchid…";
}
