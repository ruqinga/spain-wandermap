// System back (Android back gesture, the browser's back button, Safari's edge swipe) steps out of the
// app's own layers one at a time — dialog, bus stop, bus line, tab, search, selected place — before it
// leaves the page. The page keeps one history entry per open layer: levels() lists the open layers,
// bottom first, each as the function that closes it, and the history depth is kept equal to that count.
// address() gives the hash for what is showing (without '#', empty for the bare map), so a reload or a
// shared link opens the same place.

const key = 'wandermapDepth';

export function setupBack(levels, address = () => '') {
  let depth = history.state?.[key] || 0;
  let pending = 0; // history.go calls of our own whose popstate has not arrived yet
  let queued = false;

  function sync() {
    queued = false;
    if (pending) return; // the popstate handler syncs again once the traversal lands
    const want = levels().length;
    const hash = address();
    const url = hash ? '#' + hash : location.pathname + location.search;
    while (depth < want) history.pushState({[key]: ++depth}, '', url);
    if (want < depth) {
      pending++;
      history.go(want - depth);
      depth = want;
      return;
    }
    if (location.hash.slice(1) !== hash) history.replaceState(history.state, '', url);
  }
  const schedule = () => {
    if (queued) return;
    queued = true;
    setTimeout(sync, 0);
  };

  addEventListener('popstate', event => {
    const now = event.state?.[key] || 0;
    if (pending) {
      pending--;
      depth = now;
      schedule();
      return;
    }
    // Close the top layers until the page is as deep as the entry the visitor went back to.
    for (let list = levels(), guard = 8; list.length > now && guard--; list = levels()) list.at(-1)();
    depth = now;
    schedule();
  });

  // Layers open from clicks, keys, dialog closes and async loads; any of them may change the count.
  for (const type of ['click', 'keyup', 'change', 'close', 'submit']) document.addEventListener(type, schedule, true);
  new MutationObserver(schedule).observe(document.body,
    {subtree: true, attributes: true, attributeFilter: ['hidden', 'open', 'class']});

  // A home-screen app on iPhone has no back gesture of its own: a swipe in from the left edge goes back.
  if (navigator.standalone) {
    let start = null;
    addEventListener('touchstart', event => {
      const touch = event.touches[0];
      start = event.touches.length === 1 && touch.clientX < 24 ? {x: touch.clientX, y: touch.clientY} : null;
    }, {passive: true});
    addEventListener('touchend', event => {
      const touch = event.changedTouches[0];
      if (start && depth && touch.clientX - start.x > 80 && Math.abs(touch.clientY - start.y) < 60) history.back();
      start = null;
    }, {passive: true});
  }

  schedule();
  return schedule;
}
