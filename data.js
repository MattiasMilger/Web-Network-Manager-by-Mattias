/* ===== Constants and state ===== */
/* Saved-data format: every save writes SCHEMA. To change the format, bump SCHEMA and add
   MIGRATIONS[<previous version>] (see "Data model"). A build never overwrites newer data. */
const STORE = { hosts: 'netmanager.hosts', layout: 'netmanager.layout', links: 'netmanager.links', networks: 'netmanager.networks', schema: 'netmanager.schema', backup: 'netmanager.backup', theme: 'netmanager.theme', exported: 'netmanager.exported' };
const UNDO_DURATION = 6000;
const SCHEMA = 4;
const MESSAGE_DURATION_SHORT = 2000, MESSAGE_DURATION_LONG = 3500;
const SCHEMES = ['http', 'https', 'ssh', 'rdp', 'vnc', 'smb', 'ftp', 'url'];
const DEF = { http: 80, https: 443, ssh: 22, rdp: 3389, vnc: 5900, smb: 445, ftp: 21 };
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/, URL_RE = /^(https?|ssh|rdp|vnc|smb|ftp):\/\//i;
const $ = s => document.querySelector(s);
let hosts = [], layout = { net: '' }, links = [], networks = [], mapNet = '', activeTag = '', view = { net: '', multi: false };
let modalSave = null, dirty = false, downOnBackdrop = false, deleteArmed = false, editingId = null, mapDraft = { from: '', label: '', editId: '', net: '' };
let storageLocked = false, pendingBackup = null, unreadableData = false, lastFocus = null, searchTimer = 0;
let staleTab = false, undoFn = null, importMode = 'replace';  /* staleTab: another tab saved while a dialog was open here */

/* ===== Utilities ===== */
function showMessage(message, type = 'error') {
  const area = $('#message-area');
  undoFn = null;
  area.textContent = message;
  area.className = `message-area ${type}`;
  const box = area.parentElement.getBoundingClientRect(), pin = box.top < 0;  /* keep the banner visible when the page is scrolled down */
  area.classList.toggle('pinned', pin);
  area.style.left = pin ? box.left + 'px' : ''; area.style.right = pin ? document.documentElement.clientWidth - box.right + 'px' : '';
  if (area.timeoutId) clearTimeout(area.timeoutId);
  const d = (type === 'success' || type === 'info') ? MESSAGE_DURATION_SHORT : MESSAGE_DURATION_LONG;
  area.timeoutId = setTimeout(() => area.classList.add('hidden'), d);
}
/* Success banner with an Undo button; fn puts the removed item back */
function showUndo(message, fn) {
  showMessage(message, 'success');
  const area = $('#message-area'), b = document.createElement('button');
  b.className = 'btn sm'; b.dataset.undo = ''; b.textContent = 'Undo';
  area.append(b); undoFn = fn;
  clearTimeout(area.timeoutId);
  area.timeoutId = setTimeout(() => { area.classList.add('hidden'); undoFn = null; }, UNDO_DURATION);
}
const lastExport = () => { try { const v = localStorage.getItem(STORE.exported); return DATE_RE.test(v || '') ? v : ''; } catch { return ''; } };
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const str = (v, n = 200) => String(v ?? '').slice(0, n).trim();
const today = () => new Date().toLocaleDateString('sv-SE');
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const dayNum = s => Math.round(Date.parse(s) / 864e5);
let hlQuery = '', hlRegex = null;
/* Highlights on the raw text and escapes each piece, so searching "lt" or "amp" can never cut an HTML entity in half */
function hl(text, q) {
  const raw = String(text ?? '');
  if (!q) return esc(raw);
  if (q !== hlQuery) { hlQuery = q; hlRegex = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'); }
  let out = '', last = 0;
  raw.replace(hlRegex, (m, i) => { out += esc(raw.slice(last, i)) + `<mark class="search-highlight">${esc(m)}</mark>`; last = i + m.length; return m; });
  return out + esc(raw.slice(last));
}
async function copyText(v) {
  if (v == null) return;
  try {
    if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(v);
    else {  /* plain http pages have no clipboard API */
      const t = document.createElement('textarea'); t.value = v; t.style.cssText = 'position:fixed;opacity:0';
      document.body.appendChild(t); t.select(); const ok = document.execCommand('copy'); t.remove(); if (!ok) throw new Error();
    }
    showMessage(v.length > 60 ? 'Copied to clipboard' : `Copied ${v}`, 'info');
  } catch { showMessage('Could not access the clipboard.'); }
}
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
function dl(name, text, type) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
const isIp = v => /^(\d{1,3}\.){3}\d{1,3}$/.test(v) ? v.split('.').every(o => +o <= 255) : (v.includes(':') && /^[0-9a-f:.]+$/i.test(v));
const isDns = v => /^[a-z0-9_]([a-z0-9_-]*[a-z0-9_])?(\.[a-z0-9_]([a-z0-9_-]*[a-z0-9_])?)*$/i.test(v);
/* IPv4 subnet maths (plain numbers, so no 32-bit sign issues) */
const ip4 = v => /^(\d{1,3}\.){3}\d{1,3}$/.test(v) && v.split('.').every(o => +o <= 255) ? v.split('.').reduce((a, o) => a * 256 + +o, 0) : null;
const ipStr = n => [24, 16, 8, 0].map(k => Math.floor(n / 2 ** k) % 256).join('.');
function parseCidr(v) {
  const m = String(v ?? '').trim().match(/^(\d{1,3}(?:\.\d{1,3}){3})\/(\d{1,2})$/), p = m ? +m[2] : -1, a = m ? ip4(m[1]) : null;
  if (a === null || p > 32) return null;
  const size = 2 ** (32 - p), start = Math.floor(a / size) * size;
  return { start, size, p, end: start + size - 1 };
}
const inNet = (c, ip) => { const n = ip4(ip); return !!c && n !== null && n >= c.start && n <= c.end; };
const NETCOL = ['#3498db', '#e67e22', '#9b59b6', '#1abc9c', '#e84393', '#f1c40f'], DASH = ['', '7 4', '2 4', '9 3 2 3', '4 4', '12 4'];
const STD_NETS = ['192.168.1.0/24', '192.168.0.0/24', '10.0.0.0/24', '172.16.0.0/24'];  /* most common home subnets; the first is the default */
const parseMonthDays = v => [...new Set((Array.isArray(v) ? v : String(v ?? '').split(/[^\d]+/)).map(Number).filter(n => Number.isInteger(n) && n >= 1 && n <= 31))].sort((a, b) => a - b);

/* ===== Data model: validation, migrations, storage ===== */
const cleanAddrs = list => (Array.isArray(list) ? list : []).map(a => {
  let ip = str(a?.ip, 100), dns = str(a?.dns, 100);
  if (ip && !isIp(ip)) { if (!dns) dns = ip; ip = ''; }
  if (dns && !isDns(dns)) dns = '';
  return { net: str(a?.net, 30) || 'LAN', ip, dns };
}).filter(a => a.ip || a.dns);
const cleanSchedules = list => (Array.isArray(list) ? list : []).slice(0, 10).map(x => ({
  name: str(x?.name, 40) || 'Schedule', mode: x?.mode === 'auto' ? 'auto' : 'manual',
  repeat: x?.repeat === 'month' && parseMonthDays(x?.monthDays).length ? 'month' : 'days', monthDays: parseMonthDays(x?.monthDays),
  days: Number(x?.days) > 0 ? Math.min(Math.floor(Number(x.days)), 3650) : '',
  start: DATE_RE.test(x?.start || '') ? x.start : '', last: DATE_RE.test(x?.last || '') ? x.last : '', note: str(x?.note, 100)
}));
function cleanEndpoint(e) {
  if (!e || !e.scheme) return null;
  const scheme = SCHEMES.includes(e.scheme) ? e.scheme : 'http', port = str(e.port, 300), path = str(e.path, 200);
  return {
    label: str(e.label, 50), scheme,
    port: scheme === 'url' ? (URL_RE.test(port) ? port : '') : (/^\d{1,5}$/.test(port) ? port : ''),
    path: scheme === 'ssh' ? (/^[\w.-]+$/.test(path) ? path : '') : path
  };
}
const cleanLog = list => (Array.isArray(list) ? list : []).map(l => ({ t: str(l?.t, 16), type: str(l?.type, 12) || 'note', text: str(l?.text, 300) })).filter(l => l.t).slice(-100);

/* Notes (and the former commands) are one list of { title, text }. A plain string (schema 1 and older) becomes one entry. */
const docsFromText = (v, title) => typeof v === 'string' ? (v.trim() ? [{ title, text: v }] : []) : (Array.isArray(v) ? v : []);
const cleanDocs = (v, def) => docsFromText(v, def).slice(0, 40).map(d => ({ title: str(d?.title, 60), text: String(d?.text ?? '').slice(0, 20000) }))
  .filter(d => d.title || d.text.trim()).map(d => ({ ...d, title: d.title || def }));

const cleanNetworks = list => { const seen = new Set(); return (Array.isArray(list) ? list : []).map(n => { const c = parseCidr(n?.cidr); return { name: str(n?.name, 30), cidr: c ? `${ipStr(c.start)}/${c.p}` : '', note: str(n?.note, 100) }; }).filter(n => n.name && !seen.has(n.name) && seen.add(n.name)).slice(0, 50); };
function sanitize(h) {
  return {
    id: str(h.id || uid(), 40), name: str(h.name, 100), emoji: str(h.emoji, 16), role: str(h.role, 50), os: str(h.os, 100),
    lang: str(h.lang, 40), hardware: str(h.hardware, 100), group: str(h.group, 50), addrs: cleanAddrs(h.addrs),
    tags: [...new Set((Array.isArray(h.tags) ? h.tags : []).map(t => str(t, 30)).filter(Boolean))].slice(0, 20),
    endpoints: (Array.isArray(h.endpoints) ? h.endpoints : []).map(cleanEndpoint).filter(Boolean),
    schedules: cleanSchedules(h.schedules), log: cleanLog(h.log),
    notes: cleanDocs(h.notes, 'Notes')
  };
}
function sanitizeLinks(a, hs = hosts) {
  const ids = new Set(hs.map(h => h.id));
  return (Array.isArray(a) ? a : []).map(l => ({ id: str(l?.id || uid(), 40), from: str(l?.from, 40), to: str(l?.to, 40), label: str(l?.label, 40), net: str(l?.net, 30) }))
    .filter(l => ids.has(l.from) && ids.has(l.to) && l.from !== l.to).slice(0, 300);
}
function sanitizeLayout(l) { return { net: typeof l?.net === 'string' ? l.net.slice(0, 30) : '' }; }
function normalize(d) {
  const hs = (Array.isArray(d.hosts) ? d.hosts : []).filter(h => h && typeof h === 'object').map(sanitize);
  return { hosts: hs, layout: sanitizeLayout(d.layout), links: sanitizeLinks(d.links, hs), networks: cleanNetworks(d.networks) };
}

/* Schema 0 = data saved before versioning: ip/dns fields, "target" endpoints, upd/days/last,
   login/install fields and "restart" log entries. */
function legacyEndpoint(e, addrs) {
  const label = str(e.label, 50), t = str(e.target, 300);
  if (!t) return null;
  const m = t.match(/^:?(\d{1,5})(\/.*)?$/);
  if (m) return { label, scheme: [443, 8443].includes(+m[1]) ? 'https' : 'http', port: m[1], path: m[2] || '' };
  const full = /^[a-z][a-z0-9+.-]*:\/\//i.test(t) ? t : 'http://' + t;
  try {
    const u = new URL(full), sc = u.protocol.slice(0, -1);
    if (SCHEMES.includes(sc) && sc !== 'url' && addrs.some(a => [a.ip, a.dns.toLowerCase()].includes(u.hostname.toLowerCase())))
      return { label, scheme: sc, port: u.port, path: sc === 'ssh' ? '' : (u.pathname === '/' ? '' : u.pathname) + u.search };
  } catch {}
  return { label, scheme: 'url', port: full, path: '' };
}
function migrateHostV0(h) {
  const addrs = Array.isArray(h.addrs) ? h.addrs : [{ net: 'LAN', ip: h.ip, dns: h.dns }];
  const upd = h.upd || (h.days || h.last ? { on: true, days: h.days, last: h.last } : null), known = cleanAddrs(addrs);
  return {
    ...h, addrs,
    schedules: Array.isArray(h.schedules) ? h.schedules : upd && upd.on ? [{ name: 'Updates', ...upd }] : [],
    notes: [h.login ? 'Login: ' + str(h.login, 200) : '', h.install ? 'Installed via: ' + str(h.install, 60) : '', String(h.notes ?? '')].filter(Boolean).join('\n'),
    log: (Array.isArray(h.log) ? h.log : []).map(l => l && /^\s*restart\s*$/i.test(l.type) ? { ...l, type: 'reboot' } : l),
    endpoints: (Array.isArray(h.endpoints) ? h.endpoints : []).map(e => e && !e.scheme ? legacyEndpoint(e, known) : e)
  };
}
/* Schema 1 = notes and commands were single text fields; schema 2 = each a list of titled entries; schema 3 = one merged list (notes); schema 4 = a list of networks with optional subnets. */
const MIGRATIONS = {
  0: d => ({ ...d, hosts: d.hosts.map(migrateHostV0) }),
  1: d => ({ ...d, hosts: d.hosts.map(h => ({ ...h, notes: docsFromText(h.notes, 'Notes'), runbook: docsFromText(h.runbook, 'Commands & routines') })) }),
  2: d => ({ ...d, hosts: d.hosts.map(({ runbook, ...h }) => ({ ...h, notes: [...docsFromText(h.notes, 'Notes'), ...docsFromText(runbook, 'Commands & routines')] })) }),
  3: d => ({ ...d, networks: [...new Set(d.hosts.flatMap(h => (Array.isArray(h.addrs) ? h.addrs : []).map(a => str(a?.net, 30) || 'LAN')))].map(name => ({ name, cidr: '', note: '' })) })
};
function migrate(d, from) {
  for (let v = from; v < SCHEMA; v++) d = MIGRATIONS[v](d);
  return d;
}

function loadStore() {
  const get = k => { try { return localStorage.getItem(k); } catch { return null; } };
  const parse = s => { try { return JSON.parse(s); } catch { return null; } };
  const version = Number(get(STORE.schema)) || 0, raw = { hosts: get(STORE.hosts), layout: get(STORE.layout), links: get(STORE.links), networks: get(STORE.networks) };
  let d = { hosts: parse(raw.hosts), layout: parse(raw.layout), links: parse(raw.links), networks: parse(raw.networks) };
  unreadableData = raw.hosts !== null && !Array.isArray(d.hosts);
  d.hosts = Array.isArray(d.hosts) ? d.hosts.filter(h => h && typeof h === 'object') : [];
  if (version > SCHEMA) storageLocked = true;
  else if (version < SCHEMA) {
    d = migrate(d, version);
    if (raw.hosts || raw.layout || raw.links) pendingBackup = { schema: version, savedAt: nowStamp(), ...raw };
  }
  /* Unreadable hosts would be overwritten by the next save, so keep the raw text in the backup key first */
  if (unreadableData && !storageLocked) pendingBackup = { ...(pendingBackup || { schema: version, savedAt: nowStamp(), ...raw }), reason: 'unreadable' };
  return d;
}
function boot() {
  const d = normalize(loadStore());
  hosts = d.hosts; layout = d.layout; links = d.links; networks = d.networks;
  if (storageLocked) showMessage('This data was saved by a newer version of the app.\nIt is shown read-only. Update the page to edit it.', 'warning');
  else if (unreadableData) showMessage('Saved hosts could not be read.\nThe raw data is kept in netmanager.backup once you save.', 'warning');
}
const STALE_MSG = 'The data was changed in another tab.\nClose this dialog to load the latest version, then make your change again.';
const blocked = () => {
  if (storageLocked) showMessage('Read-only: the saved data comes from a newer version of this app.', 'warning');
  else if (staleTab) showMessage(STALE_MSG, 'warning');
  return storageLocked || staleTab;
};
/* Another tab saved: reload so this tab never overwrites newer data with its old copy */
function reloadFromStorage() {
  staleTab = false;
  boot(); render();
}
function runSave() { if (modalSave && !blocked()) modalSave(); }
function saveHosts() {
  if (storageLocked) { showMessage('Saving is disabled: the saved data comes from a newer version of this app.'); return false; }
  if (staleTab) { showMessage(STALE_MSG, 'warning'); return false; }
  try {
    if (pendingBackup) { try { localStorage.setItem(STORE.backup, JSON.stringify(pendingBackup)); } catch {} pendingBackup = null; }
    localStorage.setItem(STORE.hosts, JSON.stringify(hosts));
    localStorage.setItem(STORE.layout, JSON.stringify(layout));
    localStorage.setItem(STORE.links, JSON.stringify(links));
    localStorage.setItem(STORE.networks, JSON.stringify(networks));
    localStorage.setItem(STORE.schema, String(SCHEMA));
    return true;
  } catch {
    showMessage('Could not save: browser storage is full or blocked.\nExport a backup from Data Config.');
    return false;
  }
}

/* ===== Domain logic ===== */
const nets = () => [...new Set([...networks.map(n => n.name), ...hosts.flatMap(h => h.addrs.map(a => a.net))])];
const netDef = name => networks.find(n => n.name === name);
/* The network a connection runs over: set explicitly, else the one network both hosts share, else '' (unknown or several) */
const linkNet = (l, byId) => { if (l.net) return l.net; const a = byId.get(l.from), b = byId.get(l.to), c = [...new Set(a.addrs.map(x => x.net).filter(n => b.addrs.some(y => y.net === n)))]; return c.length === 1 ? c[0] : ''; };
function nextFree(name) {
  const c = parseCidr(netDef(name)?.cidr); if (!c || c.size < 4) return '';
  const taken = new Set(hosts.flatMap(h => h.addrs.filter(a => a.net === name).map(a => ip4(a.ip))));
  for (let n = c.start + 1; n < c.end; n++) if (!taken.has(n)) return ipStr(n);
  return '';
}
const curNet = () => nets().includes(layout.net) ? layout.net : '';
const defNet = () => curNet() || nets()[0] || 'LAN';
const pickAddr = (h, net = curNet()) => h.addrs.find(a => a.net === net) || h.addrs[0];
const nowStamp = () => new Date().toLocaleString('sv-SE').slice(0, 16).replace(' ', 'T');
function epUrl(e, host) {
  if (e.scheme === 'url') return URL_RE.test(e.port) ? e.port : null;
  if (!host) return null;
  const hh = host.includes(':') ? `[${host}]` : host, p = e.port && +e.port !== DEF[e.scheme] ? ':' + e.port : '';
  if (e.scheme === 'ssh') return `ssh://${e.path ? e.path + '@' : ''}${hh}${p}`;
  return `${e.scheme}://${hh}${p}${e.path ? (/^[/?]/.test(e.path) ? e.path : '/' + e.path) : ''}`;
}
const sshCmd = (e, host) => `ssh ${e.port && +e.port !== 22 ? '-p ' + e.port + ' ' : ''}${e.path ? e.path + '@' : ''}${host}`;
const ord = n => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
const toStr = n => new Date(n * 864e5).toISOString().slice(0, 10);
function nextMonthly(days, after) {
  const a = new Date(after * 864e5);
  for (let k = 0; k < 14; k++) {
    const y = a.getUTCFullYear(), m = a.getUTCMonth() + k, len = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    const c = days.map(d => Date.UTC(y, m, Math.min(d, len)) / 864e5).filter(x => x > after).sort((p, q) => p - q);
    if (c.length) return c[0];
  }
  return null;
}
function schedInfo(s) {
  const n = s.note ? `, ${s.note}` : '', d = +s.days, t = dayNum(today()), M = s.repeat === 'month' && s.monthDays.length ? s.monthDays : null;
  const mtxt = M ? `on the ${M.map(ord).join(', ')} of each month` : '';
  const diff = x => { const k = x - t; return k < 0 ? `overdue by ${-k} day${k === -1 ? '' : 's'}` : k === 0 ? 'due today' : `due in ${k} day${k === 1 ? '' : 's'}`; };
  const cls = x => x - t < 0 ? 'err' : x - t <= 7 ? 'warn' : 'ok';
  if (s.mode === 'auto') return { cls: '', text: `automatic${mtxt ? ', ' + mtxt : ''}${n}` + (M ? `, next ${toStr(nextMonthly(M, t - 1))}` : s.start && dayNum(s.start) > t ? `, starting ${s.start}` : '') + (s.last ? ` (last ${s.last})` : '') };
  if (M) { const x = nextMonthly(M, s.last ? dayNum(s.last) : s.start ? dayNum(s.start) - 1 : t - 1); return { cls: cls(x), text: `${diff(x)}, ${toStr(x)} (${mtxt}${s.last ? `, last ${s.last}` : ''})${n}` }; }
  if (s.last && d) { const x = dayNum(s.last) + d; return { cls: cls(x), text: `${diff(x)} (every ${d} days, last ${s.last})${n}` }; }
  if (s.last) return { cls: '', text: `manual, last ${s.last}${n}` };
  if (s.start) { const x = dayNum(s.start); return { cls: cls(x), text: `first run ${diff(x)} (${s.start}${d ? `, then every ${d} days` : ''})${n}` }; }
  return { cls: d ? 'warn' : '', text: `manual${d ? `, every ${d} days` : ''}, no start date${n}` };
}
const RANK = { '': 0, ok: 1, warn: 2, err: 3 };
function toMarkdown() {
  let o = `# Network inventory\n\nExported ${today()}, ${hosts.length} host${hosts.length === 1 ? '' : 's'}.\n`;
  hosts.forEach(h => {
      const f = (k, v) => v ? `- **${k}:** ${v}\n` : '', A = h.addrs[0];
      o += `\n## ${h.emoji ? h.emoji + ' ' : ''}${h.name}\n\n` + f('Role', h.role) + f('OS', [h.os, h.lang].filter(Boolean).join(', ')) + f('Hardware', h.hardware) + f('Tags', h.tags.join(', '));
      h.addrs.forEach(a => { o += f(a.net, [a.ip, a.dns].filter(Boolean).join(' / ')); });
      h.endpoints.forEach(e => { o += f(e.label || e.scheme, epUrl(e, A.dns || A.ip)); });
      h.schedules.forEach(sc => { o += f(sc.name, (sc.mode === 'auto' ? 'automatic' : 'manual') + (sc.repeat === 'month' ? `, on the ${sc.monthDays.map(ord).join(', ')} of each month` : sc.days ? `, every ${sc.days} days` : '') + (sc.start ? `, from ${sc.start}` : '') + (sc.last ? `, last ${sc.last}` : '') + (sc.note ? `, ${sc.note}` : '')); });
      h.notes.forEach(n => { const nt = n.text.trim(); if (nt) o += `\n**${n.title}**\n\n` + '```\n' + nt + '\n```\n'; });
      if (h.log.length) o += '\n**Log**\n\n' + h.log.slice().sort((a, b) => a.t < b.t ? 1 : -1).map(l => `- ${l.t.replace('T', ' ')} ${l.type}${l.text ? ': ' + l.text : ''}`).join('\n') + '\n';
  });
  if (networks.length) o += '\n## Networks\n\n' + networks.map(n => `- **${n.name}:** ${n.cidr || 'no subnet'}${n.note ? ' (' + n.note + ')' : ''}`).join('\n') + '\n';
  const nm = new Map(hosts.map(h => [h.id, h.name]));
  if (links.length) o += '\n## Connections\n\n' + links.map(l => `- ${nm.get(l.from)} → ${nm.get(l.to)}${l.label ? ': ' + l.label : ''}${l.net ? ' [' + l.net + ']' : ''}`).join('\n') + '\n';
  return o;
}
