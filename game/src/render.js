// render.js — paints every room as a layered SVG scene and draws the satchel icons.

import { ITEMS, ROOMS } from "./world.js";
import { state } from "./state.js";

const DEFS = `
<defs>
  <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#2b1e4a"/><stop offset=".55" stop-color="#4a2c5e"/>
    <stop offset=".82" stop-color="#8a4a6b"/><stop offset="1" stop-color="#c97b5e"/>
  </linearGradient>
  <linearGradient id="glass" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#bfe6ff" stop-opacity=".20"/>
    <stop offset=".5" stop-color="#ffffff" stop-opacity=".05"/>
    <stop offset="1" stop-color="#9fd4ff" stop-opacity=".14"/>
  </linearGradient>
  <linearGradient id="floor" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#5a4030"/><stop offset="1" stop-color="#33231c"/>
  </linearGradient>
  <linearGradient id="leaf" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#4e9a5f"/><stop offset="1" stop-color="#25603c"/>
  </linearGradient>
  <linearGradient id="leaf2" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#7fc46a"/><stop offset="1" stop-color="#35784a"/>
  </linearGradient>
  <radialGradient id="lampGlow" cx=".5" cy=".5" r=".5">
    <stop offset="0" stop-color="#ffd97a" stop-opacity=".85"/>
    <stop offset=".4" stop-color="#ffb84e" stop-opacity=".35"/>
    <stop offset="1" stop-color="#ffb84e" stop-opacity="0"/>
  </radialGradient>
  <radialGradient id="moonGlow" cx=".5" cy=".5" r=".5">
    <stop offset="0" stop-color="#fdf6d8"/><stop offset=".7" stop-color="#f4e7b8"/>
    <stop offset="1" stop-color="#f4e7b8" stop-opacity="0"/>
  </radialGradient>
  <linearGradient id="shaft" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#fdf3c4" stop-opacity=".55"/>
    <stop offset="1" stop-color="#fdf3c4" stop-opacity=".05"/>
  </linearGradient>
  <linearGradient id="copper" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#d98a5a"/><stop offset=".5" stop-color="#b05f36"/><stop offset="1" stop-color="#7e3f22"/>
  </linearGradient>
  <linearGradient id="brass" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#f2c14e"/><stop offset="1" stop-color="#b07f22"/>
  </linearGradient>
</defs>`;

function skyline() {
  let s = `<g opacity=".55" fill="#1d1430">`;
  const hs = [150, 210, 120, 260, 170, 230, 140, 190, 250, 160, 200, 130, 220, 180];
  hs.forEach((h, i) => { s += `<rect x="${i * 96 - 10}" y="${330 - h}" width="86" height="${h}"/>`; });
  s += `</g><g fill="#ffd97a" opacity=".8">`;
  for (let i = 0; i < 46; i++) {
    const x = (i * 137) % 1260 + 8, y = 190 + ((i * 61) % 120);
    s += `<rect x="${x}" y="${y}" width="5" height="7" opacity="${.4 + (i % 5) * .12}"/>`;
  }
  return s + `</g>`;
}

function stars() {
  let s = `<g fill="#fff7d6">`;
  for (let i = 0; i < 40; i++) {
    const x = (i * 173) % 1270 + 5, y = (i * 47) % 150 + 8;
    s += `<circle class="sparkle" cx="${x}" cy="${y}" r="${1 + (i % 3) * .7}" style="animation-delay:${(i % 7) * .3}s"/>`;
  }
  return s + `</g>`;
}

function plant(x, y, s, tone = "leaf") {
  return `<g transform="translate(${x} ${y}) scale(${s})">
    <path d="M0 0 C -26 -34 -34 -64 -30 -96 C -12 -70 -4 -40 0 0Z" fill="url(#${tone})"/>
    <path d="M0 0 C 4 -44 14 -78 34 -104 C 36 -66 22 -30 0 0Z" fill="url(#${tone})"/>
    <path d="M0 0 C -6 -52 -2 -92 10 -128 C 22 -88 16 -42 0 0Z" fill="url(#${tone})" opacity=".9"/>
    <path d="M0 0 C -20 -26 -44 -40 -66 -44 C -44 -18 -22 -6 0 0Z" fill="url(#${tone})" opacity=".8"/>
    <path d="M0 0 C 22 -22 44 -30 62 -30 C 44 -10 20 -2 0 0Z" fill="url(#${tone})" opacity=".8"/>
  </g>`;
}

function pot(x, y, s) {
  return `<g transform="translate(${x} ${y}) scale(${s})">
    <path d="M-26 0 L26 0 L19 34 L-19 34Z" fill="#a85f3d"/><rect x="-30" y="-8" width="60" height="10" rx="3" fill="#c1734a"/>
  </g>`;
}

function orchidArt() {
  const f = state.flags;
  let bloom = "";
  if (f.won) {
    bloom = `<g>
      ${[0, 60, 120, 180, 240, 300].map((a) => `<ellipse cx="640" cy="252" rx="15" ry="34" fill="#f6e8ff" stroke="#c9a6e8" transform="rotate(${a} 640 278)"/>`).join("")}
      <circle cx="640" cy="278" r="13" fill="#f2c14e"/>
      <circle cx="640" cy="278" r="46" fill="url(#lampGlow)"/>
    </g>`;
  } else if (f.orchidWatered) {
    bloom = `<g><circle cx="640" cy="262" r="34" fill="url(#lampGlow)" opacity=".7"/>
      <ellipse cx="640" cy="262" rx="16" ry="30" fill="#e9d4ff" stroke="#b98fd9" stroke-width="2.5"/>
      <path d="M640 234 q8 -16 18 -22" stroke="#b98fd9" fill="none" stroke-width="3.5"/>
      <ellipse cx="634" cy="252" rx="5" ry="12" fill="#f6e8ff"/></g>`;
  } else {
    bloom = `<g><circle cx="640" cy="266" r="26" fill="url(#lampGlow)" opacity=".45"/>
      <ellipse cx="640" cy="266" rx="13" ry="23" fill="#b9c4a8" stroke="#7d8a6e" stroke-width="2.5"/>
      <path d="M640 246 q6 -12 14 -17" stroke="#7d8a6e" fill="none" stroke-width="3.5"/>
      <ellipse cx="635" cy="258" rx="4" ry="9" fill="#d8e2c8"/></g>`;
  }
  return `<g>
    <ellipse cx="640" cy="452" rx="150" ry="20" fill="#000" opacity=".28"/>
    <path d="M560 450 L720 450 L700 372 L580 372Z" fill="#7a4a30"/>
    <rect x="548" y="358" width="184" height="20" rx="6" fill="#96603c"/>
    <ellipse cx="640" cy="362" rx="80" ry="9" fill="${f.orchidWatered ? "#4a3220" : "#8a7355"}"/>
    <path d="M640 362 C 636 330 638 306 640 288" stroke="#35784a" stroke-width="7" fill="none"/>
    ${plant(596, 362, .62, "leaf2")}${plant(688, 362, .55, "leaf")}
    ${bloom}
    ${f.ventOpen ? `<polygon points="612,120 668,120 700,360 580,360" fill="url(#shaft)"/>` : ""}
  </g>`;
}

function fountainArt() {
  const on = state.flags.pumpOn;
  return `<g>
    <ellipse cx="282" cy="452" rx="110" ry="16" fill="#000" opacity=".28"/>
    <path d="M196 448 L368 448 L348 398 L216 398Z" fill="#5d6b7a"/>
    <ellipse cx="282" cy="398" rx="66" ry="11" fill="${on ? "#7fd4e8" : "#3d4a58"}"/>
    <rect x="272" y="330" width="20" height="70" fill="#6d7d8c"/>
    <path d="M240 336 Q282 312 324 336 L312 352 L252 352Z" fill="#7d8fa0"/>
    <circle cx="282" cy="318" r="11" fill="url(#brass)"/>
    ${on ? `<path class="water-flow" d="M282 330 C 262 356 252 374 250 394 M282 330 C 302 356 312 374 314 394 M282 330 L282 392" stroke="#bfefff" stroke-width="4" fill="none" stroke-dasharray="7 5" stroke-linecap="round"/>
      <circle cx="250" cy="392" r="4" fill="#dff6ff"/><circle cx="314" cy="392" r="4" fill="#dff6ff"/>` :
      `<path d="M282 330 q3 10 0 18" stroke="#5d6b7a" stroke-width="4" fill="none"/>`}
  </g>`;
}

function benchArt() {
  const f = state.flags;
  return `<g>
    <ellipse cx="985" cy="452" rx="150" ry="16" fill="#000" opacity=".28"/>
    <rect x="872" y="368" width="226" height="18" rx="4" fill="#8a5f3c"/>
    <rect x="884" y="386" width="16" height="62" fill="#6e4a2e"/><rect x="1070" y="386" width="16" height="62" fill="#6e4a2e"/>
    <rect x="896" y="392" width="150" height="40" rx="4" fill="#7a5233"/>
    <circle cx="971" cy="412" r="6" fill="url(#brass)"/>
    ${f.tookCrank ? `<rect x="906" y="400" width="130" height="24" rx="3" fill="#2e1f16"/>` : ""}
    <circle cx="1052" cy="330" r="52" fill="url(#lampGlow)"/>
    <path d="M1052 368 L1052 330" stroke="#4a3520" stroke-width="6"/>
    <path d="M1032 332 L1072 332 L1062 306 L1042 306Z" fill="#f2c14e"/>
    ${f.tookWrench ? "" : `<g transform="translate(930 356) rotate(-18)"><rect x="-4" y="-26" width="9" height="34" rx="4" fill="url(#brass)"/><path d="M-12 -34 a13 13 0 1 1 10 16 l-6 -7z" fill="url(#brass)"/></g>`}
    <rect x="880" y="344" width="34" height="24" rx="3" fill="#b8543f"/><rect x="918" y="350" width="28" height="18" rx="3" fill="#3f7d8c"/>
  </g>`;
}

function bramArt() {
  return `<g transform="translate(806 452)">
    <ellipse cx="0" cy="2" rx="34" ry="7" fill="#000" opacity=".3"/>
    <path d="M-16 -86 L16 -86 L20 0 L6 0 L2 -44 L-4 0 L-20 0Z" fill="#4a3b2c"/>
    <path d="M-22 -140 Q0 -152 22 -140 L18 -84 L-18 -84Z" fill="#5d7a4a"/>
    <path d="M-20 -132 Q-36 -104 -30 -80" stroke="#5d7a4a" stroke-width="11" fill="none" stroke-linecap="round"/>
    <path d="M20 -132 Q34 -110 30 -88" stroke="#5d7a4a" stroke-width="11" fill="none" stroke-linecap="round"/>
    <circle cx="0" cy="-158" r="19" fill="#e8b98a"/>
    <path d="M-19 -166 Q0 -188 19 -166 L19 -160 Q0 -172 -19 -160Z" fill="#d8d2c4"/>
    <path d="M-10 -146 Q0 -136 10 -146 L8 -132 Q0 -126 -8 -132Z" fill="#d8d2c4"/>
    <rect x="-24" y="-184" width="48" height="9" rx="4" fill="#7a5233"/>
    <path d="M-15 -184 Q0 -198 15 -184Z" fill="#96603c"/>
  </g>`;
}

function hallScene() {
  const f = state.flags;
  return `<svg viewBox="0 0 1280 560" preserveAspectRatio="xMidYMid slice" role="img" aria-label="The conservatory hall under a glass dome at dusk">
  ${DEFS}
  <rect width="1280" height="560" fill="url(#sky)"/>
  ${stars()}
  <circle cx="640" cy="108" r="86" fill="url(#moonGlow)"/>
  <circle cx="640" cy="108" r="34" fill="#fdf6d8"/>
  ${skyline()}
  <path d="M60 560 L60 300 Q640 -60 1220 300 L1220 560Z" fill="url(#glass)"/>
  <g stroke="#cfe9ff" stroke-width="3" opacity=".5" fill="none">
    <path d="M60 300 Q640 -60 1220 300"/><path d="M200 560 L260 210 Q640 20 1020 210 L1080 560"/>
    <path d="M640 52 L640 560"/><path d="M60 420 Q640 240 1220 420"/>
  </g>
  ${f.ventOpen ? `<path d="M612 96 L668 96 L700 300 L580 300Z" fill="#fdf3c4" opacity=".18"/>
    <rect x="606" y="86" width="68" height="12" rx="4" fill="#8a6db0" transform="rotate(-14 640 92)"/>` :
    `<rect x="606" y="86" width="68" height="12" rx="4" fill="#8a6db0"/>`}
  <rect y="448" width="1280" height="112" fill="url(#floor)"/>
  <g stroke="#241812" stroke-width="3" opacity=".6"><path d="M0 476 H1280M0 506 H1280M0 536 H1280"/></g>
  ${pot(120, 448, 1)}${plant(120, 448, 1.05)}
  ${pot(452, 452, .9)}${plant(452, 452, .9, "leaf2")}
  ${pot(1168, 448, 1)}${plant(1168, 448, 1.1)}
  ${pot(828, 452, .8)}${plant(828, 452, .75, "leaf2")}
  <g><rect x="18" y="300" width="86" height="150" rx="8" fill="#4a3520"/><rect x="30" y="316" width="62" height="58" rx="5" fill="#ffd97a" opacity=".75"/><circle cx="92" cy="380" r="6" fill="url(#brass)"/></g>
  <g><rect x="1176" y="300" width="86" height="150" rx="8" fill="#4a3520"/><rect x="1188" y="316" width="62" height="58" rx="5" fill="#7fd4c1" opacity=".55"/><circle cx="1190" cy="380" r="6" fill="url(#brass)"/></g>
  ${fountainArt()}
  ${orchidArt()}
  ${benchArt()}
  ${bramArt()}
  ${f.lanternLit && !f.won ? moths(640, 300) : ""}
  ${f.won ? moths(640, 270) : ""}
  </svg>`;
}

function moths(cx, cy) {
  let s = `<g>`;
  for (let i = 0; i < 7; i++) {
    const x = cx + Math.cos(i * 1.1) * (46 + i * 9), y = cy + Math.sin(i * 1.7) * 30 - i * 4;
    s += `<g class="moth" transform="translate(${x.toFixed(0)} ${y.toFixed(0)})" style="animation-delay:${i * .4}s">
      <ellipse cx="-7" cy="0" rx="8" ry="5" fill="#f6e8ff" opacity=".9" transform="rotate(-24)"/>
      <ellipse cx="7" cy="0" rx="8" ry="5" fill="#f6e8ff" opacity=".9" transform="rotate(24)"/>
      <ellipse cx="0" cy="1" rx="2.6" ry="5" fill="#8a6db0"/></g>`;
  }
  return s + `</g>`;
}

function shedScene() {
  const f = state.flags;
  return `<svg viewBox="0 0 1280 560" preserveAspectRatio="xMidYMid slice" role="img" aria-label="The potting shed with sacks, pots and a window">
  ${DEFS}
  <rect width="1280" height="560" fill="#3d2c22"/>
  <g stroke="#2c1f16" stroke-width="4"><path d="M0 90 H1280M0 180 H1280M0 270 H1280M0 360 H1280"/></g>
  <rect x="470" y="70" width="300" height="190" rx="10" fill="url(#sky)"/>
  <circle cx="690" cy="120" r="22" fill="#fdf6d8"/>
  <rect x="470" y="70" width="300" height="190" rx="10" fill="none" stroke="#6e4a2e" stroke-width="10"/>
  <path d="M620 70 V260M470 165 H770" stroke="#6e4a2e" stroke-width="8"/>
  <circle cx="620" cy="165" r="150" fill="url(#lampGlow)" opacity=".5"/>
  <rect y="448" width="1280" height="112" fill="url(#floor)"/>
  <g>
    <path d="M300 448 Q270 380 320 356 Q380 336 420 372 Q450 404 430 448Z" fill="#8a7355"/>
    <path d="M420 448 Q404 392 448 372 Q500 356 530 392 Q548 420 536 448Z" fill="#77603f"/>
    <path d="M352 448 Q344 404 380 390 Q420 380 438 408 Q448 428 442 448Z" fill="#9a8260"/>
    ${f.searchedSacks ? `<ellipse cx="400" cy="404" rx="46" ry="14" fill="#2e2114"/>` : ""}
  </g>
  <g>
    <rect x="640" y="380" width="220" height="14" fill="#8a5f3c"/>
    ${f.tookCan ? "" : `<g transform="translate(712 372)"><path d="M-24 8 L24 8 L17 34 L-17 34Z" fill="#3f7d8c"/><path d="M24 12 L48 -8 L54 -2 L30 20Z" fill="#356b78"/><path d="M-24 12 Q-44 4 -38 -14" stroke="#356b78" stroke-width="7" fill="none"/><path d="M-14 8 Q0 -10 14 8" stroke="#356b78" stroke-width="6" fill="none"/></g>`}
    ${pot(806, 378, .8)}${plant(806, 378, .55, "leaf2")}
  </g>
  <g>
    <rect x="900" y="300" width="260" height="12" fill="#8a5f3c"/>
    ${pot(946, 298, .9)}${plant(946, 298, .8)}${pot(1030, 298, .9)}${plant(1030, 298, .95, "leaf2")}${pot(1114, 298, .9)}${plant(1114, 298, .7)}
    <rect x="900" y="392" width="260" height="12" fill="#8a5f3c"/>
    ${pot(960, 390, .8)}${plant(960, 390, .6, "leaf2")}${pot(1064, 390, .8)}${plant(1064, 390, .75)}
  </g>
  <g><rect x="1160" y="300" width="90" height="150" rx="8" fill="#4a3520"/><rect x="1172" y="316" width="66" height="58" rx="5" fill="#ffd97a" opacity=".7"/><circle cx="1174" cy="380" r="6" fill="url(#brass)"/></g>
  <g transform="translate(180 448)"><rect x="-8" y="-120" width="16" height="120" rx="6" fill="#8a5f3c"/><path d="M-26 -120 L26 -120 L14 -86 L-14 -86Z" fill="#b0b8c0"/></g>
  </svg>`;
}

function pumpScene() {
  const f = state.flags;
  const wheel = f.wheelFitted
    ? `<g transform="translate(614 300)"><circle r="34" fill="none" stroke="#c0392b" stroke-width="10"/>
       <path d="M-34 0 H34M0 -34 V34M-24 -24 L24 24M24 -24 L-24 24" stroke="#c0392b" stroke-width="7"/>
       <circle r="9" fill="#7e241a"/>${f.wheelTight ? "" : `<circle r="42" fill="none" stroke="#ffd97a" stroke-width="3" stroke-dasharray="6 6"/>`}</g>`
    : `<g transform="translate(614 300)"><circle r="10" fill="#5d6b7a"/><path d="M-16 -16 L16 16M16 -16 L-16 16" stroke="#3d4a58" stroke-width="5"/></g>`;
  return `<svg viewBox="0 0 1280 560" preserveAspectRatio="xMidYMid slice" role="img" aria-label="The pump nook with copper pipes and the great pump">
  ${DEFS}
  <rect width="1280" height="560" fill="#2c2438"/>
  <g fill="#241c30"><rect x="0" y="0" width="1280" height="70"/><rect x="0" y="70" width="180" height="380"/><rect x="1100" y="70" width="180" height="380"/></g>
  <g stroke="#1a1424" stroke-width="3"><path d="M0 140 H180M0 230 H180M0 320 H180M1100 140 H1280M1100 230 H1280M1100 320 H1280"/></g>
  <circle cx="640" cy="120" r="120" fill="url(#lampGlow)" opacity=".55"/>
  <rect y="448" width="1280" height="112" fill="#241a20"/>
  <g>
    <path d="M300 448 V190 Q300 150 340 150 H520" fill="none" stroke="url(#copper)" stroke-width="26"/>
    <path d="M980 448 V210 Q980 170 940 170 H760" fill="none" stroke="url(#copper)" stroke-width="22"/>
    <circle cx="300" cy="300" r="20" fill="#7e3f22"/><circle cx="980" cy="320" r="17" fill="#7e3f22"/>
  </g>
  <g>
    <ellipse cx="614" cy="452" rx="170" ry="17" fill="#000" opacity=".35"/>
    <rect x="500" y="404" width="228" height="46" rx="8" fill="#3d4a58"/>
    <path d="M530 404 L530 330 Q530 292 574 292 L654 292 Q698 292 698 330 L698 404Z" fill="#54687c"/>
    <rect x="556" y="252" width="116" height="46" rx="10" fill="#6d8299"/>
    <path d="M614 252 V404" stroke="#3d4a58" stroke-width="8"/>
    ${wheel}
    ${f.pumpOn ? `<circle cx="614" cy="330" r="58" fill="url(#lampGlow)" opacity=".5"/>
      <path class="water-flow" d="M300 430 V200 M980 430 V220" stroke="#bfefff" stroke-width="5" stroke-dasharray="8 6" fill="none"/>` : ""}
  </g>
  <g transform="translate(794 196)">
    <circle r="34" fill="#f4ead8"/><circle r="34" fill="none" stroke="url(#brass)" stroke-width="7"/>
    <path d="M0 0 L${f.pumpOn ? "16 -18" : "-20 -8"}" stroke="#c0392b" stroke-width="5" stroke-linecap="round"/>
    <circle r="5" fill="#333"/>
  </g>
  <g>
    <rect x="880" y="262" width="220" height="12" fill="#6e4a2e"/>
    ${f.tookOil ? "" : `<g transform="translate(948 252)"><path d="M-18 10 L18 10 L12 34 L-12 34Z" fill="#b8543f"/><path d="M6 10 L26 -16" stroke="#8c3a28" stroke-width="6" stroke-linecap="round"/><path d="M-18 14 Q-32 8 -28 -6" stroke="#8c3a28" stroke-width="6" fill="none"/></g>`}
    <rect x="1010" y="226" width="30" height="36" rx="4" fill="#3f7d8c"/><rect x="1048" y="234" width="24" height="28" rx="4" fill="#b07f22"/>
  </g>
  <g><rect x="18" y="300" width="86" height="150" rx="8" fill="#4a3520"/><rect x="30" y="316" width="62" height="58" rx="5" fill="#ffd97a" opacity=".7"/><circle cx="92" cy="380" r="6" fill="url(#brass)"/></g>
  <circle cx="640" cy="96" r="14" fill="#ffd97a"/><path d="M640 0 V82" stroke="#111" stroke-width="4"/>
  </svg>`;
}

function terraceScene() {
  const f = state.flags;
  return `<svg viewBox="0 0 1280 560" preserveAspectRatio="xMidYMid slice" role="img" aria-label="The roof terrace under the moon">
  ${DEFS}
  <rect width="1280" height="560" fill="url(#sky)"/>
  ${stars()}
  <circle cx="980" cy="96" r="96" fill="url(#moonGlow)"/>
  <circle cx="980" cy="96" r="38" fill="#fdf6d8"/>
  ${skyline()}
  <path d="M120 560 L300 380 Q640 300 980 380 L1160 560Z" fill="url(#glass)"/>
  <g stroke="#cfe9ff" stroke-width="3" opacity=".45" fill="none"><path d="M300 380 Q640 300 980 380M640 340 V560"/></g>
  ${f.ventOpen ? `<rect x="600" y="330" width="80" height="12" rx="4" fill="#8a6db0" transform="rotate(-18 640 336)"/>` :
    `<rect x="600" y="330" width="80" height="12" rx="4" fill="#8a6db0"/>`}
  <rect y="448" width="1280" height="112" fill="#3a2c3e"/>
  <g stroke="#241a2c" stroke-width="4"><path d="M0 448 H1280M120 448 V560M360 448 V560M600 448 V560M840 448 V560M1080 448 V560"/></g>
  <g>
    <rect x="60" y="392" width="1160" height="10" fill="#6d548c"/>
    ${Array.from({ length: 15 }, (_, i) => `<rect x="${84 + i * 80}" y="402" width="7" height="46" fill="#54406e"/>`).join("")}
  </g>
  <g transform="translate(384 448)">
    <ellipse cx="0" cy="2" rx="60" ry="9" fill="#000" opacity=".3"/>
    <rect x="-14" y="-120" width="28" height="120" fill="#54687c"/>
    <circle cx="0" cy="-128" r="26" fill="#6d8299"/>
    ${f.ventOpen ? `<g transform="translate(0 -128) rotate(50)"><rect x="-5" y="-44" width="10" height="46" rx="4" fill="url(#brass)"/><circle cx="0" cy="-48" r="8" fill="#8a5f3c"/></g>` :
      `<circle cx="0" cy="-128" r="10" fill="#3d4a58"/>`}
  </g>
  <g transform="translate(870 448)">
    <ellipse cx="0" cy="2" rx="44" ry="8" fill="#000" opacity=".3"/>
    <rect x="-6" y="-150" width="12" height="150" fill="#2c1f16"/>
    ${f.lanternLit ? `<circle cx="0" cy="-168" r="78" fill="url(#lampGlow)"/>` : ""}
    <rect x="-24" y="-196" width="48" height="56" rx="8" fill="${f.lanternLit ? "#ffd97a" : "#4a4038"}" stroke="#2c1f16" stroke-width="5"/>
    <path d="M-24 -196 Q0 -216 24 -196" fill="none" stroke="#2c1f16" stroke-width="5"/>
    ${f.lanternLit ? `<path d="M0 -188 q8 12 0 24 q-8 -12 0 -24" fill="#ff9a3d"/>` : ""}
  </g>
  <g transform="translate(1076 448)">
    <ellipse cx="0" cy="2" rx="52" ry="8" fill="#000" opacity=".3"/>
    <path d="M0 -60 L-34 0 M0 -60 L34 0 M0 -60 L0 0" stroke="#3d2c22" stroke-width="8"/>
    <g transform="translate(0 -78) rotate(-32)"><rect x="-16" y="-62" width="32" height="96" rx="12" fill="url(#brass)"/><rect x="-10" y="30" width="20" height="16" rx="4" fill="#8a5f3c"/></g>
  </g>
  ${f.lanternLit ? moths(870, 300) : ""}
  ${pot(180, 448, 1)}${plant(180, 448, .9)}
  ${pot(640, 452, .9)}${plant(640, 452, .8, "leaf2")}
  </svg>`;
}

export function sceneSVG(roomId) {
  if (roomId === "shed") return shedScene();
  if (roomId === "pump") return pumpScene();
  if (roomId === "terrace") return terraceScene();
  return hallScene();
}

export function itemIcon(itemId) {
  const icons = {
    wrench: `<svg viewBox="0 0 48 48"><g transform="translate(24 26) rotate(-24)"><rect x="-3" y="-8" width="7" height="24" rx="3" fill="url(#brass)"/><path d="M-10 -16 a11 11 0 1 1 8 13 l-5 -6z" fill="url(#brass)"/></g></svg>`,
    crank: `<svg viewBox="0 0 48 48"><circle cx="18" cy="30" r="7" fill="#8a6a4a"/><rect x="16" y="8" width="7" height="24" rx="3" fill="#9a7a55"/><circle cx="19" cy="7" r="6" fill="#7a5a3a"/><path d="M12 20 l4 3M24 14 l-4 3" stroke="#6e4a2e" stroke-width="2"/></svg>`,
    crankOiled: `<svg viewBox="0 0 48 48"><circle cx="18" cy="30" r="7" fill="url(#brass)"/><rect x="16" y="8" width="7" height="24" rx="3" fill="url(#brass)"/><circle cx="19" cy="7" r="6" fill="#8a5f3c"/><circle cx="30" cy="16" r="3" fill="#ffd97a"/><circle cx="34" cy="24" r="2" fill="#ffd97a"/></svg>`,
    can: `<svg viewBox="0 0 48 48"><path d="M12 20 L36 20 L31 40 L17 40Z" fill="#3f7d8c"/><path d="M36 24 L46 12 L48 16 L39 28Z" fill="#356b78"/><path d="M12 24 Q2 18 6 8" stroke="#356b78" stroke-width="4" fill="none"/><path d="M17 20 Q24 10 31 20" stroke="#356b78" stroke-width="4" fill="none"/></svg>`,
    canFull: `<svg viewBox="0 0 48 48"><path d="M12 20 L36 20 L31 40 L17 40Z" fill="#3f7d8c"/><ellipse cx="24" cy="21" rx="11" ry="3" fill="#7fd4e8"/><path d="M36 24 L46 12 L48 16 L39 28Z" fill="#356b78"/><path d="M12 24 Q2 18 6 8" stroke="#356b78" stroke-width="4" fill="none"/><path d="M17 20 Q24 10 31 20" stroke="#356b78" stroke-width="4" fill="none"/><path d="M46 16 q2 5 0 8" stroke="#7fd4e8" stroke-width="2.5" fill="none"/></svg>`,
    wheel: `<svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="16" fill="none" stroke="#c0392b" stroke-width="6"/><path d="M8 24 H40M24 8 V40M13 13 L35 35M35 13 L13 35" stroke="#c0392b" stroke-width="4"/><circle cx="24" cy="24" r="5" fill="#7e241a"/></svg>`,
    oil: `<svg viewBox="0 0 48 48"><path d="M14 22 L34 22 L29 42 L19 42Z" fill="#b8543f"/><path d="M28 22 L42 6" stroke="#8c3a28" stroke-width="5" stroke-linecap="round"/><path d="M14 26 Q4 22 8 12" stroke="#8c3a28" stroke-width="4" fill="none"/><circle cx="42" cy="6" r="3" fill="#ffd97a"/></svg>`,
    matches: `<svg viewBox="0 0 48 48"><rect x="10" y="16" width="28" height="20" rx="3" fill="#7a5233"/><rect x="10" y="16" width="28" height="7" fill="#96603c"/><path d="M18 16 L22 6M26 16 L30 6" stroke="#e8c98a" stroke-width="3"/><circle cx="22" cy="5" r="3.4" fill="#c0392b"/><circle cx="30" cy="5" r="3.4" fill="#c0392b"/></svg>`,
  };
  return icons[itemId] || `<svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="12" fill="#8a6db0"/></svg>`;
}

export function portraitSVG(who) {
  if (who === "bram") {
    return `<svg viewBox="0 0 64 64"><rect width="64" height="64" fill="#4a3b5e"/><circle cx="32" cy="30" r="17" fill="#e8b98a"/><path d="M15 26 Q32 8 49 26 L49 21 Q32 12 15 21Z" fill="#d8d2c4"/><path d="M22 40 Q32 50 42 40 L40 52 Q32 57 24 52Z" fill="#d8d2c4"/><circle cx="25" cy="30" r="2.2" fill="#2c1f16"/><circle cx="39" cy="30" r="2.2" fill="#2c1f16"/><path d="M12 14 Q32 2 52 14 L52 19 Q32 10 12 19Z" fill="#96603c"/></svg>`;
  }
  return `<svg viewBox="0 0 64 64"><rect width="64" height="64" fill="#3a2a52"/><circle cx="32" cy="30" r="17" fill="#f2c49b"/><path d="M14 30 Q12 10 32 9 Q52 10 50 30 Q46 16 32 15 Q18 16 14 30Z" fill="#5a3a2c"/><circle cx="32" cy="9" r="7" fill="#5a3a2c"/><circle cx="25" cy="30" r="2.2" fill="#2c1f16"/><circle cx="39" cy="30" r="2.2" fill="#2c1f16"/><path d="M26 40 Q32 45 38 40" stroke="#a85f3d" stroke-width="2.4" fill="none" stroke-linecap="round"/><path d="M18 52 Q32 44 46 52 L46 64 L18 64Z" fill="#3f7d8c"/></svg>`;
}

export function winArtSVG() {
  return `<svg viewBox="0 0 220 170">${DEFS}
    <circle cx="110" cy="84" r="72" fill="url(#lampGlow)"/>
    ${[0, 45, 90, 135, 180, 225, 270, 315].map((a) => `<ellipse cx="110" cy="58" rx="13" ry="30" fill="#f6e8ff" stroke="#c9a6e8" transform="rotate(${a} 110 84)"/>`).join("")}
    <circle cx="110" cy="84" r="12" fill="#f2c14e"/>
    <path d="M110 96 C 108 120 108 136 110 152" stroke="#35784a" stroke-width="6" fill="none"/>
    ${moths(110, 60)}
  </svg>`;
}

export function roomName(roomId) {
  return ROOMS[roomId].name;
}

export function itemName(itemId) {
  return ITEMS[itemId].name;
}
