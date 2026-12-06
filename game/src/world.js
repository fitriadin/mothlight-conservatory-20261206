// world.js — the conservatory's rooms, hotspots and satchel items, as data.

export const ITEMS = {
  wrench:     { name: "Brass wrench",   blurb: "Heavy, warm from the bench lamp. Fits the pump bolts." },
  crank:      { name: "Crank handle",   blurb: "For the roof-vent winch. The teeth are rusty and stiff." },
  crankOiled: { name: "Oiled crank",    blurb: "The crank, oiled until it turns sweetly." },
  can:        { name: "Watering can",   blurb: "Empty. It rings hollow when you tap it." },
  canFull:    { name: "Full watering can", blurb: "Full of fountain water, sloshing gently." },
  wheel:      { name: "Valve wheel",    blurb: "A red valve wheel, smelling of sacking and soil." },
  oil:        { name: "Oil can",        blurb: "A pump-room oil can with a long, thin spout." },
  matches:    { name: "Matches",        blurb: "Bram's matches, dry in their tin." },
};

export const ROOMS = {
  hall: {
    name: "Conservatory Hall",
    wrenStart: { x: 30, y: 88 },
    hotspots: [
      { id: "orchid", label: "Moon Orchid", x: 50, y: 62, walkX: 44 },
      { id: "fountain", label: "Fountain", x: 22, y: 66, walkX: 26 },
      { id: "bench", label: "Workbench", x: 76, y: 60, walkX: 72 },
      { id: "drawer", label: "Bench drawer", x: 82, y: 74, walkX: 78 },
      { id: "bram", label: "Bram, head keeper", x: 63, y: 58, walkX: 60 },
      { id: "to-shed", label: "Door to the Potting Shed", x: 6, y: 56, walkX: 10, travel: "shed" },
      { id: "to-pump", label: "Door to the Pump Nook", x: 94, y: 56, walkX: 90, travel: "pump" },
      { id: "to-terrace", label: "Stairs to the Roof Terrace", x: 50, y: 26, walkX: 50, travel: "terrace" },
    ],
  },
  shed: {
    name: "Potting Shed",
    wrenStart: { x: 82, y: 88 },
    hotspots: [
      { id: "sacks", label: "Sacks of compost", x: 30, y: 66, walkX: 34 },
      { id: "can-spot", label: "Watering can", x: 56, y: 70, walkX: 54 },
      { id: "pots", label: "Seedling pots", x: 74, y: 58, walkX: 72 },
      { id: "window", label: "Shed window", x: 48, y: 32, walkX: 48 },
      { id: "to-hall", label: "Door to the Hall", x: 93, y: 56, walkX: 89, travel: "hall" },
    ],
  },
  pump: {
    name: "Pump Nook",
    wrenStart: { x: 14, y: 88 },
    hotspots: [
      { id: "pump", label: "The pump", x: 48, y: 60, walkX: 46 },
      { id: "oil-spot", label: "Oil can on the shelf", x: 74, y: 44, walkX: 72 },
      { id: "pipes", label: "Copper pipes", x: 24, y: 40, walkX: 26 },
      { id: "gauge", label: "Pressure gauge", x: 62, y: 34, walkX: 60 },
      { id: "to-hall", label: "Door to the Hall", x: 6, y: 56, walkX: 10, travel: "hall" },
    ],
  },
  terrace: {
    name: "Roof Terrace",
    wrenStart: { x: 50, y: 90 },
    hotspots: [
      { id: "winch", label: "Roof-vent winch", x: 30, y: 56, walkX: 33 },
      { id: "lantern", label: "Terrace lantern", x: 68, y: 48, walkX: 66 },
      { id: "telescope", label: "Brass telescope", x: 84, y: 62, walkX: 82 },
      { id: "rail", label: "Terrace rail", x: 50, y: 70, walkX: 50 },
      { id: "to-hall", label: "Stairs down to the Hall", x: 50, y: 92, walkX: 50, travel: "hall" },
    ],
  },
};

export const GOALS = [
  { flag: "pumpOn", text: "Restore the water: mend the pump in the Pump Nook." },
  { flag: "orchidWatered", text: "Water the Moon Orchid in the Hall." },
  { flag: "ventOpen", text: "Open the roof vent so moonlight reaches the orchid." },
  { flag: "lanternLit", text: "Light the terrace lantern to call the night moths." },
  { flag: "won", text: "The Moon Orchid blooms. The evening is yours." },
];
