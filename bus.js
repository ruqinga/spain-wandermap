import {metres} from './walking.js';
import {destination, matchingStops, platformKey} from './bus-directions.js';
import {cityArea, createBusCatalog, provinceId} from './bus-catalog.js';
import {watchLiveArrivals} from './live-bus.js?v=load-5';
import {loadTimetable, nextDepartures} from './bus-times.js';
import {slideIn, swipeActions} from './gestures.js?v=load-5';

const operator = 'https://alicante.vectalia.es/';
const vectaliaBoard = 'https://qr.vectalia.es/';
const displayName = value => value === value.toLocaleUpperCase('es')
  ? value.toLocaleLowerCase('es').replace(/(^|[\s–-])([\p{L}])/gu,
    (_, prefix, letter) => prefix + letter.toLocaleUpperCase('es'))
  : value;
export const stopName = name => displayName(name.replace(/\bfront\b/gi, '')
  .trim().replace(/\s+/g, ' ').replace(/\s+,/g, ',').replace(/\s*([-–—])\s+/g, ' $1 '));
const matchText = value => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
// Search ignores accents, case, spaces and punctuation: "C-6", "c 6" and "C6" are the same.
const compact = value => matchText(value).replace(/[^\p{L}\p{N}]+/gu, '');
// Spanish and Chinese words for names the data spells in Valencian.
const aliases = [['aeropuerto', 'aeroport'], ['机场', 'aeroport'], ['alicante', 'alacant'], ['elche', 'elx'],
  ['estacion', 'estacio'], ['plaza', 'placa']];
function fuzzy(haystack, term) {
  const hay = compact(haystack);
  const words = matchText(term).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const variants = [words, ...aliases.filter(([from]) => words.some(word => word.includes(from)))
    .map(([from, to]) => words.map(word => word.replace(from, to)))];
  // The whole term as one run of letters, or every word somewhere, in any order. Single letters and digits only
  // count as part of the run, so "C 6" does not match every name containing a "c" and a "6".
  return variants.some(list => hay.includes(list.join('')) ||
    (list.length > 1 && list.every(word => word.length > 1 && hay.includes(word))));
}

export function setupBus({text, getMap, showBus, showMap, locate, showAllStops}) {
  const page = document.querySelector('#busPage');
  const list = document.querySelector('#busResults');
  const favorites = document.querySelector('#busFavorites');
  const favoriteRows = document.querySelector('#busFavoriteRows');
  const folderBar = document.querySelector('#busFolders');
  const searchBox = document.querySelector('#busSearchBox');
  const search = document.querySelector('#busSearch');
  const back = document.querySelector('#busBack');
  const clear = document.querySelector('#clearBus');
  const areaPicker = document.querySelector('#busArea');
  const heading = document.querySelector('#busHeading');
  const attribution = document.querySelector('#busSources');
  const content = page.querySelector('.bus-content');
  const catalog = createBusCatalog(updateMapStops);
  const {stops, liveId, lineAreas} = catalog;
  let loading = false;
  let loadError = false;
  let loadRevision = 0;
  let selected;
  let direction = 0;
  let popup;
  let highlighted;
  let selectedStop;
  let departuresTimer;
  let stopLive;
  let favoritesExpanded = false;
  let favoriteLive = [];
  let browse = 'lines';
  let nearbyPosition;
  let locating = false;
  let locationError;
  let stopLimit = 30;
  const savedKey = 'wandermap-bus-favorites';
  const scopeKey = 'wandermap-bus-area';
  // Folders and notes live beside the saved keys, so older saved lists keep working unchanged.
  const metaKey = 'wandermap-bus-favorite-meta';
  const saved = new Set();
  let meta = {folders: [], items: {}};
  let folderFilter = 'all';
  let refreshDetailFavorite = null; // redraws the favourite box on the open stop or line page
  let folderForm = null;
  let deletedFolder = null;
  let removedFavorite = null;
  let scope = cityArea.id;
  try {
    scope = localStorage.getItem(scopeKey) || cityArea.id;
    for (const key of JSON.parse(localStorage.getItem(savedKey)) || []) {
      if (typeof key === 'string') saved.add(key);
    }
    const stored = JSON.parse(localStorage.getItem(metaKey));
    if (stored && Array.isArray(stored.folders) && stored.items && typeof stored.items === 'object') {
      meta = {folders: stored.folders.filter(folder => typeof folder?.id === 'string' && typeof folder.name === 'string'),
        items: stored.items};
    }
  } catch {}
  const saveFavorites = () => { try { localStorage.setItem(savedKey, JSON.stringify([...saved])); } catch {} };
  const saveMeta = () => { try { localStorage.setItem(metaKey, JSON.stringify(meta)); } catch {} };
  const entryMeta = key => meta.items[key] || {};
  const folderOf = key => meta.folders.some(folder => folder.id === entryMeta(key).folder) ? entryMeta(key).folder : '';
  function setEntryMeta(key, patch) {
    const next = {...entryMeta(key), ...patch};
    if (!next.note) delete next.note;
    if (!next.folder) delete next.folder;
    if (Object.keys(next).length) meta.items[key] = next;
    else delete meta.items[key];
    saveMeta();
  }

  const platformId = id => matchingStops(id).find(stop => stops[stop]) || id;
  const stopFavorites = id => matchingStops(id).map(stop => 'stop:' + stop);
  const poleCode = id => catalog.board(id)?.code;
  const lineKey = line => lineAreas.get(line) === cityArea ? JSON.stringify(line.slice(0, 2)) :
    lineAreas.get(line).id + ':' + line[3];
  const areaName = area => area === cityArea ? text('busAreaCity') :
    area[document.documentElement.lang === 'es' ? 'es' : 'zh'];
  const labelDirection = (number, head) => '→ ' + displayName(destination(number, head));
  const timetable = id => loadTimetable(id, catalog.areaOfStop(id)?.timetable);
  const scheduledMembers = id => matchingStops(id).filter(stop =>
    !stop.startsWith('municipal:') && catalog.areaOfStop(stop));

  const boardURL = board => vectaliaBoard + encodeURIComponent(board.path) + '/consulta.aspx?p=' + encodeURIComponent(board.code);
  function vectaliaLink(board, label) {
    const link = document.createElement('a');
    link.className = 'bus-vectalia';
    link.href = boardURL(board);
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = label;
    return link;
  }

  // Folders and notes are kept under one key per favourite: a stop's platforms share it.
  const metaKeyOf = key => key.startsWith('stop:') ? 'stop:' + platformKey(key.slice(5)) : key;
  const isSavedKey = key => (key.startsWith('stop:') ? stopFavorites(key.slice(5)) : [key]).some(alias => saved.has(alias));

  // The star toggles: tapping a saved one removes it (and its folder), tapping again saves it and asks
  // which folder to file it in, with Unfiled chosen. Changing folder is unsave, then save again.
  function star(key, label) {
    const aliases = key.startsWith('stop:') ? stopFavorites(key.slice(5)) : [key];
    const isSaved = () => aliases.some(alias => saved.has(alias));
    const control = button('', () => {
      const adding = !isSaved();
      if (adding) saved.add(key);
      else {
        aliases.forEach(alias => saved.delete(alias));
        if (folderOf(metaKeyOf(key))) setEntryMeta(metaKeyOf(key), {folder: ''});
      }
      saveFavorites();
      if (!selected && !selectedStop) render();
      else { update(); refreshDetailFavorite?.(); }
      if (adding) chooseFolder(key, label);
    });
    const update = () => {
      const active = isSaved();
      control.setAttribute('aria-pressed', String(active));
      control.setAttribute('aria-label', text(active ? 'busUnsave' : 'busSave'));
    };
    control.className = 'bus-star';
    control.append(icon('star'));
    update();
    return control;
  }

  function openLine(line) {
    if (highlighted) clear.click();
    selected = line;
    direction = 0;
    fitLine(line[2][direction][2], true);
    page.scrollTop = 0;
    render();
    slideIn(content, 1);
    back.focus();
  }

  // Saved rows have no star (the stop page removes a favourite); they link to the Vectalia board instead.
  function compactStop(id, distance, container = list, favorite = false) {
    const [code, name] = stops[id];
    const row = document.createElement('article');
    row.className = 'bus-quick';
    const board = favorite && catalog.board(id);
    row.append(button(stopName(name) + ' · #' + (poleCode(id) || code) +
      (Number.isFinite(distance) ? ' · ' + Math.round(distance) + ' m' : ''),
      () => showStop(id, false), 'bus-row'),
      favorite ? (board ? vectaliaLink(board, text('busVectaliaShort')) : document.createElement('span')) : star('stop:' + id, stopName(name)));
    const status = document.createElement('div');
    status.className = 'bus-quick-status';
    row.append(status);
    const schedule = async () => {
      const ids = scheduledMembers(id);
      const feeds = await Promise.allSettled(ids.map(async stop => nextDepartures(
        await timetable(stop), stop, {limit: 1})[0]));
      const next = feeds.flatMap(result => result.value ? [result.value] : [])
        .sort((a, b) => a.seconds - b.seconds)[0];
      return next ? next.number + ' ' + labelDirection(next.number, next.direction) + ' · ' +
        text('busPlanned') + ' ' + (next.tomorrow ? text('busTomorrow') + ' ' : '') + next.clock :
        text(feeds.some(feed => feed.status === 'rejected') ? 'busTimesError' : 'busNoNext');
    };
    const dispose = watchLiveArrivals({stop: liveId(id), container: status,
      page, text, labelDirection, compact: true, fallback: schedule});
    container.append(row);
    return dispose;
  }

  function stopFavoritePolling() {
    favoriteLive.forEach(dispose => dispose());
    favoriteLive = [];
  }

  function renderFavorites(detail) {
    // Re-rendering replaces the inputs, so remember which one had focus and put it back afterwards.
    const focused = favorites.contains(document.activeElement) ? document.activeElement.dataset.focus : null;
    stopFavoritePolling();
    favorites.hidden = detail;
    favoriteRows.replaceChildren();
    folderBar.replaceChildren();
    if (detail) return;
    const entries = new Map();
    for (const key of saved) {
      const id = key.slice(5);
      if (key.startsWith('stop:') && stops[id]) {
        entries.set('stop:' + platformKey(id), platformId(id));
      } else if (key.startsWith('line:')) {
        const line = catalog.networks.get(savedArea(key))?.lines.find(item => lineKey(item) === id);
        if (line) entries.set(key, line);
      }
    }
    if (folderFilter !== 'all' && folderFilter !== 'none' && !meta.folders.some(folder => folder.id === folderFilter)) folderFilter = 'all';
    renderFolderBar([...entries.keys()]);
    const items = [...entries].filter(([key]) => folderFilter === 'all' || folderOf(key) === (folderFilter === 'none' ? '' : folderFilter));
    if (removedFavorite) {
      const notice = document.createElement('p');
      notice.className = 'bus-folder-undo';
      notice.setAttribute('role', 'status');
      notice.append(text('busRemoved').replace('{name}', removedFavorite.name), ' ', button(text('busUndo'), () => {
        removedFavorite.keys.forEach(saved.add, saved);
        saveFavorites();
        removedFavorite = null;
        renderFavorites(false);
      }));
      favoriteRows.append(notice);
    }
    for (const [key, item] of favoritesExpanded ? items : items.slice(0, 4)) {
      // Each favourite slides left to show Note and Remove, as in iOS lists; the pencil button does the same.
      const entry = document.createElement('div');
      entry.className = 'bus-fav';
      const actions = document.createElement('div');
      actions.className = 'bus-fav-actions';
      const remove = () => {
        const keys = [...saved].filter(saved => saved === key ||
          (key.startsWith('stop:') && saved.startsWith('stop:') && stops[saved.slice(5)] && 'stop:' + platformKey(saved.slice(5)) === key));
        keys.forEach(saved.delete, saved);
        saveFavorites();
        removedFavorite = {keys, name: typeof item === 'string' ? stopName(stops[item][1]) : item[0] + ' ' + displayName(item[1])};
        renderFavorites(false);
      };
      actions.append(button(text('busRemoveFavorite'), remove, 'bus-fav-action remove'));
      actions.inert = true;
      const body = document.createElement('div');
      body.className = 'bus-fav-body';
      entry.append(actions, body);
      if (typeof item === 'string') favoriteLive.push(compactStop(item, undefined, body, true));
      else body.append(button(item[0] + ' · ' + displayName(item[1]), () => openLine(item), 'bus-row'));
      // The actions stay out of the tab order until the row is swiped open.
      swipeActions(entry, body, 72, open => { actions.inert = !open; });
      favoriteRows.append(entry);
    }
    if (!entries.size && !loading) favoriteRows.append(text('busFavoritesEmpty'));
    else if (!items.length && !loading) favoriteRows.append(text('busFolderEmpty'));
    if (items.length > 4) favoriteRows.append(button(
      text(favoritesExpanded ? 'busFavoritesLess' : 'busFavoritesAll'), () => {
        favoritesExpanded = !favoritesExpanded;
        renderFavorites(false);
        favoriteRows.lastElementChild.focus();
      }));
    if (focused) [...favorites.querySelectorAll('[data-focus]')].find(element => element.dataset.focus === focused)?.focus();
  }

  function chip(label, value) {
    const control = button(label, () => {
      folderFilter = value;
      folderForm = null;
      deletedFolder = null;
      removedFavorite = null;
      favoritesExpanded = false;
      renderFavorites(false);
    }, 'bus-folder');
    control.setAttribute('aria-pressed', String(folderFilter === value));
    control.dataset.focus = 'folder:' + value;
    return control;
  }

  function renderFolderBar(keys) {
    folderBar.hidden = !keys.length && !meta.folders.length;
    if (folderBar.hidden) return;
    folderBar.setAttribute('aria-label', text('busFolders'));
    const count = folder => keys.filter(key => folderOf(key) === folder).length;
    const chips = document.createElement('div');
    chips.className = 'bus-folder-chips';
    chips.append(chip(text('busFolderAll') + ' ' + keys.length, 'all'));
    for (const folder of meta.folders) chips.append(chip(folder.name + ' ' + count(folder.id), folder.id));
    if (meta.folders.length && count('')) chips.append(chip(text('busFolderNone') + ' ' + count(''), 'none'));
    if (!folderForm) {
      const add = button('+ ' + text('busFolderNew'), () => { folderForm = {name: ''}; renderFavorites(false); folderBar.querySelector('input')?.focus(); }, 'bus-folder bus-folder-add');
      add.dataset.focus = 'folder-add';
      chips.append(add);
    }
    folderBar.append(chips);
    if (folderForm) folderBar.append(folderEditor());
    const current = meta.folders.find(folder => folder.id === folderFilter);
    if (current && !folderForm) {
      const actions = document.createElement('div');
      actions.className = 'bus-folder-actions';
      const rename = button(text('busFolderRename'), () => {
        folderForm = {id: current.id, name: current.name};
        renderFavorites(false);
        folderBar.querySelector('input')?.select();
      });
      // Deleting a folder keeps its favourites, so it needs no confirmation; the notice below offers undo.
      const remove = button(text('busFolderDelete'), () => {
        const index = meta.folders.indexOf(current);
        const members = Object.keys(meta.items).filter(key => meta.items[key].folder === current.id);
        meta.folders.splice(index, 1);
        members.forEach(key => setEntryMeta(key, {folder: ''}));
        saveMeta();
        deletedFolder = {folder: current, index, members};
        folderFilter = 'all';
        renderFavorites(false);
        folderBar.querySelector('.bus-folder-undo button')?.focus();
      });
      actions.append(rename, remove);
      folderBar.append(actions);
    }
    if (deletedFolder) {
      const notice = document.createElement('p');
      notice.className = 'bus-folder-undo';
      notice.setAttribute('role', 'status');
      notice.append(text('busFolderDeleted').replace('{name}', deletedFolder.folder.name), ' ', button(text('busUndo'), () => {
        const {folder, index, members} = deletedFolder;
        meta.folders.splice(index, 0, folder);
        members.forEach(key => setEntryMeta(key, {folder: folder.id}));
        saveMeta();
        deletedFolder = null;
        folderFilter = folder.id;
        renderFavorites(false);
      }));
      folderBar.append(notice);
    }
  }

  function folderEditor() {
    const form = document.createElement('form');
    form.className = 'bus-folder-form';
    const input = document.createElement('input');
    input.maxLength = 24;
    input.required = true;
    input.value = folderForm.name;
    input.placeholder = text('busFolderName');
    input.setAttribute('aria-label', text('busFolderName'));
    input.dataset.focus = 'folder-name';
    input.oninput = () => { folderForm.name = input.value; };
    const close = () => { folderForm = null; renderFavorites(false); };
    input.onkeydown = event => { if (event.key === 'Escape') close(); };
    const submit = document.createElement('button');
    submit.type = 'submit';
    submit.className = 'bus-primary';
    submit.textContent = text('busSaveNote');
    form.onsubmit = event => {
      event.preventDefault();
      const name = input.value.trim();
      if (!name) return;
      if (folderForm.id) meta.folders.find(folder => folder.id === folderForm.id).name = name;
      else {
        const id = 'f' + Date.now().toString(36);
        meta.folders.push({id, name});
        folderFilter = id;
      }
      saveMeta();
      deletedFolder = null;
      folderForm = null;
      renderFavorites(false);
    };
    form.append(input, submit, button(text('cancel'), close));
    return form;
  }

  // The folder chooser is a sheet from the bottom, as in most apps' "save to folder". Saving has already
  // filed the item under Unfiled; picking a folder moves it, and tapping outside or Done leaves it there.
  const folderDialog = document.createElement('dialog');
  folderDialog.id = 'folderDialog';
  folderDialog.setAttribute('aria-labelledby', 'folderDialogTitle');
  document.body.append(folderDialog);
  let chooser = null;
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  function closeSheet() {
    const sheet = folderDialog.firstElementChild;
    if (!folderDialog.open) return;
    if (still.matches || !sheet?.animate) { folderDialog.close(); return; }
    sheet.animate([{transform: getComputedStyle(sheet).transform === 'none' ? 'none' : getComputedStyle(sheet).transform},
      {transform: 'translateY(100%)'}], {duration: 200, easing: 'cubic-bezier(.4,0,1,1)'}).finished.then(() => folderDialog.close());
  }
  folderDialog.addEventListener('click', event => { if (event.target === folderDialog) closeSheet(); });
  folderDialog.addEventListener('close', () => {
    chooser = null;
    if (!selected && !selectedStop) renderFavorites(false);
    refreshDetailFavorite?.();
  });
  function chooseFolder(key, label) {
    chooser = {key: metaKeyOf(key), label, adding: false};
    drawChooser();
    if (!folderDialog.open) folderDialog.showModal();
    folderDialog.querySelector('[aria-pressed=true]')?.focus({preventScroll: true});
  }
  function drawChooser() {
    const sheet = document.createElement('div');
    sheet.className = 'sheet';
    const grip = document.createElement('div');
    grip.className = 'sheet-grip';
    const head = document.createElement('div');
    head.className = 'sheet-head';
    const title = document.createElement('h2');
    title.id = 'folderDialogTitle';
    title.textContent = text('busFolderChoose');
    head.append(title, button(text('busDone'), closeSheet, 'folder-done'));
    const name = document.createElement('p');
    name.className = 'folder-dialog-name';
    name.textContent = chooser.label || '';
    const pick = id => {
      setEntryMeta(chooser.key, {folder: id});
      drawChooser();
      closeSheet();
    };
    const current = folderOf(chooser.key);
    const choices = document.createElement('div');
    choices.className = 'folder-choices';
    for (const [id, label] of [['', text('busFolderNone')], ...meta.folders.map(folder => [folder.id, folder.name])]) {
      const choice = button(label, () => pick(id), 'folder-choice');
      choice.setAttribute('aria-pressed', String(current === id));
      choices.append(choice);
    }
    sheet.append(grip, head, name, choices);
    if (chooser.adding) {
      const form = document.createElement('form');
      form.className = 'folder-new';
      const input = document.createElement('input');
      input.maxLength = 24;
      input.required = true;
      input.placeholder = text('busFolderName');
      input.setAttribute('aria-label', text('busFolderName'));
      const save = document.createElement('button');
      save.type = 'submit';
      save.className = 'bus-primary';
      save.textContent = text('busSaveNote');
      form.onsubmit = event => {
        event.preventDefault();
        const label = input.value.trim();
        if (!label) return;
        const id = 'f' + Date.now().toString(36);
        meta.folders.push({id, name: label});
        saveMeta();
        pick(id);
      };
      form.append(input, save);
      sheet.append(form);
      setTimeout(() => input.focus());
    } else {
      sheet.append(button('+ ' + text('busFolderNew'), () => { chooser.adding = true; drawChooser(); }, 'folder-add'));
    }
    // Drag the top of the sheet down to dismiss it.
    let start = null;
    head.style.touchAction = grip.style.touchAction = 'none';
    for (const handle of [grip, head]) {
      handle.addEventListener('pointerdown', event => {
        if (event.target.closest('button')) return;
        start = event.clientY;
        handle.setPointerCapture(event.pointerId);
        sheet.style.transition = 'none';
      });
      handle.addEventListener('pointermove', event => {
        if (start !== null) sheet.style.transform = `translateY(${Math.max(0, event.clientY - start)}px)`;
      });
      const end = event => {
        if (start === null) return;
        const moved = event.clientY - start;
        start = null;
        sheet.style.transition = '';
        if (moved > 80) closeSheet();
        else sheet.style.transform = '';
      };
      handle.addEventListener('pointerup', end);
      handle.addEventListener('pointercancel', end);
    }
    folderDialog.replaceChildren(sheet);
  }

  // On a saved stop or line page, a note field is always there: type and it is kept, no buttons.
  function favoriteBox(key) {
    const box = document.createElement('div');
    box.className = 'bus-fav-details';
    const metaKey = metaKeyOf(key);
    const draw = () => {
      box.replaceChildren();
      box.hidden = !isSavedKey(key);
      if (box.hidden) return;
      const area = document.createElement('textarea');
      area.rows = 2;
      area.maxLength = 140;
      area.value = entryMeta(metaKey).note || '';
      area.placeholder = text('busNotePlaceholder');
      area.setAttribute('aria-label', text('busNoteLabel'));
      let timer;
      const keep = () => { clearTimeout(timer); setEntryMeta(metaKey, {note: area.value.trim()}); };
      area.oninput = () => { clearTimeout(timer); timer = setTimeout(keep, 400); };
      area.onblur = keep;
      box.append(area);
    };
    refreshDetailFavorite = draw;
    draw();
    return box;
  }

  async function findNearby() {
    if (locating) return;
    locating = true;
    locationError = '';
    render();
    try { nearbyPosition = await locate(); }
    catch (error) { locationError = ['unsupported', 'denied', 'unavailable', 'timeout'][error.code] || 'unavailable'; }
    finally {
      locating = false;
      if (browse === 'nearby' && !selectedStop) load();
    }
  }
  const modes = document.querySelector('#busModes');
  const collator = new Intl.Collator('es', {numeric: true});

  function icon(name) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.classList.add('ui-icon');
    svg.setAttribute('aria-hidden', 'true');
    const use = document.createElementNS(svg.namespaceURI, 'use');
    use.setAttribute('href', '#icon-' + name);
    svg.append(use);
    return svg;
  }

  function button(label, handler, className = '') {
    const element = document.createElement('button');
    element.type = 'button';
    element.textContent = label;
    element.className = className;
    element.onclick = handler;
    return element;
  }

  function stopFeature(id) {
    return {type: 'Feature', properties: {id},
      geometry: {type: 'Point', coordinates: stops[id].slice(2, 4)}};
  }

  function updateMapStops() {
    const source = getMap()?.getSource('bus-all-stops');
    if (!source) return;
    const platforms = new Map();
    for (const id of Object.keys(stops)) {
      const key = platformKey(id);
      if (!platforms.has(key)) platforms.set(key, stopFeature(platformId(id)));
    }
    source.setData({type: 'FeatureCollection', features: [...platforms.values()]});
  }

  function clearHighlight() {
    highlighted?.marker.remove();
    highlighted = null;
  }

  function stopMap(id) {
    id = platformId(id);
    const map = getMap();
    if (!map?.getSource('bus-network') || !stops[id]) return;
    clear.click();
    const point = stops[id].slice(2, 4);
    const pin = button('', () => openStop(id), 'bus-stop-pin');
    pin.setAttribute('aria-label', stopName(stops[id][1]));
    pin.append(icon('bus'));
    const marker = new maplibregl.Marker({element: pin}).setLngLat(point).addTo(map);
    highlighted = {id, marker};
    clear.hidden = false;
    clear.textContent = text('busStop') + ' · ' + text('busClearStop');
    showMap();
    showAllStops?.();
    map.easeTo({center: point, zoom: Math.max(15, map.getZoom())});
    openStop(id);
  }

  function fitLine(shape, outsideOnly = false) {
    const map = getMap();
    if (!map || shape.length < 2) return;
    const view = map.getBounds();
    if (outsideOnly && shape.every(point => view.contains(point))) return;
    const bounds = shape.reduce((box, point) => box.extend(point), new maplibregl.LngLatBounds());
    map.fitBounds(bounds, {padding: matchMedia('(max-width: 650px)').matches
      ? {top: 90, bottom: 180, left: 30, right: 54}
      : {top: 45, bottom: 95, left: 265, right: 70}, maxZoom: 15, duration: outsideOnly ? 0 : 650});
  }

  function openStop(id, point = stops[id].slice(2, 4)) {
    if (highlighted && platformKey(id) !== platformKey(highlighted.id)) clear.click();
    popup?.remove();
    const [code, name] = stops[id];
    const content = document.createElement('div');
    const heading = document.createElement('strong');
    heading.textContent = stopName(name);
    const number = document.createElement('p');
    number.textContent = text('busStop') + ' ' + stopCodes(id, code);
    const chips = document.createElement('div');
    chips.className = 'bus-stop-lines';
    const members = new Set(matchingStops(id));
    const numbers = new Set();
    for (const {lines} of catalog.networks.values()) {
      for (const [line, , options] of lines) {
        if (options.some(([, ids]) => ids.some(stop => members.has(stop)))) numbers.add(line);
      }
    }
    const updateChips = () => {
      chips.replaceChildren(...[...numbers].sort(collator.compare).map(line => {
        const chip = document.createElement('span');
        chip.className = 'bus-line-chip';
        chip.textContent = line;
        return chip;
      }));
    };
    updateChips();
    Promise.allSettled(scheduledMembers(id).map(async stop => (await timetable(stop)).stops[stop] || []))
      .then(results => {
        if (!chips.isConnected) return;
        for (const result of results) {
          if (result.status === 'fulfilled') for (const [line] of result.value) numbers.add(line);
        }
        updateChips();
      });
    content.append(heading, number, chips, button(text('busFindStop'), () => showStop(id, false), 'bus-primary'));
    popup = new maplibregl.Popup({offset: 18, className: 'bus-map-popup'})
      .setLngLat(point).setDOMContent(content).addTo(getMap());
    const close = popup.getElement().querySelector('.maplibregl-popup-close-button');
    if (close) {
      close.setAttribute('aria-label', text('busPopupClose'));
      close.title = text('busPopupClose');
    }
  }

  function stopCodes(id, fallback) {
    const codes = [...new Set(catalog.boards(id).map(board => board.code))];
    return (codes.length ? codes : [fallback]).map(code => '#' + code).join(' · ');
  }

  function showLine(line, option) {
    const map = getMap();
    const source = map?.getSource('bus-network');
    if (!source || option[2].length < 2) return;
    const [, ids, shape] = option;
    const features = [{type: 'Feature', properties: {line: line[0]},
      geometry: {type: 'LineString', coordinates: shape}}];
    for (const id of new Set(ids)) {
      features.push(stopFeature(id));
    }
    popup?.remove();
    clearHighlight();
    source.setData({type: 'FeatureCollection', features});
    showMap();
    clear.hidden = false;
    clear.textContent = line[0] + ' · ' + text('busClear');
    fitLine(shape);
  }

  function showStop(id, keepLine) {
    if (!stops[id]) return;
    if (highlighted && platformKey(id) !== platformKey(highlighted.id)) clear.click();
    if (!keepLine) selected = null;
    selectedStop = platformId(id);
    const point = stops[id].slice(2, 4);
    const map = getMap();
    if (map && !map.getBounds().contains(point)) map.jumpTo({center: point, zoom: Math.max(15, map.getZoom())});
    const deeper = !page.hidden;
    showBus();
    page.scrollTop = 0;
    render();
    if (deeper) slideIn(content, 1);
    back.focus();
  }

  function showDepartures(id) {
    const [code, name] = stops[id];
    const heading = document.createElement('h3');
    heading.textContent = stopName(name);
    const header = document.createElement('header');
    header.className = 'bus-stop-header';
    const codeLabel = document.createElement('p');
    codeLabel.className = 'bus-stop-code';
    const boards = catalog.boards(id);
    codeLabel.textContent = text('busStop') + ' ' + stopCodes(id, code);
    const actions = document.createElement('div');
    actions.className = 'bus-stop-actions';
    actions.append(star('stop:' + id, stopName(name)), button(text('busStopOnMap'), () => stopMap(id), 'bus-primary'));
    header.append(codeLabel, heading, actions, favoriteBox('stop:' + id));
    const arrivalTitle = document.createElement('h4');
    arrivalTitle.textContent = text('busArrivals');
    const note = document.createElement('p');
    note.className = 'trip-note';
    note.textContent = text('busScheduleNote');
    const output = document.createElement('div');
    output.setAttribute('role', 'status');
    output.textContent = text('busLoading');
    const liveTitle = document.createElement('h4');
    liveTitle.textContent = text('busLiveTitle');
    const live = document.createElement('div');
    live.className = 'bus-live';
    const schedule = document.createElement('section');
    schedule.className = 'bus-schedule';
    schedule.append(arrivalTitle, output, note);
    const livePanel = document.createElement('section');
    livePanel.className = 'bus-live-panel';
    livePanel.append(liveTitle, live);
    for (const board of boards) {
      livePanel.append(vectaliaLink(board, text('busVectaliaLive') + (boards.length > 1 ? ' · #' + board.code : '')));
    }
    const municipalId = liveId(id);
    // Live arrivals come first; the timetable estimate follows.
    list.append(header);
    if (municipalId || boards.length) list.append(livePanel);
    list.append(schedule);
    stopLive = municipalId ? watchLiveArrivals({stop: municipalId, container: live, page, text, labelDirection}) : null;
    if (id.startsWith('municipal:')) {
      output.textContent = text('busScheduleUnavailable');
      return;
    }
    const metro = matchingStops(id).some(stop => stop.startsWith('gva:'));
    if (metro) {
      const link = document.createElement('a');
      link.href = operator + 'linea/linea-23-alicante-hospital-de-sant-joan-sant-joan-mutxamel/?group-id=679';
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent = text('busOfficial');
      list.append(link);
    }
    Promise.allSettled(scheduledMembers(id).map(async stop => [stop, await timetable(stop)])).then(results => {
      if (!output.isConnected) return;
      const feeds = results.filter(result => result.status === 'fulfilled').map(result => result.value);
      if (!feeds.length) { output.textContent = text('busTimesError'); return; }
      const groups = new Map();
      for (const [stop, timetable] of feeds) {
        const area = catalog.areaOfStop(stop);
        for (const [number, head] of timetable.stops[stop] || []) {
          const label = labelDirection(number, head);
          const key = JSON.stringify([number, label]);
          if (!groups.has(key)) groups.set(key, {number, label, area, sources: []});
          groups.get(key).sources.push([stop, timetable, head]);
        }
      }
      if (!groups.size) { output.textContent = text('busNoArrivals'); return; }
      output.replaceChildren();
      const updates = [];
      for (const {number, label, area, sources} of [...groups.values()].sort((a, b) =>
        collator.compare(a.number, b.number) || collator.compare(a.label, b.label))) {
        const details = document.createElement('details');
        details.className = 'bus-trip-group';
        const summary = document.createElement('summary');
        const badge = document.createElement('strong');
        badge.className = 'bus-line-chip';
        badge.textContent = number;
        const title = document.createElement('span');
        title.textContent = label;
        const next = document.createElement('time');
        const times = document.createElement('ol');
        const caption = document.createElement('p');
        caption.textContent = text('busOpenSchedule');
        summary.append(badge, title, next);
        if (area !== cityArea) badge.title = areaName(area);
        details.append(summary, caption, times);
        updates.push(now => {
          const departures = sources.flatMap(([stop, timetable, head]) =>
            nextDepartures(timetable, stop, {line: number, head, now, limit: Infinity}))
            .sort((a, b) => a.seconds - b.seconds);
          const unique = [...new Map(departures.map(item => [item.seconds, item])).values()];
          const first = unique[0];
          next.textContent = first ? (first.tomorrow ? text('busTomorrow') + ' ' + first.clock :
            text('busMinutes').replace('{min}', Math.ceil(first.seconds / 60)) + ' · ' + first.clock) : text('busNoneShort');
          times.replaceChildren(...unique.map(item => {
            const row = document.createElement('li');
            row.textContent = (item.tomorrow ? text('busTomorrow') + ' ' : '') + item.clock;
            return row;
          }));
          caption.textContent = text(first ? 'busOpenSchedule' : 'busNoArrivals');
        });
        output.append(details);
      }
      if (results.some(result => result.status === 'rejected')) output.append(text('busTimesError'));
      const update = () => {
        const now = new Date();
        for (const refresh of updates) refresh(now);
      };
      update();
      departuresTimer = setInterval(() => { if (!page.hidden) update(); }, 30000);
    });
  }

  function render() {
    clearInterval(departuresTimer);
    stopLive?.();
    const detail = Boolean(selected || selectedStop);
    back.hidden = !detail;
    searchBox.hidden = detail || browse === 'nearby';
    renderFavorites(detail);
    modes.hidden = detail;
    areaPicker.hidden = detail;
    attribution.hidden = detail;
    const area = catalog.areas.get(scope);
    const name = scope === provinceId ? text('busAreaProvince') : areaName(area || cityArea);
    heading.textContent = text('busAreaHeading').replace('{area}', name);
    for (const source of attribution.querySelectorAll('[data-bus-source]')) {
      const feed = source.dataset.busSource;
      source.hidden = scope !== provinceId && (feed === 'city' ? area !== cityArea :
        feed === 'nap' ? area !== cityArea && area?.feed !== 'tram' : area?.feed !== feed);
    }
    back.textContent = text(selectedStop && selected ? 'busBackLine' : 'busBackList');
    for (const mode of modes.children) mode.setAttribute('aria-pressed', String(mode.dataset.mode === browse));
    list.replaceChildren();
    if (selectedStop) { showDepartures(selectedStop); return; }
    if (selected) {
      const [number, title, directions] = selected;
      const heading = document.createElement('h3');
      heading.textContent = number + ' · ' + displayName(title);
      const picker = document.createElement('select');
      picker.setAttribute('aria-label', text('busDirection'));
      picker.replaceChildren(...directions.map(([head], i) => {
        const destination = head || title;
        return new Option(labelDirection(number, destination), i);
      }));
      picker.value = direction;
      picker.onchange = () => {
        direction = Number(picker.value);
        fitLine(directions[direction][2], true);
        render();
      };
      const option = directions[direction];
      const mapButton = button(text('busOnMap'), () => showLine(selected, option), 'bus-primary');
      mapButton.disabled = option[2].length < 2 || !getMap()?.getSource('bus-network');
      const orderedStops = document.createElement('ol');
      orderedStops.className = 'bus-stops';
      for (const id of option[1]) {
        const stop = stops[id];
        const item = document.createElement('li');
        item.append(button(stopName(stop[1]) + ' · #' + (poleCode(id) || stop[0]), () => showStop(id, true), 'bus-row'));
        orderedStops.append(item);
      }
      const tools = document.createElement('div');
      tools.className = 'bus-line-tools';
      const label = number + ' · ' + displayName(title);
      tools.append(star('line:' + lineKey(selected), label), picker, mapButton);
      list.append(heading, tools, favoriteBox('line:' + lineKey(selected)), orderedStops);
      return;
    }
    if (loading) list.append(text('busLoading'));
    if (loadError) list.append(text('busAreaError'), button(text('retry'), load));
    const ids = activeAreas();
    if (browse === 'nearby') {
      const disposers = [];
      const locateButton = button(text(locating ? 'locating' : 'busFindNearby'), findNearby, 'bus-primary');
      locateButton.disabled = locating;
      list.append(locateButton);
      if (locationError) list.append(document.createTextNode(text(locationError)));
      if (nearbyPosition) {
        const seen = new Set();
        const nearest = stopEntries(ids).map(([id, stop]) =>
          [id, metres(nearbyPosition, stop.slice(2, 4))]
        ).sort((a, b) => a[1] - b[1]).filter(([id]) => {
          const key = platformKey(id);
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        }).slice(0, 5);
        for (const [id, distance] of nearest) disposers.push(compactStop(id, distance));
      }
      stopLive = () => disposers.forEach(dispose => dispose());
      return;
    }
    const query = search.value.trim();
    const term = compact(query);
    const shown = list.children.length;
    showMatches(ids, query, scope === provinceId);
    // Nothing in the chosen area: look in the others, loading them on the first such search.
    if (term && list.children.length === shown && scope !== provinceId && !loading) {
      const others = [...catalog.areas.keys()].filter(id => !ids.includes(id));
      const missing = others.filter(id => !catalog.networks.has(id));
      if (missing.length && !otherAreasTried) {
        otherAreasTried = true;
        list.append(text('busSearchingOther'));
        Promise.allSettled(missing.map(id => catalog.loadArea(catalog.areas.get(id)))).then(() => {
          if (!selected && !selectedStop) render();
        });
        return;
      }
      const note = document.createElement('p');
      note.className = 'bus-other-areas';
      note.textContent = text('busOtherAreas');
      list.append(note);
      const before = list.children.length;
      showMatches(others, query, true);
      if (list.children.length === before) note.remove();
    }
    if (list.children.length === shown && !loading && !loadError) list.append(text('busEmpty'));
  }

  function showMatches(ids, query, grouped) {
    const term = compact(query);
    if (browse === 'lines') for (const id of ids) {
      const network = catalog.networks.get(id);
      if (!network) continue;
      const name = areaName(catalog.areas.get(id));
      // A line whose number is exactly the term comes first.
      const exact = line => compact(line[0]) === term ? 0 : 1;
      const lines = network.lines.filter(line => !term || fuzzy([...line.slice(0, 2), name].join(' '), query))
        .sort((a, b) => exact(a) - exact(b) || collator.compare(a[0], b[0]));
      if (!lines.length) continue;
      if (grouped) {
        const group = document.createElement('h3');
        group.className = 'bus-area-group';
        group.textContent = name;
        list.append(group);
      }
      for (const line of lines) {
        const row = button('', () => openLine(line), 'bus-row');
        const badge = document.createElement('strong');
        badge.textContent = line[0];
        row.append(badge, document.createTextNode(displayName(line[1])));
        if (grouped || id !== cityArea.id) {
          const label = document.createElement('small');
          label.className = 'bus-area-label';
          label.textContent = name;
          row.append(label);
        }
        list.append(row);
      }
    }
    if (term || browse === 'stops') {
      const entries = stopEntries(ids).sort((a, b) => collator.compare(a[1][1], b[1][1]));
      const byPole = term ? entries.filter(([id]) => poleCode(id) === term) : [];
      const matches = byPole.length ? byPole : entries.filter(([id, stop]) =>
        fuzzy([stop[0], stop[1], stopName(stop[1])].join(' '), query) || liveId(id) === term);
      const platforms = new Map();
      for (const [id, stop] of matches) {
        const key = platformKey(id);
        if (!platforms.has(key)) platforms.set(key, [id, stop]);
      }
      for (const [id, stop] of [...platforms.values()].slice(0, stopLimit)) {
        const row = button(text('busStop') + ' #' + (poleCode(id) || stop[0]) + ' · ' + stopName(stop[1]), () => showStop(id, false), 'bus-row');
        list.append(row);
      }
      if (platforms.size > stopLimit) list.append(button(text('busMore'), () => {
        const scroll = page.scrollTop;
        stopLimit += 30;
        render();
        page.scrollTop = scroll;
      }));
    }
  }

  function savedArea(key) {
    if (key.startsWith('stop:')) return catalog.areaOfStop(key.slice(5))?.id;
    if (key.startsWith('line:[')) return cityArea.id;
    return key.split(':')[1];
  }

  let otherAreasTried = false;

  function activeAreas() {
    if (browse === 'nearby' && nearbyPosition) {
      const [lon, lat] = nearbyPosition;
      return [...catalog.areas.values()].filter(area => {
        if (area === cityArea) return true;
        const [west, south, east, north] = area.bbox;
        return lon >= west && lon <= east && lat >= south && lat <= north;
      }).map(area => area.id);
    }
    if (browse === 'nearby') return [];
    return scope === provinceId ? [...catalog.areas.keys()] : [scope];
  }

  function stopEntries(ids) {
    return ids.flatMap(id => Object.entries(catalog.networks.get(id)?.stops || {}));
  }

  function updateAreaPicker() {
    const options = [...catalog.areas.values()].map(area => new Option(areaName(area), area.id));
    if (catalog.indexed) options.push(new Option(text('busAreaProvince'), provinceId));
    areaPicker.setAttribute('aria-label', text('busAreaPicker'));
    areaPicker.replaceChildren(...options);
    areaPicker.value = scope;
    if (areaPicker.selectedIndex < 0) areaPicker.selectedIndex = 0;
  }

  async function load() {
    const revision = ++loadRevision;
    loading = true;
    loadError = false;
    render();
    try {
      const [, indexed] = await Promise.all([catalog.loadCore(), catalog.loadIndex().then(() => true, () => false)]);
      if (revision !== loadRevision) return;
      if (indexed && scope !== provinceId && !catalog.areas.has(scope)) scope = cityArea.id;
      updateAreaPicker();
      const areas = [...new Set([...activeAreas(), ...[...saved].map(savedArea)])].map(id => catalog.areas.get(id)).filter(Boolean);
      const results = [];
      for (let offset = 0; offset < areas.length && revision === loadRevision; offset += 3) {
        results.push(...await Promise.allSettled(areas.slice(offset, offset + 3).map(catalog.loadArea)));
      }
      if (revision === loadRevision) loadError = (!indexed && scope !== cityArea.id) ||
        results.some(result => result.status === 'rejected');
    } catch { if (revision === loadRevision) loadError = true; }
    finally {
      if (revision === loadRevision) {
        loading = false;
        render();
      }
    }
  }
  document.querySelector('#busButton').onclick = () => { showBus(); load(); };
  areaPicker.onchange = () => {
    scope = areaPicker.value;
    try { localStorage.setItem(scopeKey, scope); } catch {}
    browse = 'lines';
    search.value = '';
    stopLimit = 30;
    page.scrollTop = 0;
    load();
  };
  for (const mode of modes.children) mode.onclick = () => {
    browse = mode.dataset.mode;
    stopLimit = 30;
    search.value = '';
    page.scrollTop = 0;
    if (browse === 'nearby' && !nearbyPosition && !locationError) findNearby();
    else load();
  };
  search.oninput = () => { stopLimit = 30; page.scrollTop = 0; render(); };
  back.onclick = () => {
    if (selectedStop) selectedStop = null;
    else selected = null;
    page.scrollTop = 0;
    render();
    slideIn(content, -1);
    // Focus goes to the chosen list tab, not the search field, so a phone does not open its keyboard.
    modes.querySelector('[aria-pressed=true]')?.focus({preventScroll: true});
  };
  clear.onclick = () => {
    popup?.remove();
    clearHighlight();
    getMap()?.getSource('bus-network')?.setData({type: 'FeatureCollection', features: []});
    clear.hidden = true;
  };

  async function loadStop(id) {
    await Promise.all([catalog.loadCore(), catalog.loadIndex()]);
    const area = catalog.areaOfStop(id);
    if (!area) throw new Error('Unknown stop area ' + id);
    await catalog.loadArea(area);
  }

  // Open a stop page from outside the Bus tab, loading its area first.
  async function openStopById(id) {
    showBus();
    loading = true;
    render();
    try {
      await loadStop(id);
      loadError = false;
    } catch { loadError = true; }
    finally { loading = false; }
    if (stops[id]) showStop(id, false);
    else render();
  }

  return {
    openStop: openStopById,
    async mapStop(id) {
      try {
        await loadStop(id);
        stopMap(id);
      } catch {
        await openStopById(id);
      }
    },
    pause() { stopLive?.(); stopFavoritePolling(); },
    // Where the Bus tab is, for the address bar: bus, bus/line/<area>~<number> or bus/stop/<id>.
    path() {
      if (selectedStop) return 'bus/stop/' + encodeURIComponent(selectedStop);
      const area = selected && catalog.lineAreas.get(selected);
      if (area) return 'bus/line/' + encodeURIComponent(area.id + '~' + selected[0]);
      return 'bus';
    },
    // Open what path() described, loading the area it belongs to.
    async restore(kind, value) {
      showBus();
      load();
      if (kind === 'stop') { await openStopById(value); return; }
      if (kind !== 'line') return;
      const cut = value.indexOf('~');
      try {
        await Promise.all([catalog.loadCore(), catalog.loadIndex()]);
        const area = catalog.areas.get(value.slice(0, cut));
        if (!area) return;
        await catalog.loadArea(area);
        const line = catalog.networks.get(area.id)?.lines.find(line => line[0] === value.slice(cut + 1));
        if (line && !page.hidden) openLine(line);
      } catch {}
    },
    // One step for an open line and one for an open stop; each step is the Back button.
    backSteps: () => Array((selected ? 1 : 0) + (selectedStop ? 1 : 0)).fill(() => back.click()),
    refresh() {
      search.placeholder = text('busSearch');
      search.setAttribute('aria-label', text('busSearch'));
      const link = document.querySelector('#busOfficial');
      link.href = operator;
      updateAreaPicker();
      render();
    },
    install(map) {
      map.addSource('bus-network', {type: 'geojson', data: {type: 'FeatureCollection', features: []}});
      map.addLayer({id: 'bus-line', type: 'line', source: 'bus-network', filter: ['==', ['geometry-type'], 'LineString'],
        paint: {'line-color': '#1766bf', 'line-width': 4}, layout: {'line-join': 'round', 'line-cap': 'round'}});
      map.addLayer({id: 'bus-stops', type: 'circle', source: 'bus-network', filter: ['==', ['geometry-type'], 'Point'],
        paint: {'circle-color': '#ffffff', 'circle-radius': 6, 'circle-stroke-color': '#1766bf', 'circle-stroke-width': 2}});
      map.addSource('bus-all-stops', {type: 'geojson', data: {type: 'FeatureCollection', features: []}});
      map.addLayer({id: 'bus-all-stops', type: 'circle', source: 'bus-all-stops', minzoom: 15,
        paint: {'circle-color': '#fff', 'circle-radius': 4, 'circle-stroke-color': '#1766bf', 'circle-stroke-width': 2}}, 'bus-stops');
      const layers = ['bus-stops', 'bus-all-stops'];
      map.on('click', event => {
        if (event.originalEvent.target.closest('.landmark, .bus-stop-pin, .maplibregl-popup')) return;
        if (map.getLayer('place-dots') && map.queryRenderedFeatures(event.point, {layers: ['place-dots']}).length) return;
        const hits = map.queryRenderedFeatures(event.point, {layers});
        const feature = hits.find(hit => hit.layer.id === 'bus-stops') || hits[0];
        if (feature) openStop(feature.properties.id, feature.geometry.coordinates);
      });
      for (const layer of layers) {
        map.on('mouseenter', layer, () => { map.getCanvas().style.cursor = 'pointer'; });
        map.on('mouseleave', layer, () => { map.getCanvas().style.cursor = ''; });
      }
      updateMapStops();
      // The city network feeds the all-stops layer; fetch it once the first tiles are drawn.
      map.once('idle', () => catalog.loadArea(cityArea).catch(console.warn));
      render();
    }
  };
}
