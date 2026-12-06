// input.js — keyboard focus travel and the floating cursor label.

export function focusables() {
  return [...document.querySelectorAll(".hotspot, .slot:not(.empty), #top-actions button, #continue-btn:not([hidden])")]
    .filter((el) => el.offsetParent !== null || el === document.activeElement);
}

export function moveFocus(dir) {
  const els = focusables();
  if (!els.length) return;
  const i = els.indexOf(document.activeElement);
  const next = i === -1 ? els[0] : els[(i + dir + els.length) % els.length];
  next.focus();
}

export function installKeyboard(hooks) {
  document.addEventListener("keydown", (e) => {
    if (e.key === "ArrowRight" || e.key === "ArrowDown") { e.preventDefault(); moveFocus(1); }
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp") { e.preventDefault(); moveFocus(-1); }
    else if (e.key === "Escape") { hooks.escape(); }
    else if (e.key === "h" || e.key === "H") { hooks.hint(); }
    else if (e.key === "m" || e.key === "M") { hooks.toggleSound(); }
    else if (/^[1-8]$/.test(e.key)) { hooks.pickSlot(Number(e.key) - 1); }
  });
}

export function installCursorLabel(wrap, labelFor) {
  const label = document.getElementById("cursor-label");
  wrap.addEventListener("mousemove", (e) => {
    const r = wrap.getBoundingClientRect();
    label.style.left = `${e.clientX - r.left}px`;
    label.style.top = `${e.clientY - r.top}px`;
    const text = labelFor(e.target);
    label.textContent = text || "";
    label.style.opacity = text ? "1" : "0";
  });
  wrap.addEventListener("mouseleave", () => { label.style.opacity = "0"; });
}
