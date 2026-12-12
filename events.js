/* ===== Events ===== */
$('#addBtn').onclick = () => openHost();
$('#infoBtn').onclick = openInfo;
$('#netBtn').onclick = openNetworks;
$('#mapBtn').onclick = () => { mapDraft.editId = ''; mapNet = curNet(); openMap(); };
$('#dataBtn').onclick = openData;
$('#search').oninput = () => { clearTimeout(searchTimer); searchTimer = setTimeout(render, 120); };
$('#message-area').onclick = e => {
  e.currentTarget.classList.add('hidden');
  const fn = e.target.closest('[data-undo]') ? undoFn : null;
  undoFn = null;
  if (fn && !blocked()) fn();
};
$('#roleFilter').onchange = render;
$('#themeBtn').onclick = () => {
  const dark = document.body.classList.toggle('dark-mode');
  try { localStorage.setItem(STORE.theme, dark ? 'dark' : 'light'); } catch {}
};
$('#hosts').onclick = e => {
  const tg = e.target.closest('[data-tag]');
  if (tg) { activeTag = activeTag === tg.dataset.tag ? '' : tg.dataset.tag; return render(); }
  const b = e.target.closest('[data-act]'); if (!b) return;
  const id = b.closest('.host').dataset.id, h = hosts.find(x => x.id === id);
  if (!h) return;
  if (b.dataset.act === 'edit') openHost(id);
  if (b.dataset.act === 'log') openLog(id);
  if (b.dataset.act === 'sshbat') { dl('ssh-' + b.dataset.n.replace(/[^\w.-]+/g, '-') + '.bat', '@echo off\r\n' + b.dataset.v + '\r\npause\r\n', 'application/octet-stream'); showMessage('Launcher downloaded. Double-click it to open a terminal and connect.', 'info'); }
  if (b.dataset.act === 'done') {
    const sc = h.schedules[+b.dataset.i]; if (!sc || blocked()) return;
    sc.last = today();
    const ty = /restart|reboot/i.test(sc.name) ? 'reboot' : /updat|patch|upgrad/i.test(sc.name) ? 'update' : 'note';
    h.log.push({ t: nowStamp(), type: ty, text: ty === 'note' ? `${sc.name} done` : '' });
    if (saveHosts()) { render(); showMessage(`${h.name}: ${sc.name} marked as done`, 'success'); }
  }
  if (b.dataset.act === 'copy') copyText(b.dataset.v);
  if (b.dataset.act === 'copynote') copyText(h.notes[+b.dataset.i]?.text);
};
$('#hosts').addEventListener('click', e => {
  const sm = e.target.closest('details.nt > summary'); if (!sm) return;
  const d = sm.parentElement; setTimeout(() => { if (d.open) openNotes.add(d.dataset.key); else openNotes.delete(d.dataset.key); });
});
$('#tagBar').onclick = e => { const t = e.target.closest('[data-tag]'); if (t) { activeTag = activeTag === t.dataset.tag ? '' : t.dataset.tag; render(); } };
$('#netSel').onchange = () => { layout.net = $('#netSel').value; saveHosts(); render(); };
$('#resetOrder').onclick = () => {
  if (blocked()) return;
  hosts.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  if (saveHosts()) { render(); showMessage('Order reset to A–Z', 'success'); }
};
$('#overlay').onclick = e => {
  if (e.target.closest('[data-close]')) return closeModal();
  if (e.target.id === 'overlay') return downOnBackdrop && softClose();
  const add = e.target.closest('[data-add]');
  if (add) {
    const k = add.dataset.add, rows = { nets: () => netRow({ name: '', cidr: suggestNet(), note: '' }, true), addrs: () => addrRow({ net: defNet(), ip: '', dns: '' }), scheds: () => schedRow({ name: '', mode: 'manual', days: '', start: '', last: '', note: '' }), eps: () => epRow({ label: '', scheme: 'https', port: '443', path: '' }), notes: () => docRow({ title: '', text: '' }) };
    const box = $('#' + k); box.insertAdjacentHTML('beforeend', rows[k]());
    if (k === 'notes') box.lastElementChild.querySelector('.d-title').focus();
    if (k === 'nets') { netRefresh(box.lastElementChild); box.lastElementChild.querySelector('.n-name').focus(); }
    box.lastElementChild.querySelectorAll('.amount-picker').forEach(paintPicker);
    dirty = true; return;
  }
  const rm = e.target.closest('[data-rm]');
  if (rm) { rm.closest('.arow,.erow,.srow,.drow,.nrow').remove(); dirty = true; return; }
  const ld = e.target.closest('[data-logdel]');
  if (ld) {
    if (blocked()) return;
    const hid = editingId, h = hosts.find(x => x.id === hid); if (!h) return;
    const [gone] = h.log.splice(+ld.dataset.logdel, 1);
    if (saveHosts()) {
      render(); openLog(hid);
      if (gone) showUndo('Log entry deleted', () => {
        const hh = hosts.find(x => x.id === hid); if (!hh) return;
        hh.log.push(gone);
        if (saveHosts()) { render(); if (modalView() === 'log:' + hid) openLog(hid); showMessage('Log entry restored', 'success'); }
      });
    }
    return;
  }
  const ld2 = e.target.closest('[data-ldel]');
  if (ld2) {
    if (blocked()) return;
    const gone = links.find(l => l.id === ld2.dataset.ldel);
    links = links.filter(l => l !== gone); if (mapDraft.editId === ld2.dataset.ldel) mapDraft.editId = '';
    if (saveHosts()) {
      openMap();
      if (gone) showUndo('Connection deleted', () => {
        if (!hosts.some(h => h.id === gone.from) || !hosts.some(h => h.id === gone.to) || links.some(l => l.id === gone.id)) return;
        links.push(gone);
        if (saveHosts()) { if (modalView() === 'map') openMap(); showMessage('Connection restored', 'success'); }
      });
    }
    return;
  }
  const le = e.target.closest('[data-ledit]');
  if (le) { mapDraft.editId = le.dataset.ledit; openMap(); return; }
  if (e.target.closest('[data-canceledit]')) { mapDraft.editId = ''; openMap(); return; }
  if (e.target.id === 'f-emoji') { const p = $('#emoji-pick'), open = p.classList.toggle('hide') === false; e.target.setAttribute('aria-expanded', open); return; }
  const sb = e.target.closest('.step-btn'); if (sb) return stepPicker(sb);
  const ps = e.target.closest('[data-preset]');
  if (ps) { netSet(ps.closest('.nrow'), ps.dataset.preset); dirty = true; return; }
  const chip = e.target.closest('[data-fill],[data-row]');
  if (chip) {
    const f = chip.dataset.row ? chip.closest('.arow,.srow,.drow,.nrow').querySelector(chip.dataset.row) : $('#' + chip.dataset.fill);
    f.value = chip.hasAttribute('data-append') && f.value.trim() ? f.value.replace(/[,\s]*$/, '') + ', ' + chip.dataset.v : chip.dataset.v;
    f.focus(); dirty = true;
    if (f.id === 'f-emoji') { $('#emoji-pick').classList.add('hide'); f.setAttribute('aria-expanded', 'false'); }
    const ar = f.closest('.arow'), nr = f.closest('.nrow'), ap = f.closest('.amount-picker'); if (ar) addrHint(ar); if (nr) netRefresh(nr); else if (ap) paintPicker(ap);
    return;
  }
  const t = e.target.closest('button'); if (!t) return;
  if (t.hasAttribute('data-save')) runSave();
  if (t.hasAttribute('data-delete')) {
    const id = editingId;
    if (!deleteArmed) { deleteArmed = true; t.textContent = 'Click again to confirm'; showMessage('Click “Delete host” again to permanently remove it.', 'warning'); setTimeout(() => { deleteArmed = false; if (t.isConnected) t.textContent = 'Delete host'; }, MESSAGE_DURATION_LONG); return; }
    const at = hosts.findIndex(h => h.id === id), gone = hosts[at], goneLinks = links.filter(l => l.from === id || l.to === id);
    if (!gone) return;
    hosts = hosts.filter(h => h.id !== id); links = links.filter(l => !goneLinks.includes(l));
    if (saveHosts()) {
      closeModal(); render();
      showUndo(`Deleted ${gone.name}`, () => {
        if (hosts.some(h => h.id === id)) return;
        hosts.splice(Math.min(at, hosts.length), 0, gone);
        links.push(...goneLinks.filter(l => hosts.some(h => h.id === l.from) && hosts.some(h => h.id === l.to)));
        if (saveHosts()) { render(); showMessage(`Restored ${gone.name}`, 'success'); }
      });
    }
  }
  if (t.id === 'exportBtn') {
    dl(`web-network-manager-backup-${today()}.json`, JSON.stringify({ app: 'network-manager', schema: SCHEMA, exported: new Date().toISOString(), hosts, layout, links, networks }, null, 2), 'application/json');
    try { localStorage.setItem(STORE.exported, today()); } catch {}
    showMessage('Backup exported', 'success');
  }
  if (t.id === 'importBtn') { if (hosts.length || networks.length || links.length) $('#importStep').classList.remove('hide'); else { importMode = 'replace'; $('#importFile').click(); } }
  if (t.id === 'importPick' || t.id === 'importMerge') { importMode = t.id === 'importMerge' ? 'merge' : 'replace'; $('#importFile').click(); }
  if (t.id === 'importCancel') $('#importStep').classList.add('hide');
  if (t.id === 'mdBtn') { dl(`network-inventory-${today()}.md`, toMarkdown(), 'text/markdown'); showMessage('Readable export created', 'success'); }
  if (t.id === 'resetBtn') { $('#resetStep').classList.remove('hide'); t.classList.add('hide'); $('#resetInput').focus(); }
  if (t.id === 'resetConfirm' && $('#resetInput').value === 'RESET' && !blocked()) {
    hosts = []; layout = sanitizeLayout(); links = []; networks = []; if (saveHosts()) { closeModal(); render(); showMessage('All data was reset', 'success'); }
  }
};
$('#overlay').onpointerdown = e => { downOnBackdrop = e.target.id === 'overlay'; };
$('#overlay').oninput = e => {
  const t = e.target;
  if (t.matches('.amount-slider')) {  /* slider drives the number box; the box's own input event updates everything else */
    const p = pickerOf(t), box = p.querySelector('.amount-input'); box.value = t.value; paintPicker(p);
    box.dispatchEvent(new Event('input', { bubbles: true })); return;
  }
  if (t.matches('.amount-input')) paintPicker(pickerOf(t));
  if (t.matches('.a-ip,.a-net')) addrHint(t.closest('.arow'));
  if (t.matches('.n-name,.n-o,.n-pn')) {
    const r = t.closest('.nrow');
    if (t.matches('.n-o')) { const dot = t.value.includes('.'); t.value = t.value.replace(/\D/g, '').slice(0, 3); const os = [...r.querySelectorAll('.n-o')], k = os.indexOf(t); if (((dot && t.value) || t.value.length === 3) && os[k + 1]) { os[k + 1].focus(); os[k + 1].select(); } }
    netRefresh(r);
  }
  if (t.id === 'resetInput') $('#resetConfirm').disabled = t.value !== 'RESET';
  else dirty = true;
};
$('#overlay').onchange = e => {
  const t = e.target; dirty = true;
  if (t.matches('.amount-input')) { const v = parseInt(t.value, 10); if (!isNaN(v)) t.value = Math.min(+t.max || v, Math.max(+t.min || 1, v)); paintPicker(pickerOf(t)); }
  if (t.matches('.n-o,.n-pn,.n-p')) netNorm(t.closest('.nrow'));
  if (t.id === 'm-net') { mapDraft = { ...mapDraft, from: $('#m-from').value, label: $('#m-label').value, net: '' }; mapNet = t.value; openMap(); return; }
  if (t.classList.contains('s-repeat')) { const r = t.closest('.srow'), m = t.value === 'month'; r.querySelector('.s-daysbox').classList.toggle('hide', m); r.querySelector('.s-monthbox').classList.toggle('hide', !m); }
  if (t.classList.contains('e-scheme')) {
    const r = t.closest('.erow'), u = t.value === 'url', port = r.querySelector('.e-port'), old = t.dataset.prev;
    if (!port.value.trim() || old === 'url' || port.value.trim() === String(DEF[old] || '')) port.value = DEF[t.value] || '';
    t.dataset.prev = t.value;
    port.placeholder = u ? 'Full URL' : (DEF[t.value] || 'Port');
    r.querySelector('.e-path').placeholder = t.value === 'ssh' ? 'Username' : '/path';
    r.querySelector('.e-path').classList.toggle('hide', u);
  }
};
$('#overlay').onpaste = e => {
  if (!e.target.matches?.('.n-o')) return;
  const m = e.clipboardData.getData('text').trim().match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})(?:\/(\d{1,2}))?$/); if (!m) return;
  e.preventDefault(); const r = e.target.closest('.nrow'); r.querySelectorAll('.n-o').forEach((i, k) => { i.value = m[k + 1]; });
  if (m[5]) r.querySelector('.n-pn').value = m[5]; netNorm(r); dirty = true;
};
/* Merge import: add hosts that are not here yet (same id or same name = already here, left unchanged),
   networks with new names, and connections between the resulting hosts that do not exist yet. */
function mergeData(d) {
  const ids = new Set(hosts.map(h => h.id)), byName = new Map(hosts.map(h => [h.name.toLowerCase(), h.id])), map = new Map(), add = [];
  d.hosts.forEach(h => {
    const m = ids.has(h.id) ? h.id : byName.get(h.name.toLowerCase());
    if (m) map.set(h.id, m); else { add.push(h); map.set(h.id, h.id); ids.add(h.id); byName.set(h.name.toLowerCase(), h.id); }
  });
  const nn = new Set(networks.map(n => n.name)), newNets = d.networks.filter(n => !nn.has(n.name));
  hosts = [...hosts, ...add]; networks = cleanNetworks([...networks, ...newNets]);
  const key = l => `${l.from}\n${l.to}\n${l.label.toLowerCase()}\n${l.net}`, seen = new Set(links.map(key)), lids = new Set(links.map(l => l.id));
  const newLinks = d.links.map(l => ({ ...l, from: map.get(l.from), to: map.get(l.to) }))
    .filter(l => l.from && l.to && l.from !== l.to && !seen.has(key(l)) && seen.add(key(l)))
    .map(l => lids.has(l.id) ? { ...l, id: uid() } : l);
  const before = links.length; links = sanitizeLinks([...links, ...newLinks]);
  return { hosts: add.length, skipped: d.hosts.length - add.length, networks: networks.length - nn.size, links: links.length - before };
}
$('#importFile').onchange = async e => {
  const file = e.target.files[0]; e.target.value = '';
  if (!file) return;
  if (file.size > 5 * 1024 * 1024) return showMessage('Import failed: the file is larger than 5 MB.');
  try {
    if (blocked()) return;
    const data = JSON.parse(await file.text());
    const arr = Array.isArray(data) ? data : data.hosts;
    if (!Array.isArray(arr)) throw new Error();
    const from = Number.isInteger(data.schema) ? data.schema : 0;
    if (from > SCHEMA) return showMessage('This backup was made by a newer version of the app.\nUpdate the page before importing it.');
    const d = normalize(migrate({ hosts: arr.filter(h => h && typeof h === 'object' && h.name), layout: data.layout, links: data.links, networks: data.networks }, from));
    if (importMode === 'merge') {
      const r = mergeData(d);
      if (saveHosts()) { closeModal(); render(); showMessage(`Added ${plural(r.hosts, 'host')}, ${plural(r.networks, 'network')} and ${plural(r.links, 'connection')}.${r.skipped ? `\n${plural(r.skipped, 'host')} already here ${r.skipped === 1 ? 'was' : 'were'} left unchanged.` : ''}`, 'success'); }
      return;
    }
    hosts = d.hosts; layout = d.layout; links = d.links; networks = d.networks;
    if (saveHosts()) { closeModal(); render(); showMessage(`Imported ${hosts.length} host${hosts.length === 1 ? '' : 's'}`, 'success'); }
  } catch { showMessage('Import failed: the file is not a valid Web Network Manager backup.'); }
};
document.addEventListener('keydown', e => {
  const open = !$('#overlay').classList.contains('hide');
  if (e.key === 'Escape' && open) return e.isComposing ? undefined : softClose();
  if (open) {
    if (e.key === 'Tab') trapFocus(e);
    else if (e.key === 'Enter' && !e.isComposing && modalSave && (e.ctrlKey || e.metaKey || (e.target.tagName === 'INPUT' && e.target.type !== 'range'))) { e.preventDefault(); runSave(); }
    return;
  }
  const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
  if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === 'n') { e.preventDefault(); openHost(); }
  if (e.key === '/') { e.preventDefault(); $('#search').focus(); }
});

/* ===== Drag and drop ===== */
let drag = null;
const filtered = () => !!($('#search').value.trim() || $('#roleFilter').value || activeTag || curNet());
function startDrag() {
  if (!drag || drag.active) return;
  if (filtered()) { showMessage('Clear the search and role filter to reorder.', 'info'); drag = null; return; }
  if (blocked()) { clearTimeout(drag.timer); drag = null; return; }
  drag.active = true; clearTimeout(drag.timer);
  drag.card.classList.add('dragging');
  document.body.classList.add('is-dragging');
  getSelection()?.removeAllRanges(); navigator.vibrate?.(15);
  autoScroll();
}
function commitOrder() {
  const byId = new Map(hosts.map(h => [h.id, h])), out = [...document.querySelectorAll('#hosts .host')].map(c => byId.get(c.dataset.id)).filter(Boolean);
  if (out.length === hosts.length) { hosts = out; saveHosts(); }
  render();
}
function endDrag(e) {
  if (!drag || (e && e.pointerId !== drag.id)) return;
  clearTimeout(drag.timer);
  const was = drag.active;
  if (was) { drag.card.classList.remove('dragging'); document.body.classList.remove('is-dragging'); }
  drag = null;
  if (was) commitOrder();
}
function moveAt(x, y) {
  if (!drag || !drag.active) return;
  for (const s of document.querySelectorAll('#hosts .host')) {
    if (s === drag.card) continue;
    const r = s.getBoundingClientRect();
    if (r.width && x >= r.left - 12 && x <= r.right + 12 && y >= r.top - 16 && y <= r.bottom + 16) {
      const same = Math.abs(r.top - drag.card.getBoundingClientRect().top) < 30, after = same ? x > r.left + r.width / 2 : y > r.top + r.height / 2;
      if (after && s.nextElementSibling !== drag.card) s.after(drag.card); else if (!after && s.previousElementSibling !== drag.card) s.before(drag.card);
      return;
    }
  }
}
function autoScroll() {
  if (!drag || !drag.active) return;
  const edge = 70, y = drag.cy;
  if (y < edge) scrollBy(0, -Math.ceil((edge - y) / 5));
  else if (y > innerHeight - edge) scrollBy(0, Math.ceil((y - (innerHeight - edge)) / 5));
  moveAt(drag.cx, drag.cy);
  requestAnimationFrame(autoScroll);
}
$('#hosts').addEventListener('pointerdown', e => {
  if (drag || (e.pointerType === 'mouse' && e.button !== 0) || e.target.closest('a,button,.notes,details')) return;
  const card = e.target.closest('.host'); if (!card) return;
  drag = { card, id: e.pointerId, type: e.pointerType, x: e.clientX, y: e.clientY, cx: e.clientX, cy: e.clientY, active: false, timer: null };
  if (e.pointerType !== 'mouse') drag.timer = setTimeout(startDrag, 350);
});
document.addEventListener('pointermove', e => {
  if (!drag || e.pointerId !== drag.id) return;
  drag.cx = e.clientX; drag.cy = e.clientY;
  if (drag.active) return moveAt(drag.cx, drag.cy);
  const moved = Math.hypot(e.clientX - drag.x, e.clientY - drag.y);
  if (drag.type === 'mouse') { if (moved > 6) startDrag(); }
  else if (moved > 10) { clearTimeout(drag.timer); drag = null; }
});
document.addEventListener('pointerup', endDrag);
document.addEventListener('pointercancel', endDrag);
document.addEventListener('touchmove', e => { if (drag && drag.active) e.preventDefault(); }, { passive: false });
document.addEventListener('selectstart', e => { if (drag && drag.active) e.preventDefault(); });
$('#hosts').addEventListener('contextmenu', e => { if (drag && drag.type !== 'mouse') e.preventDefault(); });

/* Reorder notes & commands inside the host form: drag the handle, or focus it and use the arrow keys */
let ndrag = null;
$('#overlay').addEventListener('pointerdown', e => {
  const h = e.target.closest('.dh'); if (!h || (e.pointerType === 'mouse' && e.button !== 0)) return;
  e.preventDefault();
  const row = h.closest('.drow'); ndrag = { row, id: e.pointerId, start: [...row.parentElement.children].indexOf(row) };
  row.classList.add('dragging'); document.body.classList.add('is-dragging');
});
document.addEventListener('pointermove', e => {
  if (!ndrag || e.pointerId !== ndrag.id) return;
  const { row } = ndrag, ov = $('#overlay'), r = ov.getBoundingClientRect();
  if (e.clientY < r.top + 50) ov.scrollBy(0, -12); else if (e.clientY > r.bottom - 50) ov.scrollBy(0, 12);
  for (const s of row.parentElement.children) {
    if (s === row) continue;
    const b = s.getBoundingClientRect();
    if (e.clientY < b.top || e.clientY > b.bottom) continue;
    const rowAfter = !!(s.compareDocumentPosition(row) & Node.DOCUMENT_POSITION_FOLLOWING), upper = e.clientY < b.top + b.height / 2;
    if (rowAfter && upper) s.before(row); else if (!rowAfter && !upper) s.after(row);
    break;
  }
});
function endNoteDrag(e) {
  if (!ndrag || e.pointerId !== ndrag.id) return;
  const { row, start } = ndrag; ndrag = null;
  row.classList.remove('dragging'); document.body.classList.remove('is-dragging');
  if (row.isConnected && [...row.parentElement.children].indexOf(row) !== start) dirty = true;
}
document.addEventListener('pointerup', endNoteDrag);
document.addEventListener('pointercancel', endNoteDrag);
$('#overlay').addEventListener('keydown', e => {
  const h = e.target.closest?.('.dh'); if (!h || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
  e.preventDefault();
  const row = h.closest('.drow'), sib = e.key === 'ArrowUp' ? row.previousElementSibling : row.nextElementSibling;
  if (!sib) return;
  if (e.key === 'ArrowUp') sib.before(row); else sib.after(row);
  h.focus(); dirty = true;
});

/* ===== Init ===== */
try { if (localStorage.getItem(STORE.theme) === 'light') document.body.classList.remove('dark-mode'); } catch {}
/* Two tabs: when another tab saves, reload here. With a dialog open, block saving until it is closed
   (closing reloads), so an old copy in this tab can never overwrite the newer data. */
let syncTimer = 0;
window.addEventListener('storage', e => {
  if (e.key !== null && ![STORE.hosts, STORE.layout, STORE.links, STORE.networks, STORE.schema].includes(e.key)) return;
  clearTimeout(syncTimer);
  syncTimer = setTimeout(() => {  /* one save writes several keys: react once */
    if (!$('#overlay').classList.contains('hide')) { staleTab = true; showMessage(STALE_MSG, 'warning'); }
    else { reloadFromStorage(); showMessage('Updated with changes made in another tab.', 'info'); }
  }, 100);
});
boot();
render();
