/* ===== Rendering ===== */
const openNotes = new Set();  /* notes the person opened stay open when the list re-renders */
const noteHtml = (n, i, q, hid) => { const key = `${hid}:${i}`; return `<details class="rb nt" data-key="${esc(key)}"${openNotes.has(key) || (q && (n.title + '\n' + n.text).toLowerCase().includes(q.toLowerCase())) ? ' open' : ''}><summary>${hl(n.title, q)}</summary><div class="notes">${hl(n.text, q)}</div><div style="margin-top:8px"><button class="btn sm" data-act="copynote" data-i="${i}">Copy</button></div></details>`; };
function cardHtml(h, q) {
  const infos = h.schedules.map(schedInfo), cls = infos.reduce((a, x) => RANK[x.cls] > RANK[a] ? x.cls : a, ''), A = pickAddr(h, view.net), multi = view.multi || h.addrs.length > 1;
  const sched = infos.map((x, k) => `<span class="${x.cls}">${esc(h.schedules[k].name)}: ${esc(x.text)}</span>`).join('<br>');
  const btn = (u, t, c) => u ? `<a class="btn sm ${c}" href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(t)}</a>` : '';
  const cp = (v, t, c) => `<button class="btn sm ${c}" data-act="copy" data-v="${esc(v)}">${esc(t)}</button>`;
  const copy = (v, c) => `<button class="ip ${c}" data-act="copy" data-v="${esc(v)}" aria-label="Copy ${esc(v)}">${hl(v, q)}</button>`;
  const links = h.endpoints.map(e => {
    const d = A?.dns, i = A?.ip, name = e.label || e.scheme + (e.port ? ':' + e.port : '');
    let sub, act;
    if (e.scheme === 'url') { const u = epUrl(e); if (!u) return ''; sub = u.replace(/^https?:\/\//, ''); act = btn(u, 'Open', 'accent'); }
    else if (e.scheme === 'ssh') {
      const c = sshCmd(e, d || i); sub = c;
      act = `<span class="split">${cp(c, 'Copy', 'accent')}${d && i ? cp(sshCmd(e, i), 'via IP', '') : ''}<button class="btn sm" data-act="sshbat" data-v="${esc(c)}" data-n="${esc(h.name)}">Launcher .bat</button></span>`;
    } else {
      sub = e.scheme + (e.port ? ' :' + e.port : '');
      act = `<span class="split">${btn(epUrl(e, d || i), 'Open', 'accent')}${d && i ? btn(epUrl(e, i), 'via IP', '') : ''}</span>`;
    }
    return `<div class="ep"><div class="et"><span class="en">${hl(name, q)}</span><span class="esub">${esc(sub)}</span></div>${act}</div>`;
  }).join('');
  const addrs = h.addrs.map(a => `<div class="addr${a === A || !view.net ? '' : ' off'}">${multi ? `<span class="badge">${hl(a.net, q)}</span>` : ''}${a.ip ? copy(a.ip, '') : ''}${a.dns ? copy(a.dns, 'dns') : ''}</div>`).join('');
  const info = [h.hardware, h.os, h.lang].filter(Boolean).map(x => hl(x, q)).join(' · ');
  const last = h.log.slice().sort((a, b) => a.t < b.t ? 1 : -1)[0];
  return `<div class="host ${cls}" data-id="${esc(h.id)}">
    <div class="host-head">
      <span class="host-name">${h.emoji ? `<span class="emoji">${esc(h.emoji)}</span>` : ''}${hl(h.name, q)}</span>
      ${h.role ? `<span class="badge role">${hl(h.role, q)}</span>` : ''}
    </div>
    ${addrs}
    <div class="meta">${info ? info + '<br>' : ''}${sched}${last ? `<br>Last event: ${esc(last.type)}, ${esc(last.t.replace('T', ' '))}` : ''}</div>
    ${h.tags.length ? `<div class="tags">${h.tags.map(t => `<button class="chip tag${t === activeTag ? ' on' : ''}" data-tag="${esc(t)}" aria-pressed="${t === activeTag}">${hl(t, q)}</button>`).join('')}</div>` : ''}
    ${links ? `<div class="links">${links}</div>` : ''}
    ${h.notes.map((n, i) => noteHtml(n, i, q, h.id)).join('')}
    <div class="actions"><button class="btn sm" data-act="edit">Edit</button><button class="btn sm" data-act="log">Log${h.log.length ? ' (' + h.log.length + ')' : ''}</button>${h.schedules.map((x, k) => x.mode === 'manual' ? `<button class="btn sm" data-act="done" data-i="${k}">Mark ${esc(x.name.toLowerCase())} done</button>` : '').join('')}</div>
  </div>`;
}
function render() {
  const roles = [...new Set(hosts.map(h => h.role).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const rf = $('#roleFilter'), cur = rf.value;
  rf.innerHTML = '<option value="">All roles</option>' + roles.map(r => `<option${r === cur ? ' selected' : ''}>${esc(r)}</option>`).join('');
  const ns = nets(), nsel = $('#netSel');
  nsel.classList.toggle('hide', ns.length < 2);
  nsel.innerHTML = '<option value="">All networks</option>' + ns.map(n => `<option value="${esc(n)}"${n === curNet() ? ' selected' : ''}>${esc(n)}</option>`).join('');
  view = { net: curNet(), multi: ns.length > 1 };
  const tags = [...new Set(hosts.flatMap(h => h.tags))].sort((a, b) => a.localeCompare(b));
  if (activeTag && !tags.includes(activeTag)) activeTag = '';
  $('#tagBar').classList.toggle('hide', !tags.length);
  $('#tagBar').innerHTML = tags.map(t => `<button class="chip${t === activeTag ? ' on' : ''}" data-tag="${esc(t)}" aria-pressed="${t === activeTag}">${esc(t)}</button>`).join('');
  const role = rf.value, q = $('#search').value.trim(), ql = q.toLowerCase(), net = curNet(), filt = !!(q || role || activeTag || net);
  const list = hosts.filter(h => (!role || h.role === role) && (!activeTag || h.tags.includes(activeTag)) && (!net || h.addrs.some(a => a.net === net)) &&
    (!ql || [h.name, h.role, h.os, h.lang, h.hardware, ...h.notes.map(n => n.title + ' ' + n.text), h.tags.join(' '), ...h.addrs.map(a => `${a.net} ${a.ip} ${a.dns}`), ...h.endpoints.map(e => e.label + ' ' + e.port)].join(' ').toLowerCase().includes(ql)));
  $('#count').textContent = hosts.length ? `Showing ${list.length} of ${hosts.length} host${hosts.length === 1 ? '' : 's'}` : '';
  $('#resetOrder').parentElement.classList.toggle('hide', !hosts.length);
  if (!hosts.length) { $('#hosts').innerHTML = '<div class="empty">No hosts yet.<br>Click “+ Add Host” to document your first device.</div>'; return; }
  if (!list.length) { $('#hosts').innerHTML = '<div class="empty">No hosts match your search.</div>'; return; }
  $('#hosts').innerHTML = `<div class="cards">${list.map(h => cardHtml(h, q)).join('')}</div>`;
}

/* ===== Dialogs and forms ===== */
function openModal(html, onSave) {
  const fresh = $('#overlay').classList.contains('hide'), m = $('#modal');
  if (fresh) lastFocus = document.activeElement;
  modalSave = onSave || null; deleteArmed = false; dirty = false;
  m.className = 'modal'; m.dataset.view = '';
  m.innerHTML = html;
  m.querySelectorAll('.amount-picker').forEach(paintPicker);
  $('#overlay').classList.remove('hide');
  /* Fresh dialog on a device with a keyboard: start in the first text field. Otherwise focus the dialog itself (no on-screen keyboard popping up, no scroll jump on re-render). */
  const f = fresh && window.matchMedia?.('(pointer: fine)').matches !== false ? m.querySelector('input:not([type=hidden]):not([type=range]):not([type=file]),textarea') : null;
  (f || m).focus({ preventScroll: !f });
}
/* Amount picker: the number input is the single source of truth (design guidelines, section 6) */
const pickerOf = el => el.closest('.amount-picker');
function paintPicker(p) {
  const sl = p.querySelector('.amount-slider'), inp = p.querySelector('.amount-input'), v = parseInt(inp.value, 10), lo = +sl.min, hi = +sl.max, sv = isNaN(v) ? lo : Math.min(hi, Math.max(lo, v));
  sl.value = sv; sl.style.setProperty('--fill', isNaN(v) ? '0%' : (sv - lo) / (hi - lo) * 100 + '%');
}
function stepPicker(btn) {
  const p = pickerOf(btn), inp = p.querySelector('.amount-input'), min = +inp.min || 1, max = +inp.max || 100, cur = parseInt(inp.value, 10), d = +btn.dataset.step;
  if (isNaN(cur)) { if (d < 0) return; inp.value = min; } else inp.value = Math.min(max, Math.max(min, cur + d));
  paintPicker(p);
  inp.dispatchEvent(new Event('input', { bubbles: true })); inp.dispatchEvent(new Event('change', { bubbles: true }));
}
function trapFocus(e) {
  const m = $('#modal'), f = [...m.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]):not([type=hidden]),select:not([disabled]),textarea:not([disabled]),summary')].filter(x => x.getClientRects().length);
  if (!f.length) { e.preventDefault(); return m.focus(); }
  const first = f[0], last = f[f.length - 1], a = document.activeElement;
  if (!m.contains(a) || a === m) { e.preventDefault(); (e.shiftKey ? last : first).focus(); }
  else if (e.shiftKey && a === first) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && a === last) { e.preventDefault(); first.focus(); }
}
function softClose() {
  if (dirty) { dirty = false; return showMessage('You have unsaved changes.\nPress Escape or click outside again to discard them, or use Save.', 'warning'); }
  closeModal();
}
function closeModal() {
  $('#overlay').classList.add('hide'); $('#modal').innerHTML = ''; $('#modal').dataset.view = ''; modalSave = null;
  if (staleTab) reloadFromStorage();
  if (lastFocus?.isConnected) lastFocus.focus?.(); lastFocus = null;
}
const modalView = () => $('#overlay').classList.contains('hide') ? '' : $('#modal').dataset.view;
const modalHead = t => `<h2><span id="modal-title">${t}</span><button class="x" data-close aria-label="Close">×</button></h2>`;

const EMOJI = ['🖥️','💻','🗄️','💾','📡','🛜','🔌','🧱','🛡️','🔥','🍓','📺','📱','🏠','☁️','🔒','🔑','🧪','🎮','📦','🌐','⚙️','🔧','🛠️','📷','🎥','🖨️','🔊','🎵','💡','🌡️','⚡','🔋','🕹️','📁','📂','🗂️','🧠','🤖','🐧','🐳','🪟','🍎','🐙','📊','📈','📬','⏰','🧭','🚨','🛰️','📶','🔔','🧰','💽','📀','🧮','🌍','🔭','🎛️','🧯'];
const LOGT = ['reboot', 'shutdown', 'incident', 'update', 'note'];
const used = k => [...new Set(hosts.map(h => h[k]).filter(Boolean))].sort((a, b) => a.localeCompare(b));
const chips = (id, vals, c = '', lab = '', app = false) => vals.length ? `<div class="chips${c ? ' emo' : ''}">${lab ? `<span class="hint">${lab}</span>` : ''}${vals.map(v => `<button type="button" class="chip ${c}" data-fill="f-${id}"${app ? ' data-append' : ''} data-v="${esc(v)}">${esc(v)}</button>`).join('')}</div>` : '';
const schedRow = s => `<div class="srow"><div class="r"><input class="s-name" aria-label="Schedule name" value="${esc(s.name)}" placeholder="Updates, Reboot, Backup..." style="flex:1 1 150px"><select class="s-mode" aria-label="Schedule type" style="flex:0 0 110px"><option value="manual"${s.mode === 'manual' ? ' selected' : ''}>Manual</option><option value="auto"${s.mode === 'auto' ? ' selected' : ''}>Automatic</option></select><select class="s-repeat" aria-label="Repeat" style="flex:0 0 150px"><option value="days"${s.repeat !== 'month' ? ' selected' : ''}>Every N days</option><option value="month"${s.repeat === 'month' ? ' selected' : ''}>Day(s) of month</option></select><button type="button" class="x" data-rm aria-label="Remove schedule">×</button></div>
  ${(() => { const n = [...new Set(hosts.flatMap(x => x.schedules.map(y => y.name)))]; return n.length ? `<div class="chips"><span class="hint">Used before:</span>${n.map(v => `<button type="button" class="chip" data-row=".s-name" data-v="${esc(v)}">${esc(v)}</button>`).join('')}</div>` : ''; })()}
  <div class="row" style="margin-top:6px"><div class="s-daysbox${s.repeat === 'month' ? ' hide' : ''}"><div class="lab">Repeat every (days)</div><div class="amount-picker"><input type="range" class="amount-slider" min="1" max="365" value="30" aria-label="Repeat every N days, slider"><div class="amount-stepper"><button type="button" class="step-btn" data-step="-1" aria-label="One day less">&minus;</button><input type="number" class="amount-input s-days" min="1" max="3650" value="${esc(s.days)}" placeholder="30" inputmode="numeric" aria-label="Repeat every (days)"><button type="button" class="step-btn" data-step="1" aria-label="One day more">+</button></div></div><div class="chips">${['7', '14', '30', '90', '365'].map(d => `<button type="button" class="chip" data-row=".s-days" data-v="${d}">${d}</button>`).join('')}</div></div>
  <div class="s-monthbox${s.repeat === 'month' ? '' : ' hide'}"><label>Day(s) of month<input class="s-month" value="${esc((s.monthDays || []).join(', '))}" placeholder="1, 2"></label><div class="hint">Days 29-31 use the last day of shorter months.</div></div>
  <div><label>First run / start from<input class="s-start" type="date" value="${esc(s.start)}"></label></div>
  <div><label>Time window / note<input class="s-note" value="${esc(s.note)}" placeholder="Sundays 03:00"></label></div></div>
  ${s.last ? `<div class="r"><label style="margin:0">Last done<input class="s-last" type="date" value="${esc(s.last)}"></label></div>` : ''}</div>`;
const addrRow = a => `<div class="arow"><div class="r"><input class="a-net" aria-label="Network name" value="${esc(a.net)}" placeholder="Network" style="flex:0 0 110px"><input class="a-ip" aria-label="IP address" value="${esc(a.ip)}" placeholder="IP address" style="flex:1 1 120px"><input class="a-dns" aria-label="DNS name" value="${esc(a.dns)}" placeholder="DNS name" style="flex:1 1 140px"><button type="button" class="x" data-rm aria-label="Remove address">×</button></div>${nets().length ? `<div class="chips">${nets().map(n => `<button type="button" class="chip" data-row=".a-net" data-v="${esc(n)}">${esc(n)}</button>`).join('')}</div>` : ''}<div class="hint a-hint"></div></div>`;
const epRow = e => `<div class="erow"><div class="r"><input class="e-label" aria-label="Function" value="${esc(e.label)}" placeholder="Function (Web UI, SSH...)" style="flex:2 1 150px"><select class="e-scheme" aria-label="Scheme" data-prev="${e.scheme}" style="flex:0 0 84px">${SCHEMES.map(x => `<option${x === e.scheme ? ' selected' : ''}>${x}</option>`).join('')}</select><input class="e-port" aria-label="Port or full URL" value="${esc(e.port)}" placeholder="${e.scheme === 'url' ? 'Full URL' : (DEF[e.scheme] || 'Port')}" style="flex:1 1 90px"><input aria-label="Path or username" class="e-path${e.scheme === 'url' ? ' hide' : ''}" value="${esc(e.path)}" placeholder="${e.scheme === 'ssh' ? 'Username' : '/path'}" style="flex:1 1 90px"><button type="button" class="x" data-rm aria-label="Remove endpoint">×</button></div></div>`;

const docRow = d => `<div class="drow"><div class="r"><button type="button" class="dh" aria-label="Drag to reorder, or use the up and down arrow keys">⠿</button><input class="d-title" aria-label="Note title" value="${esc(d.title)}" placeholder="Title (Compose YAML, Restart stack, Warranty...)" style="flex:1 1 150px"><button type="button" class="x" data-rm aria-label="Remove entry">×</button></div>
  <textarea class="d-text mono" aria-label="Note text" placeholder="docker compose restart&#10;Anything you want to keep and copy...">${esc(d.text)}</textarea></div>`;

function openHost(id) {
  if (blocked()) return;
  editingId = id || null;
  const h = hosts.find(x => x.id === id) || { name: '', emoji: '', role: '', os: '', lang: '', hardware: '', group: '', tags: [], addrs: [{ net: defNet(), ip: '', dns: '' }], endpoints: [], schedules: [], notes: [] };
  const ut = [...new Set(hosts.flatMap(x => x.tags))].sort();
  const fs = (t, open, body) => `<details class="fs"${open ? ' open' : ''}><summary>${t}</summary><div class="fsb">${body}</div></details>`;
  openModal(`${modalHead(id ? 'Edit Host' : 'Add Host')}
    <div class="row"><div><label for="f-name">Name *</label><input id="f-name" value="${esc(h.name)}" placeholder="proxmox-01"></div>
    <div style="flex:0 0 110px"><label for="f-emoji">Symbol</label><input id="f-emoji" value="${esc(h.emoji)}" placeholder="🖥️" title="Click to choose a symbol, or type your own" aria-controls="emoji-pick" aria-expanded="false" autocomplete="off" style="cursor:pointer"></div></div>
    <div id="emoji-pick" class="hide" style="margin-top:6px">${chips('emoji', EMOJI, 'e')}</div>
    ${fs('Classification', true, `<div class="row"><div><label for="f-role">Role</label><input id="f-role" value="${esc(h.role)}" placeholder="Hypervisor">${chips('role', used('role'), '', 'Used before:')}</div>
      </div>
      <div class="row"><div><label for="f-os">OS / platform</label><input id="f-os" value="${esc(h.os)}" placeholder="Debian 12">${chips('os', used('os'), '', 'Used before:')}</div>
      <div><label for="f-lang">OS language</label><input id="f-lang" value="${esc(h.lang)}" placeholder="English">${chips('lang', used('lang'), '', 'Used before:')}</div></div>
      <div class="row"><div><label for="f-hardware">Hardware</label><input id="f-hardware" value="${esc(h.hardware)}" placeholder="Raspberry Pi 4 (4 GB), Dell OptiPlex 3040...">${chips('hardware', used('hardware'), '', 'Used before:')}</div>
      <div><label for="f-tags">Tags (comma separated)</label><input id="f-tags" value="${esc(h.tags.join(', '))}" placeholder="prod, vpn, backup">${chips('tags', ut, '', 'Used before:', true)}</div></div>`)}
    ${fs('Addresses', true, `<div class="hint" style="margin-bottom:6px">One row per network, e.g. LAN or VPN.</div>
      <div id="addrs">${h.addrs.map(addrRow).join('')}</div><button type="button" class="btn sm" data-add="addrs">+ Add address</button>`)}
    ${fs('Endpoints', true, `<div id="eps">${h.endpoints.map(epRow).join('')}</div><button type="button" class="btn sm" data-add="eps">+ Add endpoint</button>`)}
    ${fs('Schedules', h.schedules.length > 0, `<div id="scheds">${h.schedules.map(schedRow).join('')}</div><button type="button" class="btn sm" data-add="scheds">+ Add schedule</button>`)}
    ${fs('Notes &amp; commands', h.notes.length > 0, `<div class="hint" style="margin-bottom:6px">Each entry is its own collapsible section on the host card with a Copy button.</div>
      <div id="notes">${h.notes.map(n => docRow(n)).join('')}</div><button type="button" class="btn sm" data-add="notes">+ Add note</button>`)}
    <div class="modal-actions"><button class="btn accent" data-save>Save host</button><button class="btn" data-close>Cancel</button>
    ${id ? '<button class="btn danger spacer" data-delete>Delete host</button>' : ''}</div>
    <div class="hint">Ctrl+Enter saves, Escape closes.</div>`, () => saveHost(id));
  document.querySelectorAll('#modal .arow').forEach(addrHint);
}

function saveHost(id) {
  const all = s => [...document.querySelectorAll('#modal ' + s)], q = (r, c) => r.querySelector(c).value.trim(), v = k => $('#f-' + k).value.trim();
  const name = v('name');
  if (!name) return showMessage('Name is required.');
  const addrs = [];
  for (const r of all('.arow')) {
    const a = { net: q(r, '.a-net') || 'LAN', ip: q(r, '.a-ip'), dns: q(r, '.a-dns') };
    if (!a.ip && !a.dns) continue;
    if (a.ip && !isIp(a.ip)) return showMessage(`“${a.ip}” is not a valid IP address.`);
    if (a.dns && !isDns(a.dns)) return showMessage(`“${a.dns}” is not a valid DNS name.`);
    addrs.push(a);
  }
  if (!addrs.length) return showMessage('Add at least one IP address or DNS name.');
  const endpoints = [];
  for (const r of all('.erow')) {
    const e = { label: q(r, '.e-label'), scheme: q(r, '.e-scheme'), port: q(r, '.e-port'), path: q(r, '.e-path') };
    if (!e.label && !e.path && (!e.port || (e.scheme !== 'url' && +e.port === DEF[e.scheme]))) continue;
    if (e.scheme === 'url' && !URL_RE.test(e.port)) return showMessage(`“${e.port}” is not a valid URL.`);
    if (e.scheme !== 'url' && e.port && !(/^\d{1,5}$/.test(e.port) && +e.port >= 1 && +e.port <= 65535)) return showMessage(`“${e.port}” is not a valid port (1-65535).`);
    if (e.scheme === 'ssh' && e.path && !/^[\w.-]+$/.test(e.path)) return showMessage('SSH username may only contain letters, digits, dot, dash and underscore.');
    endpoints.push(e);
  }
  const old = hosts.find(x => x.id === id);
  const schedules = all('.srow').map(r => ({ name: q(r, '.s-name'), mode: q(r, '.s-mode'), repeat: q(r, '.s-repeat'), days: q(r, '.s-days'), monthDays: q(r, '.s-month'), start: q(r, '.s-start'), last: r.querySelector('.s-last') ? q(r, '.s-last') : '', note: q(r, '.s-note') })).filter(x => x.name || x.days || x.monthDays || x.start || x.note);
  const badSc = schedules.find(x => x.repeat === 'month' && !parseMonthDays(x.monthDays).length);
  if (badSc) return showMessage(`“${badSc.name || 'Schedule'}”: enter at least one day of the month (1-31).`);
  const docs = () => all('.drow').map(r => ({ title: q(r, '.d-title'), text: r.querySelector('.d-text').value.trimEnd() }));
  const rec = sanitize({ id: id || uid(), name, emoji: v('emoji'), role: v('role'), os: v('os'), lang: v('lang'), hardware: v('hardware'), group: old ? old.group : '',
    tags: v('tags').split(','), addrs, endpoints, notes: docs(),
    schedules, log: old ? old.log : [] });
  const dupe = hosts.find(o => o.id !== rec.id && o.addrs.some(a => rec.addrs.some(b => a.net === b.net && ((a.ip && a.ip === b.ip) || (a.dns && b.dns && a.dns.toLowerCase() === b.dns.toLowerCase())))));
  const i = hosts.findIndex(h => h.id === rec.id);
  for (const k of [...openNotes]) if (k.startsWith(rec.id + ':')) openNotes.delete(k);
  if (i >= 0) hosts[i] = rec; else hosts.push(rec);
  if (!saveHosts()) return;
  closeModal(); render();
  const out = rec.addrs.find(a => { const d = netDef(a.net); return a.ip && d && d.cidr && ip4(a.ip) !== null && !inNet(parseCidr(d.cidr), a.ip); });
  if (dupe) showMessage(`Saved, but an address is also used by “${dupe.name}” on the same network.`, 'warning');
  else if (out) showMessage(`Saved, but ${out.ip} is outside ${out.net} (${netDef(out.net).cidr}).`, 'warning');
  else showMessage(id ? `Updated ${name}` : `Added ${name}`, 'success');
}

function openLog(id) {
  editingId = id;
  const h = hosts.find(x => x.id === id); if (!h) return;
  const items = h.log.map((l, i) => ({ l, i })).sort((a, b) => a.l.t < b.l.t ? 1 : -1);
  openModal(`${modalHead('Log: ' + esc(h.name))}
    <div class="row"><div><label for="l-type">Type</label><select id="l-type">${LOGT.map(t => `<option>${t}</option>`).join('')}</select></div>
    <div><label for="l-t">When</label><input id="l-t" type="datetime-local" value="${nowStamp()}"></div></div>
    <div class="field"><label for="l-text">Note (optional)</label><input id="l-text" placeholder="What happened?"></div>
    <div class="modal-actions" style="margin-top:0"><button class="btn accent" data-save>Add entry</button><button class="btn" data-close>Close</button></div>
    <h3>History</h3>${items.length ? items.map(({ l, i }) => `<div class="logrow"><span><b>${esc(l.type)}</b> ${esc(l.t.replace('T', ' '))}${l.text ? '<br>' + esc(l.text) : ''}</span><button class="x" data-logdel="${i}" aria-label="Delete entry">×</button></div>`).join('') : '<p>No entries yet.</p>'}`, () => {
    h.log.push({ t: $('#l-t').value || nowStamp(), type: $('#l-type').value, text: $('#l-text').value.trim().slice(0, 300) });
    h.log = h.log.slice(-100);
    if (saveHosts()) { render(); showMessage('Log entry added', 'success'); openLog(id); }
  });
  $('#modal').dataset.view = 'log:' + id;
}

function mapSvg(ids, ls, byId, netOf, sel) {
  const NW = 176, NH = 46, GX = 30, GY = 74;
  const es = l => { const i = nets().indexOf(netOf(l)), k = i < 0 ? -1 : i % NETCOL.length, d = k < 0 ? '' : DASH[k]; return `style="${k < 0 ? '' : 'stroke:' + NETCOL[k] + ';'}${d ? 'stroke-dasharray:' + d : ''}" marker-end="url(#arr${k < 0 ? '' : k})"`; };
  const out = new Map(ids.map(i => [i, []])), inc = new Map(ids.map(i => [i, 0]));
  ls.forEach(l => { out.get(l.from).push(l.to); inc.set(l.to, inc.get(l.to) + 1); });
  const lvl = new Map(), queue = [];
  const run = r => { if (lvl.has(r)) return; lvl.set(r, 0); queue.push(r); while (queue.length) { const x = queue.shift(); out.get(x).forEach(y => { if (!lvl.has(y)) { lvl.set(y, lvl.get(x) + 1); queue.push(y); } }); } };
  ids.filter(i => !inc.get(i)).forEach(run); ids.forEach(run);
  const tiers = []; ids.forEach(i => (tiers[lvl.get(i)] = tiers[lvl.get(i)] || []).push(i));
  const W = Math.max(...tiers.map(t => t.length)) * (NW + GX) - GX, H = tiers.length * (NH + GY) - GY, pos = new Map();
  const avgX = id => { const xs = ls.filter(l => l.to === id && pos.has(l.from)).map(l => pos.get(l.from).x); return xs.length ? xs.reduce((a, b) => a + b) / xs.length : 1e9; };
  tiers.forEach((t, r) => {
    if (r) t.sort((a, b) => avgX(a) - avgX(b));
    const x0 = (W - (t.length * (NW + GX) - GX)) / 2;
    t.forEach((id, k) => pos.set(id, { x: x0 + k * (NW + GX) + NW / 2, y: r * (NH + GY) + NH / 2 }));
  });
  const clip = (c, t) => { const dx = t.x - c.x, dy = t.y - c.y; if (!dx && !dy) return c; const k = Math.min(dx ? NW / 2 / Math.abs(dx) : 1e9, dy ? NH / 2 / Math.abs(dy) : 1e9); return { x: c.x + dx * k, y: c.y + dy * k }; };
  const grp = new Map(), seen = new Map(), key = l => [l.from, l.to].sort().join('|');
  ls.forEach(l => grp.set(key(l), (grp.get(key(l)) || 0) + 1));
  let minY = -12, maxY = H + 12;
  const cross = new Map(), rowN = new Map();
  ls.forEach(l => { const a = pos.get(l.from), b = pos.get(l.to); if (a.y === b.y) return; const hi = a.y < b.y ? a : b, lo = a.y < b.y ? b : a; if (!cross.has(lo.y)) cross.set(lo.y, [0, 0]); if (!cross.has(hi.y)) cross.set(hi.y, [0, 0]); cross.get(lo.y)[0]++; cross.get(hi.y)[1]++; });
  const edges = ls.map(l => {
    const a = pos.get(l.from), b = pos.get(l.to), k = key(l), i = seen.get(k) || 0; seen.set(k, i + 1);
    if (a.y === b.y) {
      const c = cross.get(a.y) || [0, 0], up = c[1] > c[0], lv = rowN.get(a.y) || 0, bulge = 30 + 22 * lv, sy = a.y + (up ? -NH / 2 : NH / 2), mx = (a.x + b.x) / 2, cy = sy + (up ? -2 : 2) * bulge, ay = sy + (up ? -bulge : bulge);
      rowN.set(a.y, lv + 1);
      if (up) minY = Math.min(minY, ay - 22); else maxY = Math.max(maxY, ay + 24);
      return `<path class="medge" d="M${a.x} ${sy} Q${mx} ${cy} ${b.x} ${sy}" ${es(l)}/>` + (l.label ? `<text class="mlabel" x="${mx}" y="${up ? ay - 5 : ay + 14}" text-anchor="middle">${esc(l.label)}</text>` : '');
    }
    const p1 = clip(a, b), p2 = clip(b, a), [u, v] = [l.from, l.to].sort(), dx = pos.get(v).x - pos.get(u).x, dy = pos.get(v).y - pos.get(u).y, len = Math.hypot(dx, dy) || 1;
    const off = (i - (grp.get(k) - 1) / 2) * 16, ox = -dy / len * off, oy = dx / len * off;
    const x1 = p1.x + ox, y1 = p1.y + oy, x2 = p2.x + ox, y2 = p2.y + oy;
    return `<line class="medge" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" ${es(l)}/>` + (l.label ? `<text class="mlabel" x="${(x1 + x2) / 2}" y="${(y1 + y2) / 2 - 4}" text-anchor="middle">${esc(l.label)}</text>` : '');
  }).join('');
  const bar = (h, x, y) => { const ns = sel || nets().length < 2 ? [] : [...new Set(h.addrs.map(a => a.net))].filter(n => nets().includes(n)), w = (NW - 12) / (ns.length || 1); return ns.map((n, k) => `<rect x="${x + 6 + k * w}" y="${y + NH - 4}" width="${w}" height="3" fill="${NETCOL[nets().indexOf(n) % NETCOL.length]}"/>`).join(''); };
  const cut = (t, n) => t.length > n ? t.slice(0, n - 1) + '…' : t;
  const nodes = ids.map(id => {
    const h = byId.get(id), p = pos.get(id), A = pickAddr(h, sel), x = p.x - NW / 2, y = p.y - NH / 2;
    return `<rect class="mnode" x="${x}" y="${y}" width="${NW}" height="${NH}" rx="6"/><rect class="macc" x="${x}" y="${y}" width="4" height="${NH}" rx="2"/><text class="mname" x="${x + 14}" y="${y + 20}">${esc(cut((h.emoji ? h.emoji + ' ' : '') + h.name, 22))}</text><text class="maddr" x="${x + 14}" y="${y + 36}">${esc(cut(A ? (A.ip || A.dns) : '', 26))}</text>${bar(h, x, y)}`;
  }).join('');
  return `<svg class="mapsvg" style="max-width:${W + 24}px" viewBox="-12 ${minY} ${W + 24} ${maxY - minY}" role="img" aria-label="Network map"><defs>${NETCOL.map((c, i) => `<marker id="arr${i}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="${c}"/></marker>`).join('')}<marker id="arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" class="marrow"/></marker></defs>${edges}${nodes}</svg>`;
}
function openMap() {
  if (hosts.length < 2) return showMessage('Add at least two hosts to build a map.', 'info');
  if (mapNet && !nets().includes(mapNet)) mapNet = '';
  const byId = new Map(hosts.map(h => [h.id, h])), all = links.filter(l => byId.has(l.from) && byId.has(l.to)), netOf = l => linkNet(l, byId);
  const ls = all.filter(l => !mapNet || !netOf(l) || netOf(l) === mapNet), ns = nets();
  const ids = [...new Set(ls.flatMap(l => [l.from, l.to]))], used = [...new Set(links.map(l => l.label).filter(Boolean))];
  const ed = all.find(l => l.id === mapDraft.editId), from = ed ? ed.from : mapDraft.from, to = ed ? ed.to : '', label = ed ? ed.label : mapDraft.label, lnet = ed ? ed.net : (mapDraft.net || mapNet);
  const opt = sel => hosts.slice().sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })).map(h => `<option value="${esc(h.id)}"${h.id === sel ? ' selected' : ''}>${esc((h.emoji ? h.emoji + ' ' : '') + h.name)}</option>`).join('');
  const nopt = (sel, any, cd = true) => `<option value="">${any}</option>` + ns.map(n => `<option value="${esc(n)}"${n === sel ? ' selected' : ''}>${esc(n)}${cd && netDef(n)?.cidr ? ' (' + esc(netDef(n).cidr) + ')' : ''}</option>`).join('');
  const legend = ns.map((n, i) => `<span class="r" style="gap:6px"><svg width="30" height="8" aria-hidden="true"><line x1="0" y1="4" x2="30" y2="4" stroke="${NETCOL[i % NETCOL.length]}" stroke-width="2.5"${DASH[i % NETCOL.length] ? ` stroke-dasharray="${DASH[i % NETCOL.length]}"` : ''}/></svg>${esc(n)}</span>`).join('');
  openModal(`${modalHead('Network map')}
    ${ns.length > 1 ? `<div class="r" style="margin-bottom:8px"><label for="m-net" style="margin:0">Show</label><select id="m-net">${nopt(mapNet, 'All networks', false)}</select></div><div class="mlegend">${legend}<span>Grey: network unknown</span></div>` : ''}
    ${ids.length ? mapSvg(ids, ls, byId, netOf, mapNet) : '<div class="empty">No connections to show. Add one below.</div>'}
    ${ls.length ? `<h3>Connections</h3>${ls.map(l => `<div class="logrow${ed && ed.id === l.id ? ' sel' : ''}"><span>${esc(byId.get(l.from).name)} → ${esc(byId.get(l.to).name)}${l.label ? ': ' + esc(l.label) : ''}${netOf(l) ? ` <span class="badge">${esc(netOf(l))}</span>` : ''}</span><span class="r"><button class="btn sm" data-ledit="${esc(l.id)}">Edit</button><button class="x" data-ldel="${esc(l.id)}" aria-label="Delete connection">×</button></span></div>`).join('')}` : ''}
    <h3>${ed ? 'Edit connection' : 'Add connection'}</h3>
    <div class="row"><div><label for="m-from">From</label><select id="m-from">${opt(from)}</select></div><div><label for="m-to">To</label><select id="m-to">${opt(to)}</select></div></div>
    <div class="field"><label for="m-label">Label</label><input id="m-label" value="${esc(label)}" placeholder="DNS server, uplink, VPN...">
    ${used.length ? `<div class="chips">${used.map(v => `<button type="button" class="chip" data-fill="m-label" data-v="${esc(v)}">${esc(v)}</button>`).join('')}</div>` : ''}</div>
    ${ns.length > 1 ? `<div class="field"><label for="m-lnet">Network</label><select id="m-lnet">${nopt(lnet, 'Auto (network both hosts share)')}</select><div class="hint">The network this connection runs over. It sets the line colour and which network view shows it.</div></div>` : ''}
    <div class="modal-actions"><button class="btn accent" data-save>${ed ? 'Save changes' : 'Add connection'}</button>${ed ? '<button class="btn" data-canceledit>Cancel edit</button>' : ''}<button class="btn" data-close>Close</button></div>`, addLink);
  $('#modal').classList.add('wide'); $('#modal').dataset.view = 'map';
  if (ed) $('#m-label').focus();
}
function addLink() {
  const from = $('#m-from').value, to = $('#m-to').value, label = $('#m-label').value.trim().slice(0, 40), net = $('#m-lnet') ? $('#m-lnet').value : '';
  if (from === to) return showMessage('Pick two different hosts.');
  const ed = links.find(l => l.id === mapDraft.editId);
  if (links.some(l => l !== ed && l.from === from && l.to === to && l.net === net && l.label.toLowerCase() === label.toLowerCase())) return showMessage('That connection already exists.', 'warning');
  if (ed) Object.assign(ed, { from, to, label, net }); else links.push({ id: uid(), from, to, label, net });
  mapDraft = { from, label, editId: '', net };
  const miss = net && [from, to].map(i => hosts.find(h => h.id === i)).find(h => !h.addrs.some(a => a.net === net));
  if (saveHosts()) { openMap(); miss ? showMessage(`Saved, but ${miss.name} has no address on ${net}.`, 'warning') : showMessage(ed ? 'Connection updated' : 'Connection added', 'success'); }
}

/* ===== Networks and subnets ===== */
function netInfo(name, cidr) {
  if (!cidr) return 'No subnet yet.';
  const c = parseCidr(cidr); if (!c) return '<span class="err-t">Fill in all four numbers (0–255).</span>';
  const big = c.size > 2, cnt = hosts.filter(h => h.addrs.some(a => a.net === name && a.ip)).length;
  return `${ipStr(big ? c.start + 1 : c.start)} – ${ipStr(big ? c.end - 1 : c.end)} · ${big ? c.size - 2 : c.size} usable · ${cnt} host${cnt === 1 ? '' : 's'}`;
}
const netRow = (n, pick) => {
  const c = parseCidr(n.cidr), o = c ? ipStr(c.start).split('.') : ['', '', '', ''], p = c ? c.p : 24;
  return `<div class="nrow" data-old="${esc(n.name)}"><div class="r"><input class="n-name" value="${esc(n.name)}" placeholder="LAN" style="flex:0 0 140px" aria-label="Network name"><input class="n-note" value="${esc(n.note)}" placeholder="Note (optional)" style="flex:1 1 160px" aria-label="Note"><button type="button" class="x" data-rm aria-label="Remove network">×</button></div>
  <div class="subnet"><div class="oct">${o.map((v, i) => `${i ? '<b>.</b>' : ''}<input class="n-o" inputmode="numeric" maxlength="3" value="${v}" placeholder="${['192', '168', '1', '0'][i]}" aria-label="Address number ${i + 1}">`).join('')}<b>/</b></div>
  <div class="amount-picker"><input class="amount-slider n-p" type="range" min="8" max="30" value="${Math.min(30, Math.max(8, p))}" aria-label="Network size, slider"><div class="amount-stepper"><button type="button" class="step-btn" data-step="-1" aria-label="Smaller prefix, bigger network">&minus;</button><input class="amount-input n-pn" type="number" min="1" max="32" inputmode="numeric" value="${p}" aria-label="Prefix length"><button type="button" class="step-btn" data-step="1" aria-label="Larger prefix, smaller network">+</button></div></div>
  <div class="srange"><span>Bigger network</span><span>Smaller network</span></div>
  <div class="bits" aria-hidden="true"></div><div class="hint n-bits"></div><div class="hint n-info"></div>
  ${pick || !n.cidr ? `<div class="chips"><span class="hint">Common:</span>${STD_NETS.map(v => `<button type="button" class="chip" data-preset="${v}">${v}</button>`).join('')}</div>` : ''}</div></div>`;
};
function netState(r) {
  const o = [...r.querySelectorAll('.n-o')].map(i => i.value.trim()), p = +r.querySelector('.n-pn').value.trim(), filled = o.filter(Boolean).length;
  return { filled, cidr: filled === 4 && o.every(v => /^\d{1,3}$/.test(v)) && p >= 1 && p <= 32 ? `${o.join('.')}/${p}` : '' };
}
function netRefresh(r) {
  const { filled, cidr } = netState(r), pp = Math.min(32, Math.max(1, +r.querySelector('.n-pn').value || 24));
  r.querySelector('.n-p').value = Math.min(30, Math.max(8, pp)); paintPicker(pickerOf(r.querySelector('.n-p')));
  r.querySelectorAll('.n-o').forEach((i, k) => { i.classList.toggle('fix', (k + 1) * 8 <= pp); i.classList.toggle('part', k * 8 < pp && pp < (k + 1) * 8); });
  r.querySelector('.bits').innerHTML = [0, 1, 2, 3].map(k => `<span>${Array.from({ length: 8 }, (_, j) => `<i${k * 8 + j < pp ? '' : ' class="h"'}></i>`).join('')}</span>`).join('');
  r.querySelector('.n-bits').textContent = `${pp} network bits · ${32 - pp} device bits`;
  r.querySelector('.n-info').innerHTML = netInfo(r.querySelector('.n-name').value.trim(), filled ? cidr || 'x' : '');
}
function netNorm(r) {
  const pn = r.querySelector('.n-pn'); pn.value = Math.min(32, Math.max(1, parseInt(pn.value, 10) || 24));
  const os = r.querySelectorAll('.n-o'); os.forEach(i => { if (i.value) i.value = Math.min(255, +i.value); });
  const c = parseCidr(netState(r).cidr); if (c) ipStr(c.start).split('.').forEach((v, k) => { os[k].value = v; });
  netRefresh(r);
}
function netSet(r, cidr) { const c = parseCidr(cidr); if (!c) return; ipStr(c.start).split('.').forEach((v, k) => { r.querySelectorAll('.n-o')[k].value = v; }); r.querySelector('.n-pn').value = c.p; netNorm(r); }
const suggestNet = () => { const taken = [...document.querySelectorAll('#modal .nrow')].map(r => parseCidr(netState(r).cidr)).filter(Boolean); return STD_NETS.find(v => { const c = parseCidr(v); return !taken.some(t => c.start <= t.end && t.start <= c.end); }) || ''; };
function openNetworks() {
  if (blocked()) return;
  openModal(`${modalHead('Networks &amp; subnets')}
    <div id="nets">${(nets().length ? nets().map(n => netRow(netDef(n) || { name: n, cidr: '', note: '' })) : [netRow({ name: 'LAN', cidr: STD_NETS[0], note: '' }, true)]).join('')}</div><button type="button" class="btn sm" data-add="nets">+ Add network</button>
    <div class="modal-actions"><button class="btn accent" data-save>Save networks</button><button class="btn" data-close>Cancel</button></div>`, saveNetworks);
  document.querySelectorAll('#modal .nrow').forEach(r => netRefresh(r));
}
function saveNetworks() {
  const rows = [...document.querySelectorAll('#modal .nrow')].map(r => { const st = netState(r); return { old: r.dataset.old, name: r.querySelector('.n-name').value.trim().slice(0, 30), cidr: st.cidr, partial: st.filled > 0 && !st.cidr, note: r.querySelector('.n-note').value.trim() }; }).filter(x => x.name || x.cidr || x.partial || x.note);
  for (const x of rows) {
    if (!x.name) return showMessage('Every network needs a name.');
    if (x.partial || (x.cidr && !parseCidr(x.cidr))) return showMessage(`“${x.name}”: fill in all four address numbers (0-255) or clear them.`);
  }
  rows.filter(x => x.old && x.old !== x.name).forEach(x => {
    hosts.forEach(h => h.addrs.forEach(a => { if (a.net === x.old) a.net = x.name; }));
    links.forEach(l => { if (l.net === x.old) l.net = x.name; });
    if (layout.net === x.old) layout.net = x.name;
    if (mapNet === x.old) mapNet = x.name;
  });
  const merged = []; rows.forEach(x => { const m = merged.find(y => y.name === x.name); if (m) { m.cidr = m.cidr || x.cidr; m.note = m.note || x.note; } else merged.push({ ...x }); });
  networks = cleanNetworks(merged);
  const cs = networks.filter(n => n.cidr).map(n => ({ n: n.name, c: parseCidr(n.cidr) })), clash = [];
  cs.forEach((a, i) => cs.slice(i + 1).forEach(b => { if (a.c.start <= b.c.end && b.c.start <= a.c.end) clash.push(`${a.n} and ${b.n}`); }));
  if (!saveHosts()) return;
  closeModal(); render();
  if (clash.length) showMessage(`Saved, but these subnets overlap: ${clash.join(', ')}.`, 'warning'); else showMessage('Networks saved', 'success');
}
function addrHint(r) {
  const ip = r.querySelector('.a-ip').value.trim(), net = r.querySelector('.a-net').value.trim(), d = netDef(net), c = d && parseCidr(d.cidr), box = r.querySelector('.a-hint');
  const chip = (row, v) => `<button type="button" class="chip" data-row="${row}" data-v="${esc(v)}">${esc(v)}</button>`;
  if (!ip) { const f = c && nextFree(net); box.innerHTML = f ? `${esc(net)} is ${esc(d.cidr)}. Next free: ${chip('.a-ip', f)}` : ''; return; }
  if (ip4(ip) === null) { box.innerHTML = ''; return; }
  const fits = c && inNet(c, ip), hit = networks.filter(n => n.name !== net && inNet(parseCidr(n.cidr), ip));
  box.innerHTML = (c ? (fits ? `Inside ${esc(net)} (${esc(d.cidr)}).` : `<span class="err-t">Outside ${esc(net)} (${esc(d.cidr)}).</span>`) : '') + (hit.length && !fits ? ` Fits: ${hit.map(n => chip('.a-net', n.name)).join('')}` : '');
}

function openInfo() {
  const box = (t, items) => `<div class="ibox"><h4>${t}</h4><ul>${items.map(([a, b]) => `<li><span class="it">${a}</span>- ${b}</li>`).join('')}</ul></div>`;
  openModal(`${modalHead('Help &amp; Info')}
    <h3>About</h3>
    <div class="ibox"><h4>Web Network Manager by Mattias</h4>A browser-based inventory for the hosts and servers in your home or lab network: addresses, endpoints, schedules and notes, with one-click access to web interfaces. Everything is stored in this browser only, unencrypted.</div>
    <h3>Features</h3>
    ${box('Hosts', [['Add and edit', 'press N for a new host, / to search and Ctrl+Enter to save. Sections in the host form can be minimized.'], ['Reorder', 'drag a host to reorder it; clear search and filters first. “Reset order” sorts everything A-Z.'], ['Reuse values', 'role, hardware, OS, language and tags show “Used before” buttons that fill the field again.'], ['Tags', 'click a tag to filter by it, click again to clear.']])}
    ${box('Networks and endpoints', [['Networks', 'give a host one address row per network (for example LAN and VPN). With two or more networks a network filter appears in the header, like the role filter: pick a network to show only hosts that have an address on it and to build all links from those addresses.'], ['Subnets', 'the Networks button gives each network a subnet: set the numbers and drag the size slider. Host forms then check IPs against it and suggest the next free address.'], ['Endpoints', 'function is the button text. Standard ports are filled in per scheme (http 80, https 443, ssh 22...) and can be changed.'], ['DNS and IP', 'with both on the active network you get a main button using the DNS name and a “via IP” button for when DNS is down.'], ['SSH', 'Copy gives a ready ssh command. “Launcher .bat” downloads a Windows file that opens a terminal and connects (a web page cannot start a terminal by itself).'], ['Custom URL', 'scheme “url” opens any full URL as typed.']])}
    ${box('Network map', [['Map', 'the Map button draws the connections between hosts as lines with arrows. The arrow points to the host being used, for example a router pointing to the DNS servers it uses.'], ['Connections', 'add them inside the map: pick From, To and a label such as “DNS server”. Hosts are arranged in rows automatically and only hosts with connections are shown. Each connection can belong to a network (or Auto, the one both hosts share); lines are coloured and patterned per network, and the Show selector at the top limits the map to one network and shows each host’s address on it.']])}
    ${box('Schedules and log', [['Schedules', 'recurring tasks per host such as updates, reboots or backups. Each has a name, manual or automatic, a repeat (every N days, or on specific days of the month such as the 1st and 2nd), a start date and a time window or note.'], ['Manual', 'shows when the task is due (orange within 7 days, red when overdue). Click Mark done after you have done it and the next due date counts from today.'], ['Automatic', 'only shows your note, for tasks that run by themselves.'], ['Log', 'records reboots, shutdowns, incidents, updates and notes with a time. Marking a reboot or update schedule as done adds a log entry.']])}
    ${box('Notes &amp; commands', [['Entries', 'free text for anything you want to keep and copy: location, serial number, warranty, the Docker compose YAML or useful commands. Add as many entries as you like, each with its own title. On the host card every entry is its own collapsible section with a Copy button, so only the ones you open are shown. In the Edit form, drag the ⠿ handle to change the order (or focus it and use the up and down arrow keys).']])}
    ${box('Data', [['Data Config', 'export a JSON backup (restorable) or a readable Markdown inventory. Notes and commands are included.'], ['Import', '“Replace all” replaces everything stored. “Add new hosts” keeps your data and adds only the hosts (matched by name), networks and connections that are not here yet.'], ['Last backup', 'Data Config shows the date you last exported a JSON backup from this browser.'],['Undo', 'deleting a host, a log entry or a connection shows an Undo button for a few seconds.'], ['Several tabs', 'changes saved in another tab are loaded here automatically. If a dialog is open, saving is blocked until you close it, so an old copy never overwrites newer data.'], ['Reset', 'deletes everything after typing RESET.']])}
    <div class="modal-actions"><button class="btn" data-close>Close</button></div>`);
}

const dataSummary = () => `${plural(hosts.length, 'host')}, ${plural(networks.length, 'network')} and ${plural(links.length, 'connection')}`;
function backupText() {
  const d = lastExport();
  if (!d) return 'No backup has been exported from this browser yet.';
  const n = dayNum(today()) - dayNum(d);
  return `Last backup: ${d} (${n <= 0 ? 'today' : plural(n, 'day') + ' ago'}).`;
}
function openData() {
  openModal(`${modalHead('Data Config')}
    <p>${plural(hosts.length, 'host')} stored in this browser.</p>
    <div class="hint">Configuration auto-saves to your browser. ${backupText()}</div>
    <div class="modal-actions"><button class="btn accent" id="exportBtn">Export JSON backup</button><button class="btn" id="mdBtn">Export readable (Markdown)</button><button class="btn" id="importBtn">Import JSON</button></div>
    <div id="importStep" class="callout warn hide"><div><b>Replace all</b> erases everything currently stored (${dataSummary()}) and loads the file instead. Export a backup first if you might need it.<br><b>Add new hosts</b> keeps your data and only adds the hosts, networks and connections from the file that are not here yet (hosts are matched by name).</div>
    <div class="modal-actions"><button class="btn accent" id="importMerge">Add new hosts…</button><button class="btn danger" id="importPick">Replace all…</button><button class="btn" id="importCancel">Cancel</button></div></div>
    <div class="danger-zone"><h3 style="color:var(--error-color);margin-top:0">Danger Zone</h3>
    <button class="btn danger" id="resetBtn">Reset all data</button>
    <div id="resetStep" class="hide"><h4 class="danger-title">Reset Config?</h4><div class="callout err">This permanently erases ${dataSummary()} from this browser. It cannot be undone.</div>
    <div class="field"><label for="resetInput">Type RESET to confirm:</label><input id="resetInput" autocomplete="off"></div>
    <button class="btn danger" id="resetConfirm" disabled>Erase Everything</button></div></div>
    <div class="modal-actions"><button class="btn" data-close>Close</button></div>`);
}
