// Horizontal touch gestures in the iOS manner. Vertical scrolling stays with the browser (touch-action: pan-y),
// a drag only counts once it is clearly sideways, and every gesture has a visible button that does the same.
// Mouse pointers are ignored: on a desktop the buttons are the way in.

const settled = 8; // px of movement before deciding between scroll and swipe
const buzz = () => navigator.vibrate?.(8);

// Follow the drag, block the click a drag would otherwise produce, and report the outcome.
function track(element, {move, end}) {
  let start = null;
  let horizontal = null;
  let dragged = false;
  element.style.touchAction = 'pan-y';
  element.addEventListener('pointerdown', event => {
    if (event.pointerType === 'mouse' || !event.isPrimary) return;
    start = {x: event.clientX, y: event.clientY, id: event.pointerId};
    horizontal = null;
    dragged = false;
  });
  element.addEventListener('pointermove', event => {
    if (!start || event.pointerId !== start.id) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (horizontal === null) {
      if (Math.hypot(dx, dy) < settled) return;
      horizontal = Math.abs(dx) > Math.abs(dy);
      if (!horizontal) { start = null; return; }
      try { element.setPointerCapture(event.pointerId); } catch {}
      dragged = true;
    }
    move(dx);
  });
  const finish = event => {
    if (!start || event.pointerId !== start.id) return;
    if (horizontal) end(event.clientX - start.x, event.type === 'pointercancel');
    start = null;
  };
  element.addEventListener('pointerup', finish);
  element.addEventListener('pointercancel', finish);
  element.addEventListener('click', event => {
    if (!dragged) return;
    dragged = false;
    event.stopPropagation();
    event.preventDefault();
  }, true);
}

// Going one level deeper slides the new content in from the right; going back, from the left.
// direction 0 only fades, for switching tabs. Nothing moves when the visitor asks for reduced motion.
const still = matchMedia('(prefers-reduced-motion: reduce)');
export function slideIn(element, direction) {
  if (still.matches || !element.animate) return;
  element.animate([
    {transform: `translateX(${direction * 28}px)`, opacity: direction ? 0.4 : 0},
    {transform: 'none', opacity: 1}
  ], {duration: direction ? 260 : 180, easing: 'cubic-bezier(.22,1,.36,1)'});
}

// Page through content: it moves with the finger, and past the threshold onPage(+1 next, -1 previous) runs.
export function swipePager(element, onPage, threshold = 60) {
  track(element, {
    move(dx) {
      element.style.transition = 'none';
      element.style.transform = `translateX(${dx}px)`;
      element.style.opacity = String(Math.max(0.4, 1 - Math.abs(dx) / 400));
    },
    end(dx, cancelled) {
      element.style.transition = '';
      element.style.transform = '';
      element.style.opacity = '';
      if (!cancelled && Math.abs(dx) > threshold) { buzz(); onPage(dx < 0 ? 1 : -1); }
    }
  });
}

// Swipe a list row left to reveal its actions, like Mail and Reminders. One row is open at a time;
// tapping anywhere else closes it.
let openRow = null;
const closeOpen = () => { openRow?.close(); openRow = null; };
document.addEventListener('pointerdown', event => {
  if (openRow && !openRow.element.contains(event.target)) closeOpen();
}, true);

export function swipeActions(element, body, actionsWidth, onToggle = () => {}) {
  let base = 0;
  const place = (x, animate) => {
    body.style.transition = animate ? '' : 'none';
    body.style.transform = x ? `translateX(${x}px)` : '';
  };
  const row = {
    element,
    close() { base = 0; place(0, true); element.classList.remove('swiped'); onToggle(false); }
  };
  track(body, {
    move(dx) {
      if (openRow && openRow !== row) closeOpen();
      // Resist past the actions, as iOS lists do.
      const x = Math.min(0, base + dx);
      place(x < -actionsWidth ? -actionsWidth + (x + actionsWidth) / 3 : x, false);
    },
    end(dx, cancelled) {
      const open = !cancelled && base + dx < -actionsWidth / 2;
      base = open ? -actionsWidth : 0;
      place(base, true);
      element.classList.toggle('swiped', open);
      onToggle(open);
      if (open) { buzz(); openRow = row; } else if (openRow === row) openRow = null;
    }
  });
  // A tap on an open row closes it instead of opening the stop.
  body.addEventListener('click', event => {
    if (base === 0) return;
    event.stopPropagation();
    event.preventDefault();
    closeOpen();
  }, true);
}
