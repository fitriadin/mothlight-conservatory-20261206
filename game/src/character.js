// character.js — Wren, the junior keeper: her figure and her walk across the floor.

export function wrenSVG() {
  return `<svg viewBox="0 0 100 160" aria-hidden="true">
    <g class="bob">
      <path class="leg-l" d="M44 96 L40 138 L48 138 L50 100Z" fill="#4a3b5e"/>
      <path class="leg-r" d="M54 96 L58 138 L66 138 L60 100Z" fill="#3d3050"/>
      <ellipse cx="43" cy="141" rx="8" ry="4" fill="#2c1f16"/>
      <ellipse cx="63" cy="141" rx="8" ry="4" fill="#2c1f16"/>
      <path d="M34 52 Q52 42 68 52 L64 100 L38 100Z" fill="#3f7d8c"/>
      <path d="M34 52 Q52 42 68 52 L66 66 Q51 58 36 66Z" fill="#356b78"/>
      <path d="M38 58 Q26 76 30 94" stroke="#3f7d8c" stroke-width="9" fill="none" stroke-linecap="round"/>
      <path d="M64 58 Q76 74 72 92" stroke="#3f7d8c" stroke-width="9" fill="none" stroke-linecap="round"/>
      <circle cx="30" cy="96" r="5" fill="#f2c49b"/>
      <circle cx="72" cy="94" r="5" fill="#f2c49b"/>
      <rect x="42" y="84" width="20" height="14" rx="3" fill="#b8543f"/>
      <circle cx="51" cy="30" r="17" fill="#f2c49b"/>
      <path d="M33 30 Q31 10 51 9 Q71 10 69 30 Q65 16 51 15 Q37 16 33 30Z" fill="#5a3a2c"/>
      <circle cx="51" cy="8" r="7" fill="#5a3a2c"/>
      <circle cx="44" cy="30" r="2" fill="#2c1f16"/>
      <circle cx="58" cy="30" r="2" fill="#2c1f16"/>
      <path d="M46 39 Q51 43 56 39" stroke="#a85f3d" stroke-width="2" fill="none" stroke-linecap="round"/>
      <path d="M40 46 Q51 52 62 46 L60 56 Q51 60 42 56Z" fill="#f2c14e"/>
    </g>
  </svg>`;
}

let walkTimer = null;

export function placeWren(xPct, yPct) {
  const el = document.getElementById("wren");
  el.style.left = `${xPct}%`;
  el.style.top = `${yPct}%`;
}

export function walkWrenTo(xPct, yPct) {
  const el = document.getElementById("wren");
  el.classList.add("walking");
  placeWren(xPct, yPct);
  clearTimeout(walkTimer);
  walkTimer = setTimeout(() => el.classList.remove("walking"), 470);
  return new Promise((resolve) => setTimeout(resolve, 300));
}
