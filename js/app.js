import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { getAuth, onAuthStateChanged, signInAnonymously, sendSignInLinkToEmail, isSignInWithEmailLink, signInWithEmailLink, signInWithEmailAndPassword, signOut } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { getFirestore, doc, collection, onSnapshot, setDoc, deleteDoc, getDoc, updateDoc, arrayUnion, writeBatch } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { firebaseConfig, OWNER_EMAIL, ROOT, MEETING } from './config.js';

const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = n => Math.round(n || 0).toLocaleString('is-IS');
const pct = (a, b) => b ? (a / b * 100).toLocaleString('is-IS', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '%' : '–';
const nk = s => String(s || '').replace(/\D/g, '');
const fkt = s => { s = nk(s); return s.length === 10 ? s.slice(0, 6) + '-' + s.slice(6) : s };
const when = t => t ? new Date(t).toLocaleString('is-IS', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const R = a => a[Math.random() * a.length | 0];

function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('on'), 2800) }

if (String(firebaseConfig.apiKey).startsWith('SETJA')) {
  $('#app').innerHTML = '<main class="wrap"><div class="card"><h2>Kerfið er ekki tengt Firebase</h2><p>Opnaðu <code>js/config.js</code> og settu inn <code>firebaseConfig</code> úr Firebase Console og þitt netfang í <code>OWNER_EMAIL</code>. Sjá README.md.</p></div></main>';
  throw new Error('config');
}

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const rootDoc = doc(db, ROOT, MEETING);
const dref = (c, id) => c === 'cfg' ? rootDoc : doc(db, ROOT, MEETING, c, id);
const cref = c => collection(db, ROOT, MEETING, c);

/* ---------- ástand ---------- */
const COLS = ['cfg', 'users', 'regs', 'access', 'items', 'ballots', 'votes', 'log', 'arch'];
const S = {}; COLS.forEach(c => S[c] = {});
const SPADE = '<svg viewBox="0 0 100 120" aria-hidden="true"><path d="M50 4C38 26 6 44 6 70c0 15 11 25 24 25 7 0 13-3 17-8-2 11-7 20-15 27h36c-8-7-13-16-15-27 4 5 10 8 17 8 13 0 24-10 24-25C94 44 62 26 50 4z" fill="currentColor"/></svg>';
const ICON = 'data:image/svg+xml,' + encodeURIComponent(SPADE.replace('currentColor', '#17171c').replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" '));
const DEF = { company: 'Spaðaásarnir ehf.', kt: '', meeting: 'Hluthafafundur Spaðaásanna ehf.', date: '', place: '', format: 'hybrid', url: '', brand: '#17171c', logo: '', icon: '', reg: '', screen: '', total: 0, own: 0 };
const cfg = () => ({ ...DEF, ...(S.cfg.main || {}) });
const CH = { ja: 'Já', nei: 'Nei', hja: 'Sitja hjá' };
const FMT = { stadur: 'Á staðnum', net: 'Á netinu', hybrid: 'Hybrid' };
const PST = { eigin: 'Eigin hlutir', bid: 'Umboð í yfirferð', ok: 'Umboð skráð', nei: 'Umboð afturkallað' };
const ROLES = [['admin', 'Admin'], ['starfsmenn', 'Starfsmenn'], ['fundarstjori', 'Fundarstjóri'], ['gestur', 'Fundargestur']];
const RL = { admin: 'Admin', starf: 'Starfsmaður fundar', fstj: 'Fundarstjóri' };
const ACC = { admin: ['admin', 'starfsmenn', 'fundarstjori', 'skjar'], starf: ['starfsmenn'], fstj: ['fundarstjori', 'skjar'] };
const LOGIN = { sso: 'Netfang (síðar Microsoft)', eid: 'Rafræn skilríki' };
const TYP = { yn: 'Já / Nei / Sitja hjá', cand: 'Stjórnarkjör', cum: 'Stjórnarkjör – margfeldiskosning' };
const isC = i => i?.type === 'cand' || i?.type === 'cum';
const MAJ = { half: 'Einfaldur meirihluti', 23: '2/3 greiddra atkvæða og mætts hlutafjár' };
const SUBS = { admin: ['users', 'regs', 'access', 'items', 'ballots', 'votes', 'log', 'arch'], starf: ['regs', 'access', 'items', 'ballots'], fstj: ['access', 'items', 'ballots'], '': ['items'] };

let user = null, ROLE = '', authReady = false, ready = false, pending = false, lastV = 'admin', asU = '';
let T = { admin: 'uppsetning', starfsmenn: 'yfirlit' }, F = { q: '', reps: [], pname: '', pkt: '', rq: '', open: {}, show: {}, pq: '', pk: '' };
let G = { page: 0, vm: {}, id: '', acc: null, votes: {} };
try { Object.assign(T, JSON.parse(sessionStorage.getItem('hf_t') || '{}')); G.id = sessionStorage.getItem('hf_g') || ''; asU = sessionStorage.getItem('hf_as') || '' } catch (e) { }

/* ---------- skrif ---------- */
// Firestore leyfir ekki fylki inni í fylki: hluthafaskráin er geymd sem listi af hlutum.
const enc = (c, d) => c === 'regs' && d && Array.isArray(d.rows) ? { ...d, rows: d.rows.map(x => ({ k: x[0], n: x[1], a: x[2], s: x[3] })) } : d;
const dec = (c, d) => c === 'regs' && d && Array.isArray(d.rows) ? { ...d, rows: d.rows.map(x => Array.isArray(x) ? x : [x.k, x.n, x.a, x.s]) } : d;
async function put(c, id, d) { if (c === 'cfg') S.cfg.main = d; else S[c][id] = d; schedule(); try { await setDoc(dref(c, id), enc(c, d)) } catch (e) { toast('Vistun mistókst: ' + (e.code || e.message)); console.warn(c, id, e) } }
async function del(c, id) { delete S[c][id]; schedule(); try { await deleteDoc(dref(c, id)) } catch (e) { toast('Eyðing mistókst: ' + (e.code || e.message)) } }
async function many(ops) {
  ops.forEach(o => { if (o[0] === 'del') delete S[o[1]][o[2]]; else S[o[0]][o[1]] = o[2] }); schedule();
  for (let i = 0; i < ops.length; i += 400) { const b = writeBatch(db); ops.slice(i, i + 400).forEach(o => o[0] === 'del' ? b.delete(dref(o[1], o[2])) : b.set(dref(o[0], o[1]), enc(o[0], o[2]))); try { await b.commit() } catch (e) { toast('Vistun mistókst: ' + (e.code || e.message)); console.warn(e) } }
}
const setCfg = ch => put('cfg', 'main', { ...(S.cfg.main || {}), ...ch });
const crew = () => ['admin', 'starf', 'fstj'].includes(ROLE);
const log = (r, w) => { if (crew()) put('log', uid(), { t: Date.now(), r, w, by: user?.email || '' }) };
const link = h => (cfg().url || (location.origin + location.pathname)).replace(/#.*$/, '') + '#' + h;
async function hid(kt, code) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(MEETING + '|' + nk(kt) + '|' + nk(code))); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('').slice(0, 40) }

/* ---------- útreikningar ---------- */
const reg = () => S.regs[cfg().reg] || null;
let _rm = null, _rk = '';
function regMap() { const r = reg(); const k = cfg().reg + '|' + (r?.at || '') + '|' + cfg().kt + '|' + cfg().company; if (k === _rk) return _rm; _rk = k; _rm = new Map(); (r?.rows || []).forEach(x => _rm.set(nk(x[0]), x)); return _rm }
function isOwn(x) { const c = cfg(); return (c.kt && nk(x[0]) === nk(c.kt)) || String(x[1]).trim().toLowerCase() === c.company.trim().toLowerCase() }
function totals() { const r = reg(); if (!r) { const c = cfg(); return { total: c.total || 0, own: c.own || 0, active: (c.total || 0) - (c.own || 0) } } let t = 0, o = 0; r.rows.forEach(x => { t += +x[3] || 0; if (isOwn(x)) o += +x[3] || 0 }); return { total: t, own: o, active: t - o } }
function info(kt) { kt = nk(kt); for (const a of Object.values(S.access)) { const i = a.repInfo?.[kt]; if (i) return i } return G.acc?.repInfo?.[kt] || null }
function sh(kt) { if (reg()) { const x = regMap().get(nk(kt)); return x && !isOwn(x) ? (+x[3] || 0) : 0 } return info(kt)?.sh || 0 }
const nm = kt => (reg() && regMap().get(nk(kt))?.[1]) || info(kt)?.nm || fkt(kt);
const accs = () => Object.entries(S.access).map(([id, a]) => ({ id, ...a, reps: a.repKts || [] }));
const repSt = (a, k) => nk(k) === nk(a.hkt) ? 'eigin' : (a.prox?.[nk(k)]?.st || 'bid');
const repOk = (a, k) => ['eigin', 'ok'].includes(repSt(a, k));
const accShares = (a, all) => (a.reps || a.repKts || []).reduce((n, k) => n + (all || repOk(a, k) ? sh(k) : 0), 0);
function valid() { const m = new Map(); accs().filter(a => a.present).forEach(a => a.reps.forEach(k => { if (repOk(a, k)) m.set(nk(k), a) })); return m }
function presentShares() { let n = 0; valid().forEach((_, k) => n += sh(k)); return n }
function tally(item) {
  const it = S.items[item] || {}; const vk = valid(), r = { ja: 0, nei: 0, hja: 0, n: 0, s: 0, rows: [], elig: vk.size, ps: 0, cand: (it.cands || []).map(() => 0) }; vk.forEach((_, k) => r.ps += sh(k));
  for (const v of Object.values(S.votes)) {
    if (v.item !== item || !vk.has(nk(v.kt))) continue; const w = sh(v.kt); if (!w) continue; r.n++; r.s += w; r.rows.push({ ...v, w });
    if (v.alloc) { for (const [ix, f] of Object.entries(v.alloc)) if (r.cand[ix] !== undefined) r.cand[ix] += it.type === 'cum' ? w * (it.seats || 1) * f : w }
    else if (v.c in CH) r[v.c] += w
  }
  r.rows.sort((a, b) => b.w - a.w); return r
}
function elected(it, r) { const L = (r.cand || []).map((v, i) => [i, v]).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]); return new Set(L.slice(0, it.seats || 1).map(x => x[0])) }
function choiceTxt(it, v) { if (!v.alloc) return CH[v.c] || ''; const e = Object.entries(v.alloc); return e.length ? e.map(([ix, f]) => (it.cands?.[ix] || '?') + (it.type === 'cum' ? ' ' + Math.round(f * 100) + '%' : '')).join(', ') : 'Autt' }
function voted(item) { const vk = valid(); let n = 0; for (const b of Object.values(S.ballots)) if (b.item === item && vk.has(nk(b.kt))) n++; return { n, elig: vk.size } }
function verdict(i, r) { if (!r.n) return null; const yn = r.ja + r.nei; return i.maj === '23' ? (r.ja >= yn * 2 / 3 && r.ja >= r.ps * 2 / 3) : r.ja > r.nei }
const items = () => Object.entries(S.items).map(([id, i]) => ({ id, ...i })).sort((a, b) => a.ord - b.ord);
const STL = i => i.st === 'open' ? 'Kosning opin' : i.st === 'closed' ? (i.pub ? 'Samþykkt til birtingar' : 'Lokað') : 'Ekki opið';
const stc = i => i.st === 'open' ? 'open' : i.st === 'closed' ? (i.pub ? 'ok' : 'closed') : '';
const holderOf = kt => { kt = nk(kt); return accs().find(a => a.reps.map(nk).includes(kt)) };
function repInfoFor(reps) { const o = {}; reps.forEach(k => o[k] = { nm: nm(k), sh: sh(k) }); return o }

/* ---------- aðgangar og skrá ---------- */
function newCode() { const used = new Set(Object.values(S.access).map(a => a.code)); let c; do { c = String(100000 + (Math.random() * 900000 | 0)) } while (used.has(c)); return c }
async function accessOps(holder, hkt, reps, extra) {
  reps = [...new Set(reps.map(nk))]; const t = reps.find(k => holderOf(k)); if (t) { toast(nm(t) + ' er þegar tengdur aðgangi'); return null }
  const code = newCode(), id = await hid(hkt, code); const prox = {}; reps.forEach(k => { if (k !== nk(hkt)) prox[k] = { st: 'ok', at: Date.now(), by: user?.email || '' } });
  const d = { code, holder, hkt: nk(hkt), repKts: reps, repInfo: repInfoFor(reps), present: false, mode: '', at: 0, uids: [], paper: false, ...extra, prox: { ...prox, ...(extra?.prox || {}) } };
  S.access[id] = d; return { id, code, op: ['access', id, d] }
}
async function createAccess(holder, hkt, reps, extra) { const r = await accessOps(holder, hkt, reps, extra); if (!r) return null; await put('access', r.id, r.op[2]); return r }
function parseReg(txt) { const rows = []; txt.split(/\r?\n/).forEach(l => { if (!l.trim()) return; const sep = l.includes(';') ? ';' : l.includes('\t') ? '\t' : ','; const p = l.split(sep).map(s => s.trim().replace(/^"|"$/g, '')); if (p.length < 4) return; const n = +p[3].replace(/[.\s]/g, '').replace(',', '.'); if (!nk(p[0]) || !isFinite(n)) return; rows.push([nk(p[0]), p[1], p[2], n]) }); return rows }
async function importReg(rows, label) {
  if (!rows.length) { toast('Engar gildar línur fundust'); return }
  const prev = reg(); const pm = new Map((prev?.rows || []).map(x => [x[0], x[3]])); let add = 0, chg = 0; rows.forEach(x => { if (!pm.has(x[0])) add++; else if (pm.get(x[0]) !== x[3]) chg++ });
  const nm2 = new Map(rows.map(x => [x[0], x[3]])); const rm = prev ? prev.rows.filter(x => !nm2.has(x[0])).length : 0; const id = uid(); const v = Object.keys(S.regs).length + 1;
  const vk = new Set(Object.values(S.votes).map(x => nk(x.kt))); let upd = 0; vk.forEach(k => { if (nm2.has(k) && pm.has(k) && pm.get(k) !== nm2.get(k)) upd++ });
  const gone = Object.values(S.votes).filter(x => !nm2.has(nk(x.kt))).length;
  await put('regs', id, { v, at: Date.now(), label: label || '', rows, diff: prev ? { add, chg, rm, upd, arch: gone } : null });
  await setCfg({ reg: id }); const t = totals(); await setCfg({ total: t.total, own: t.own }); await syncRepInfo();
  const n = await archiveMissing(nm2, v);
  log('Admin', 'Hluthafaskrá útgáfa ' + v + ' gerð virk (' + rows.length + ' hluthafar)' + (prev ? ' · ' + upd + ' kjósendur endurvigtaðir · ' + n + ' atkvæði tekin út og geymd' : ''));
  toast('Útgáfa ' + v + ' er virk' + (prev ? ' – ' + upd + ' endurvigtaðir, ' + n + ' atkvæði geymd' : ''))
}
async function syncRepInfo() { const ops = []; for (const [id, a] of Object.entries(S.access)) { const ri = repInfoFor(a.repKts || []); if (JSON.stringify(ri) !== JSON.stringify(a.repInfo)) ops.push(['access', id, { ...a, repInfo: ri }]) } await many(ops) }
async function archiveMissing(keep, v) { const ops = []; const t = Date.now(); for (const [id, x] of Object.entries(S.votes)) { if (keep.has(nk(x.kt))) continue; ops.push(['arch', id + '@' + t, { ...x, vid: id, nm: nm(x.kt), why: 'Ekki á hluthafaskrá útgáfu ' + v, at: t }]); ops.push(['del', 'votes', id]); if (S.ballots[id]) ops.push(['del', 'ballots', id]) } await many(ops); return ops.filter(o => o[0] === 'arch').length }
async function setProx(id, k, st, who) { const a = S.access[id]; await put('access', id, { ...a, prox: { ...(a.prox || {}), [k]: { st, at: Date.now(), by: user?.email || who } } }); log(who, PST[st] + ': ' + nm(k) + ' (umboðsmaður ' + a.holder + ')') }
async function checkin(id, on, who) { const a = S.access[id]; await put('access', id, { ...a, present: on, mode: on ? 'staður' : '', at: on ? Date.now() : 0 }); log(who, (on ? 'Innritun: ' : 'Innritun afturkölluð: ') + a.holder) }
async function removeAccess(id) { const a = S.access[id]; if (!a) return; const ops = [['del', 'access', id]]; (a.repKts || []).forEach(k => items().forEach(i => { const v = i.id + '_' + nk(k); if (S.votes[v]) ops.push(['del', 'votes', v]); if (S.ballots[v]) ops.push(['del', 'ballots', v]) })); await many(ops) }
function voteOps(item, kt, c, acc, src, alloc) { const id = item + '_' + nk(kt), t = Date.now(); const v = { item, kt: nk(kt), c, acc, t, src }; if (alloc) v.alloc = alloc; return [['votes', id, v], ['ballots', id, { item, kt: nk(kt), acc, t, src }]] }

/* ---------- prufugögn ---------- */
const FN = ['Anna', 'Jón', 'Guðrún', 'Sigurður', 'Helga', 'Gunnar', 'Kristín', 'Ólafur', 'Sigríður', 'Einar', 'Margrét', 'Magnús', 'Ragnheiður', 'Stefán', 'Halldóra', 'Björn', 'Ingibjörg', 'Árni', 'Þórunn', 'Kristján', 'Elín', 'Bjarni', 'Hildur', 'Páll', 'Ásta', 'Þór', 'Sólveig', 'Davíð', 'Edda', 'Hrafn'];
const PN = ['Jóns', 'Sigurðar', 'Gunnars', 'Ólafs', 'Einars', 'Magnúsar', 'Stefáns', 'Björns', 'Árna', 'Kristjáns', 'Bjarna', 'Páls', 'Helga', 'Þórs', 'Hrafns'];
const ST = ['Laugavegur', 'Hringbraut', 'Sólvallagata', 'Bárugata', 'Engihlíð', 'Furugrund', 'Lindarbraut', 'Hlíðarvegur', 'Strandgata', 'Austurvegur'];
const TW = ['101 Reykjavík', '105 Reykjavík', '107 Reykjavík', '200 Kópavogi', '210 Garðabæ', '220 Hafnarfirði', '170 Seltjarnarnesi', '600 Akureyri', '800 Selfossi', '230 Reykjanesbæ'];
const FIRM = ['Lífeyrissjóðurinn Hlíð', 'Lífeyrissjóðurinn Varða', 'Sjóður Norðurljósa', 'Fjárfestingafélagið Vík ehf.', 'Eignarhaldsfélagið Klettur ehf.', 'Lífeyrissjóður Austurstrandar', 'Verðbréfasjóðurinn Alda', 'Fjárfestingarsjóðurinn Bylgja', 'Eignastýring Skeljar hf.', 'Lífeyrissjóðurinn Fjörður', 'Hlutabréfasjóðurinn Tindur', 'Sparisjóður Dala'];
const FOR = ['Nordic Value Fund', 'Baltic Growth Partners', 'Harbour Equity Trust', 'Fjord Capital AS', 'Lakeside Pension Fund'];
const rkt = f => { const d = 1 + (Math.random() * 28 | 0), m = String(1 + (Math.random() * 12 | 0)).padStart(2, '0'), y = String(Math.random() * 90 | 0).padStart(2, '0'); return String(d + (f ? 40 : 0)).padStart(2, '0') + m + y + String(1000 + (Math.random() * 9000 | 0)) };
async function sampleReg() {
  const c = cfg(); let kt = nk(c.kt); if (!kt) { kt = '5511264990'; await setCfg({ kt }) }
  const rows = [], used = new Set([kt]); const add = (n, a, s, f) => { let k; do { k = rkt(f) } while (used.has(k)); used.add(k); rows.push([k, n, a, s]) };
  FIRM.forEach(f => add(f, R(ST) + ' ' + (1 + (Math.random() * 40 | 0)) + ', ' + R(TW), Math.round((40 + Math.random() * 160) * 1e6), 1));
  FOR.forEach(f => add(f, 'Erlendur hluthafi', Math.round((5 + Math.random() * 30) * 1e6), 1));
  for (let i = rows.length; i < 999; i++) add(R(FN) + ' ' + R(PN) + (Math.random() < .5 ? 'son' : 'dóttir'), R(ST) + ' ' + (1 + (Math.random() * 60 | 0)) + ', ' + R(TW), Math.round(Math.exp(8 + Math.random() * 6.5)));
  const tot = rows.reduce((a, x) => a + x[3], 0); rows.push([kt, c.company, 'Borgartún 1, 105 Reykjavík', Math.round(tot * .021)]); await importReg(rows, 'Prufugögn')
}
async function sampleAccess() {
  const r = reg(); if (!r) { toast('Lestu fyrst inn hluthafaskrá'); return }
  const pool = r.rows.filter(x => !isOwn(x) && !holderOf(x[0])).sort(() => Math.random() - .5); const fo = pool.filter(x => x[2] === 'Erlendur hluthafi'); const firms = pool.filter(x => /sjóð|ehf|hf\./i.test(x[1])); const ppl = pool.filter(x => !firms.includes(x) && !fo.includes(x));
  const now = Date.now(), ops = []; let n = 0; const go = async (...a) => { const x = await accessOps(...a); if (x) ops.push(x.op); n++ };
  await go('Vörslubankinn hf. – vörsluaðili', rkt(1), fo.slice(0, 4).map(x => x[0]), { present: true, mode: 'rafrænt', at: now });
  for (const f of firms.slice(0, 6)) { const p = n < 5; await go(f[1], f[0], [f[0]], { present: p, mode: p ? (n % 2 ? 'rafrænt' : 'staður') : '', at: p ? now : 0 }) }
  for (let j = 0; j < 3; j++) { const reps = ppl.splice(0, 2 + j).map(x => x[0]); const prox = {}; if (j < 2) reps.forEach(k => prox[k] = { st: 'ok', at: now, by: 'Starfsmenn' }); await go(['Ragnar Lögmaður', 'Hulda Lögmaður', 'Ari Umboðsmaður'][j], rkt(0), reps, { present: true, mode: 'staður', at: now, prox }) }
  for (const p of ppl.slice(0, 50 - n)) { const pr = Math.random() < .85; await go(p[1], p[0], [p[0]], { present: pr, mode: pr ? (Math.random() < .65 ? 'staður' : 'rafrænt') : '', at: pr ? now : 0 }) }
  await many(ops); toast(ops.length + ' prufuaðgangar stofnaðir')
}
async function sampleItems() {
  const L = [['Ársreikningur 2025 staðfestur', 'Tillaga stjórnar um staðfestingu ársreiknings félagsins fyrir árið 2025.', 'pre', 'half'], ['Ráðstöfun hagnaðar og arðgreiðsla', 'Stjórn leggur til að greiddur verði arður til hluthafa samkvæmt fundarboði.', 'pre', 'half'], ['Heimild til kaupa á eigin hlutum', 'Tillaga um heimild stjórnar til að kaupa allt að 10% af hlutafé félagsins.', 'after', 'half'], ['Breyting á samþykktum', 'Tillaga um breytingu á 4. grein samþykkta félagsins.', 'after', '23'], ['Kjör stjórnar', 'Kjósa skal fimm stjórnarmenn. Sjö eru í framboði.', 'after', 'cum']];
  const b = items().length; await many(L.map((x, i) => ['items', uid() + i, x[3] === 'cum' ? { t: x[0], d: x[1], open: x[2], maj: 'half', type: 'cum', seats: 5, cands: ['Arna Björk Sigurðardóttir', 'Baldur Einarsson', 'Elísabet Hrund Ólafsdóttir', 'Gísli Már Jónsson', 'Hanna Rún Pálsdóttir', 'Jóhann Örn Stefánsson', 'Katrín Ýr Magnúsdóttir'], st: 'draft', pub: false, res: null, ord: b + i } : { t: x[0], d: x[1], open: x[2], maj: x[3], type: 'yn', st: 'draft', pub: false, res: null, ord: b + i }]))
}
async function simulate() { const ops = []; const vk = valid(); items().filter(i => i.st === 'open').forEach(i => vk.forEach((a, k) => { if (S.votes[i.id + '_' + k] || Math.random() < .2) return; const r = Math.random(); ops.push(...voteOps(i.id, k, r < .78 ? 'ja' : r < .9 ? 'nei' : 'hja', a.id, 'app')) })); await many(ops); toast(ops.length ? ops.length / 2 + ' atkvæði hermd' : 'Ekkert opið mál til að herma') }

/* ---------- útlit ---------- */
function brand() { const c = cfg(); document.documentElement.style.setProperty('--brand', /^#[0-9a-f]{6}$/i.test(c.brand) ? c.brand : '#17171c'); let l = document.querySelector('link[rel=icon]'); if (!l) { l = document.createElement('link'); l.rel = 'icon'; document.head.appendChild(l) } l.href = c.icon && c.icon.startsWith('data:image/') ? c.icon : ICON }
function logoTag() { const c = cfg(); const own = c.logo && c.logo.startsWith('data:image/'); return own ? '<img class="logo" src="' + esc(c.logo) + '" alt="' + esc(c.company) + '">' : '<span class="lg">' + SPADE + '<span>' + esc(c.company.replace(/\s+(ehf|hf|ohf|slf)\.?$/i, '')) + '</span></span>' }
function qrSvg(url) { if (!window.qrcode) return '<p class="mute sm">QR-kóði hleðst…</p>'; const q = qrcode(0, 'M'); q.addData(url); q.make(); return q.createSvgTag({ cellSize: 6, margin: 0, scalable: true }) }

/* ---------- birting ---------- */
function view() { const h = location.hash.slice(1); if (h === 'skjar') return 'skjar'; if (h.startsWith('gestur')) return 'gestur'; return ROLES.some(r => r[0] === h) ? h : (ROLE ? (ACC[ROLE]?.[0] || 'gestur') : 'gestur') }
function schedule() { if (!ready) return; const a = document.activeElement; if (a && /INPUT|TEXTAREA|SELECT/.test(a.tagName) && a.type !== 'checkbox' && a.type !== 'radio' && a.closest('#app')) { pending = true; return } pending = false; render() }
document.addEventListener('focusout', () => setTimeout(() => { if (pending) schedule() }, 50));
const asUser = () => ROLE === 'admin' && asU && S.users[asU] ? S.users[asU] : null;
const effRole = () => asUser()?.role || ROLE;
function allowed(v) { if (v === 'gestur') return true; const r = effRole(); return !!r && ACC[r].includes(v) }
function roles(v) {
  const u = asUser(); const r = effRole();
  return '<nav class="roles" aria-label="Hlutverk"><span>' + (u ? 'Skoðar sem ' + esc(u.name) + ' · ' + RL[u.role] + ':' : ROLE ? esc(user?.email || '') + ' · ' + RL[ROLE] + ':' : 'Kosningakerfi:') + '</span>' + ROLES.filter(x => x[0] === 'gestur' || (r && ACC[r].includes(x[0]))).map(x => '<a href="#' + x[0] + '" class="' + (v === x[0] ? 'on' : '') + '">' + x[1] + '</a>').join('') + (r && ACC[r].includes('skjar') ? '<a href="#skjar">Skjár ↗</a>' : '') +
    (u ? '<button class="asx" data-a="asStop">Hætta að skoða sem</button>' : ROLE ? '<button class="asx" data-a="signout">Útskrá</button>' : '<a href="#admin" style="margin-inline-start:auto">Innskráning starfsmanna</a>') + '</nav>'
}
function staffLogin(v) {
  if (user && !user.isAnonymous && !ROLE) return roles(v) + '<main class="wrap"><div class="card"><h2>Enginn aðgangur</h2><p class="mute">' + esc(user.email) + ' er ekki skráð sem notandi. Biddu admin um að bæta þér við undir Notendur og hlutverk.</p><button class="btn" data-a="signout">Skrá út</button></div></main>';
  if (ROLE) { const r = effRole(); return roles(v) + '<main class="wrap"><div class="card"><h2>Enginn aðgangur</h2><p class="mute">Hlutverkið ' + esc(RL[r]) + ' hefur ekki aðgang að þessum hluta.</p><a class="btn p" href="#' + ACC[r][0] + '">Opna ' + esc(ROLES.find(x => x[0] === ACC[r][0])?.[1] || 'Skjár') + '</a></div></main>' }
  const waiting = (() => { try { return localStorage.getItem('hf_mail') } catch (e) { return '' } })();
  return roles(v) + '<main class="wrap" style="max-width:520px"><form class="card" data-f="mail" style="display:grid;gap:12px"><h2>Innskráning starfsmanna</h2><p class="mute sm" style="margin:0">Admin, starfsmenn fundar og fundarstjóri skrá sig inn með lykilorði, eða fá sendan innskráningarhlekk í tölvupósti.</p><label>Netfang<input name="email" type="email" autocomplete="email" required value="' + esc(waiting || '') + '"></label><label>Lykilorð<input name="pw" type="password" autocomplete="current-password"></label><button class="btn p" name="how" value="pw">Skrá inn</button><div class="or">eða</div><button class="btn" name="how" value="link" formnovalidate>Senda innskráningarhlekk í tölvupósti</button>' + (waiting ? '<p class="note">Hlekkur var sendur á ' + esc(waiting) + '. Opnaðu hann í þessum vafra.</p>' : '') + '</form></main>'
}
function render() {
  brand(); const v = view(), app = $('#app');
  if (!authReady) { app.innerHTML = '<p style="padding:40px;text-align:center" class="mute">Tengist…</p>'; return }
  if (v !== 'gestur' && !allowed(v)) { app.innerHTML = staffLogin(v); return }
  if (v === 'skjar') { app.innerHTML = screen(); return }
  lastV = v;
  const head = roles(v);
  if (v === 'gestur') { app.innerHTML = head + guest(); return }
  const P = {
    admin: [[['uppsetning', 'Uppsetning og útlit'], ['dagskra', 'Dagskrá og kosningar'], ['skra', 'Hluthafaskrá'], ['adgangar', 'Aðgangar og umboð'], ['notendur', 'Notendur og hlutverk'], ['log', 'Atvikaskrá']], { uppsetning: aSetup, notendur: aUsers, dagskra: aItems, skra: aReg, adgangar: () => accPanel('Admin'), log: aLog }],
    starfsmenn: [[['yfirlit', 'Yfirlit'], ['umbod', 'Umboð'], ['adgangar', 'Bókaðir og aðgangar'], ['nidurstodur', 'Niðurstöður']], { yfirlit: sOver, umbod: sProx, adgangar: () => accPanel('Starfsmenn'), nidurstodur: sRes }]
  }[v];
  if (!P) { app.innerHTML = head + top() + '<main class="wrap">' + chair() + '</main>'; return }
  const t = P[1][T[v]] ? T[v] : P[0][0][0];
  app.innerHTML = head + top() + '<div class="tabs" role="tablist">' + P[0].map(x => '<button role="tab" data-a="tab" data-v="' + v + '" data-id="' + x[0] + '" class="' + (t === x[0] ? 'on' : '') + '">' + x[1] + '</button>').join('') + '</div><main class="wrap">' + P[1][t]() + '</main>'
}
function top() { const c = cfg(); return '<div class="top">' + logoTag() + '<div><div class="meet">' + esc(c.meeting) + '</div><div class="mute sm">' + esc(c.date || 'Dagsetning ekki skráð') + (c.place ? ' · ' + esc(c.place) : '') + ' · ' + FMT[c.format] + '</div></div></div>' }
function kpis() {
  const t = totals(), A = accs(), P = A.filter(a => a.present), ps = presentShares();
  return '<div class="kpis"><div class="card kpi"><span class="mute sm">Mæting (virkir hlutir)</span><b>' + pct(ps, t.active) + '</b><span class="sm mute num">' + fmt(ps) + ' af ' + fmt(t.active) + '</span></div>' +
    '<div class="card kpi"><span class="mute sm">Skráðir inn / bókaðir</span><b>' + P.length + ' / ' + A.length + '</b><span class="sm mute">' + P.filter(a => a.mode === 'staður').length + ' á staðnum · ' + P.filter(a => a.mode === 'rafrænt').length + ' rafrænt</span></div>' +
    '<div class="card kpi"><span class="mute sm">Hluthafar með gilt atkvæði</span><b>' + valid().size + '</b><span class="sm mute">' + A.reduce((n, a) => n + a.reps.filter(k => repSt(a, k) === 'nei').length, 0) + ' umboð afturkölluð</span></div>' +
    '<div class="card kpi"><span class="mute sm">Eigin hlutir (óvirkir)</span><b>' + pct(t.own, t.total) + '</b><span class="sm mute num">' + fmt(t.own) + ' hlutir</span></div></div>'
}
function bars(r, big) { const s = r.s || 0; return '<div class="bars">' + ['ja', 'nei', 'hja'].map(k => '<div class="bar"><span>' + CH[k] + '</span><span class="tr"><i style="width:' + (s ? r[k] / s * 100 : 0) + '%;background:var(--' + k + ')"></i></span><span class="num r">' + pct(r[k], s) + (big ? '<small>' + fmt(r[k]) + ' hlutir</small>' : ' <span class="mute sm">' + fmt(r[k]) + '</span>') + '</span></div>').join('') + '</div>' }
function verdTag(i, r) { const v = r.verd ?? verdict(i, r); return v === null || v === undefined ? '' : '<span class="verd ' + (v ? 'y' : 'n') + '">' + (v ? 'Samþykkt' : 'Fellt') + '</span> <span class="mute sm">' + MAJ[i.maj || 'half'] + ' – til viðmiðunar</span>' }
function candBars(it, r, big) {
  const tot = (r.cand || []).reduce((a, b) => a + b, 0); const el = elected(it, r); const L = (it.cands || []).map((n, i) => [i, n, r.cand?.[i] || 0]).sort((a, b) => b[2] - a[2]);
  return '<div class="bars">' + L.map(([i, n, v]) => '<div class="bar cb"><span>' + esc(n) + (el.has(i) ? ' <span class="chip ok">Kjörin(n)</span>' : '') + '</span><span class="tr"><i style="width:' + (tot ? v / tot * 100 : 0) + '%;background:var(--ja)"></i></span><span class="num r">' + pct(v, tot) + (big ? '<small>' : ' <span class="mute sm">') + fmt(v) + ' atkv.' + (big ? '</small>' : '</span>') + '</span></div>').join('') + '</div>'
}
function resultBlock(i, r, big) { if (isC(i)) return candBars(i, r, big) + (big ? '' : '<div class="sm mute">' + TYP[i.type] + ' · ' + (i.seats || 1) + ' sæti · til viðmiðunar</div>'); return bars(r, big) + (big ? '' : '<div>' + verdTag(i, r) + '</div>') }
function vline(i, r) { if (isC(i)) { const el = [...elected(i, r)].map(ix => i.cands[ix]); return el.length ? '<div class="res" style="font-size:clamp(22px,2.8vw,40px)">Kjörin: ' + el.map(esc).join(', ') + '</div>' : '' } const v = r.verd; return v === null || v === undefined ? '' : '<div class="res">' + (v ? 'Tillagan er samþykkt' : 'Tillagan er felld') + '</div>' }
function topList() {
  const r = reg(); if (!r) return ''; const t = totals(); const rep = new Map(); accs().forEach(a => a.reps.forEach(k => rep.set(nk(k), a)));
  const rows = r.rows.filter(x => !isOwn(x)).sort((a, b) => b[3] - a[3]); const top = rows.slice(0, 50); const ts = new Set(top.map(x => x[0]));
  const line = x => { const a = rep.get(x[0]); const st = a ? (a.present ? (repOk(a, x[0]) ? 'in' : 'nei') : 'bok') : ''; return '<tr class="' + (st === 'in' ? 'here' : '') + '"><td class="mk">' + (st === 'in' ? '<span class="yes" aria-label="Mætt">✓</span>' : st === 'bok' ? '<span class="mute sm">Bókaður</span>' : st === 'nei' ? '<span class="chip no">Afturkallað</span>' : '') + '</td><td>' + esc(x[1]) + '</td><td class="sm">' + (a ? (nk(a.hkt) === x[0] ? 'Sjálf(ur)' : esc(a.holder)) : '') + '</td><td class="r num">' + fmt(x[3]) + '</td><td class="r num">' + pct(x[3], t.active) + '</td></tr>' };
  const others = rows.filter(x => !ts.has(x[0]) && rep.has(x[0])); let tsh = 0, tin = 0, nin = 0; top.forEach(x => { tsh += x[3]; if (rep.get(x[0])?.present) { tin += x[3]; nin++ } });
  return '<div class="card"><div class="row sp"><h2>50 stærstu hluthafar</h2><span class="mute sm">' + nin + ' af ' + top.length + ' mættir · ' + pct(tin, tsh) + ' af hlutum þeirra</span></div><div class="scroll"><table class="stack tl"><thead><tr><th>Mætt</th><th>Hluthafi</th><th>Fulltrúi</th><th class="r">Hlutir</th><th class="r">% af virkum</th></tr></thead><tbody>' + top.map(line).join('') +
    '<tr class="sep"><td colspan="5"><b>Aðrir skráðir á fundinn (' + others.length + ')</b></td></tr>' + (others.map(line).join('') || '<tr><td colspan="5" class="mute">Engir minni hluthafar skráðir.</td></tr>') + '</tbody></table></div></div>'
}
function present() {
  const t = totals(); const rows = accs().filter(a => a.present).map(a => ({ a, s: accShares(a) })).sort((x, y) => y.s - x.s);
  return '<div class="scroll"><table class="stack"><thead><tr><th>Nafn</th><th>Mætir fyrir</th><th class="r">Hlutir</th><th class="r">% af virkum</th><th>Mæting</th></tr></thead><tbody>' +
    (rows.map(({ a, s }) => '<tr><td><b>' + esc(a.holder) + '</b></td><td class="sm">' + a.reps.map(k => esc(nm(k)) + (repSt(a, k) === 'bid' ? ' <span class="chip">í yfirferð</span>' : repSt(a, k) === 'nei' ? ' <span class="chip no">hafnað</span>' : '')).join(', ') + '</td><td class="r num">' + fmt(s) + '</td><td class="r num">' + pct(s, t.active) + '</td><td class="sm">' + esc(a.mode) + ' <span class="mute">' + when(a.at) + '</span></td></tr>').join('') || '<tr><td colspan="5" class="mute">Enginn skráður inn enn.</td></tr>') + '</tbody></table></div>'
}

/* ---------- admin ---------- */
function aSetup() {
  const c = cfg(); const url = link('gestur-salur');
  return ''+
    '<div class="grid2"><form class="card" data-f="look" style="display:grid;gap:12px"><h2>Fundur</h2><label>Heiti fundar<input name="meeting" value="' + esc(c.meeting) + '"></label><div class="grid2" style="gap:12px"><label>Dagsetning og tími<input name="date" value="' + esc(c.date) + '" placeholder="t.d. 12. mars 2027 kl. 16:00"></label><label>Fundarstaður<input name="place" value="' + esc(c.place) + '" placeholder="t.d. Harpa, Kaldalón"></label></div>' +
    '<div><div class="sm" style="margin-bottom:6px">Fundarform</div><div class="seg">' + Object.entries(FMT).map(([k, l]) => '<label><input type="radio" name="format" value="' + k + '" ' + (c.format === k ? 'checked' : '') + '>' + l + '</label>').join('') + '</div><p class="note" style="margin-top:8px">Á staðnum: innskráning í gegnum QR telst mæting á staðnum. Á netinu: innskráning telst rafræn mæting. Hybrid: QR á staðnum og hlekkur í tölvupósti greinast í sundur.</p></div>' +
    '<label>Heiti félags<input name="company" value="' + esc(c.company) + '"></label><label>Kennitala félags <span class="mute sm">– greinir eigin bréf</span><input name="kt" value="' + esc(fkt(c.kt)) + '" inputmode="numeric"></label>' +
    '<label>Slóð kosningasíðu <span class="mute sm">– notuð í QR og boðum</span><input name="url" value="' + esc(c.url) + '" placeholder="' + esc(location.origin + location.pathname) + '"></label>' +
    '<label>Aðallitur</label><div class="row"><input type="color" class="swatch" name="brandc" value="' + esc(c.brand) + '"><input name="brand" value="' + esc(c.brand) + '" style="max-width:140px"></div><button class="btn p">Vista</button></form>' +
    '<div style="display:grid;gap:20px"><div class="card" style="display:grid;gap:12px"><h2>Merki</h2><div class="row" style="padding:16px;border:1px dashed var(--line);border-radius:12px">' + logoTag() + '</div><label>Merki með nafni<input type="file" accept="image/png,image/svg+xml,image/jpeg,image/webp" data-a="upLogo"></label><label>Tákn fyrir flipa<input type="file" accept="image/png,image/svg+xml,image/jpeg,image/webp" data-a="upIcon"></label><div class="row"><button class="btn" data-a="resetLook">Endurstilla sjálfgefið útlit</button></div></div>' +
    '<div class="card" style="display:grid;gap:12px"><h2>QR-kóði fundarins</h2><div class="row" style="align-items:flex-start"><div class="qr">' + qrSvg(url) + '</div><div style="flex:1 1 200px"><p class="sm" style="margin-top:0">Einn sameiginlegur kóði fyrir salinn. Fundargestir skrá sig inn með kennitölu og 6 stafa kóða.</p><p class="sm mute" style="overflow-wrap:anywhere">' + esc(url) + '</p><p class="sm">Hlekkur í tölvupósti: <span class="mute" style="overflow-wrap:anywhere">' + esc(link('gestur')) + '</span></p></div></div></div></div></div>'
}
function aItems() {
  const L = items(), c = cfg();
  return '<div class="card"><div class="row sp"><div><h2>Dagskrá og kosningar</h2><p class="mute sm" style="margin:4px 0 0">Admin opnar og lokar kosningu og samþykkir niðurstöðu til birtingar. Fundarstjóri setur hana síðan á skjá. Mál merkt „Forkosning“ má opna fyrir fund.</p></div><div class="row"><button class="btn d" data-a="wipeVotes">Hreinsa kosningu</button></div></div><div class="legend"><span><i class="lg-d"></i>Ekki hafin</span><span><i class="lg-o"></i>Kosning stendur yfir</span><span><i class="lg-c"></i>Kosningu lokið</span><span><i class="lg-s"></i>Í sýningu á skjá</span></div></div>' +
    (L.map((i, n) => {
      const r = tally(i.id); const op = F.show[i.id]; return '<div class="card item st-' + i.st + (c.screen === i.id ? ' onscr' : '') + '"><div class="hd"><h3>' + (n + 1) + '. ' + esc(i.t) + '</h3><span class="chip ' + stc(i) + '">' + STL(i) + '</span><span class="chip">' + (i.open === 'pre' ? 'Forkosning' : 'Eftir umræður') + '</span><span class="chip">' + TYP[i.type || 'yn'] + (isC(i) ? ' · ' + (i.seats || 1) + ' sæti' : '') + '</span>' + (c.screen === i.id ? '<span class="chip" style="background:#d93025;color:#fff">Í sýningu</span>' : '') + '</div>' +
        (i.d ? '<p class="mute" style="margin:0">' + esc(i.d) + '</p>' : '') +
        '<div class="row sm"><b class="num">Kosið: ' + r.n + ' af ' + r.elig + '</b><span class="mute">hluthöfum · ' + fmt(r.s) + ' hlutir · ' + pct(r.s, r.ps) + ' mætts hlutafjár</span>' + (isC(i) ? '' : '<label class="row" style="margin-inline-start:auto">Meirihluti <select data-a="maj" data-id="' + i.id + '" style="width:auto;min-height:36px">' + Object.entries(MAJ).map(([k, l]) => '<option value="' + k + '" ' + ((i.maj || 'half') === k ? 'selected' : '') + '>' + l + '</option>').join('') + '</select></label>') + '</div>' + resultBlock(i, r) +
        '<div class="row">' + (i.st !== 'open' ? '<button class="btn s p" data-a="st" data-id="' + i.id + '" data-v="open">' + (i.st === 'closed' ? 'Opna aftur' : 'Opna kosningu') + '</button>' : '<button class="btn s p" data-a="st" data-id="' + i.id + '" data-v="closed">Loka kosningu</button>') +
        (i.st === 'closed' ? '<button class="btn s ' + (i.pub ? '' : 'g') + '" data-a="pub" data-id="' + i.id + '">' + (i.pub ? 'Afturkalla birtingu' : 'Samþykkja til birtingar') + '</button>' : '') +
        '<button class="btn s" data-a="bids" data-id="' + i.id + '">' + (op ? 'Fela sundurliðun' : 'Hver kaus hvað') + '</button><button class="btn s" data-a="mv" data-id="' + i.id + '" data-v="-1" aria-label="Færa upp">↑</button><button class="btn s" data-a="mv" data-id="' + i.id + '" data-v="1" aria-label="Færa niður">↓</button><button class="btn s d" data-a="delItem" data-id="' + i.id + '">Eyða dagskrárlið</button></div>' +
        (op ? '<div class="scroll"><p class="note">Trúnaðarupplýsingar: aðeins admin getur lesið þær úr gagnagrunninum. Skoðun er skráð í atvikaskrá.</p><table class="stack"><thead><tr><th>Nafn</th><th>Kennitala</th><th class="r">Hlutir</th><th>Atkvæði</th><th>Greitt af</th><th>Leið</th></tr></thead><tbody>' + (r.rows.map(v => '<tr><td>' + esc(nm(v.kt)) + '</td><td class="num">' + esc(fkt(v.kt)) + '</td><td class="r num">' + fmt(v.w) + '</td><td><b>' + esc(choiceTxt(i, v)) + '</b></td><td class="sm">' + esc(S.access[v.acc]?.holder || '') + '</td><td class="sm">' + (v.src === 'bréf' ? 'Bréflegt' : 'Rafrænt') + ' <span class="mute">' + when(v.t) + '</span></td></tr>').join('') || '<tr><td colspan="6" class="mute">Engin atkvæði.</td></tr>') + '</tbody></table></div>' : '') + '</div>'
    }).join('') || '<div class="card mute">Engin mál á dagskrá. <button class="btn s" data-a="sampleItems">Setja inn prufudagskrá</button></div>') +
    '<div class="grid2"><form class="card" data-f="addItem" style="display:grid;gap:10px"><h3>Nýtt dagskrármál</h3><input name="t" placeholder="Heiti máls" required><textarea name="d" rows="2" placeholder="Lýsing eða tillaga (valfrjálst)"></textarea><select name="o"><option value="pre">Má opna í forkosningu fyrir fund</option><option value="after">Opnast eftir umræður á fundi</option></select>' +
    '<label class="sm">Tegund kosningar<select name="ty" data-a="ty">' + Object.entries(TYP).map(([k, l]) => '<option value="' + k + '">' + l + '</option>').join('') + '</select></label>' +
    '<div class="cf" hidden style="display:grid;gap:10px"><textarea name="cands" rows="5" placeholder="Frambjóðendur, einn í hverri línu"></textarea><label class="sm">Fjöldi sæta<input name="seats" type="number" min="1" max="15" value="5"></label><p class="note">Stjórnarkjör: hver hluthafi velur allt að jafnmarga frambjóðendur og sætin eru og hver fær öll atkvæði hans. Margfeldiskosning: atkvæði eru hlutir × sæti og má skipta á frambjóðendur að vild.</p></div>' +
    '<label class="sm mf">Meirihluti<select name="m">' + Object.entries(MAJ).map(([k, l]) => '<option value="' + k + '">' + l + '</option>').join('') + '</select></label><button class="btn p">Bæta við</button></form>' +
    '<form class="card" data-f="paper" style="display:grid;gap:10px"><h3>Skrá bréfleg atkvæði</h3><p class="mute sm" style="margin:0">Fyrir atkvæði sem berast á pappír, í málum með já, nei eða sitja hjá. Hluthafinn telst mættur með bréflegu atkvæði.</p>' +
    (F.pk ? '<div class="pill">' + esc(nm(F.pk)) + ' · ' + fmt(sh(F.pk)) + '<button type="button" data-a="pkClear" aria-label="Fjarlægja">×</button></div>' + L.filter(i => !isC(i)).map(i => '<label class="sm">' + esc(i.t) + '<select name="v_' + i.id + '"><option value="">— ekki tekin afstaða —</option>' + Object.entries(CH).map(([k, l]) => '<option value="' + k + '">' + l + '</option>').join('') + '</select></label>').join('') + '<button class="btn p">Skrá bréfleg atkvæði</button>' :
      '<input data-a="pq" value="' + esc(F.pq) + '" placeholder="Leita að hluthafa"><div class="hits" id="phits">' + hits(F.pq, 'pick') + '</div>') + '</form></div>'
}
function aReg() {
  const r = reg(), t = totals(), c = cfg(); const V = Object.entries(S.regs).sort((a, b) => b[1].v - a[1].v); const own = (r?.rows || []).filter(isOwn);
  return '<div class="grid2"><div class="card"><h2>Virk hluthafaskrá</h2>' + (r ? '<p class="mute sm">Útgáfa ' + r.v + ' · ' + when(r.at) + (r.label ? ' · ' + esc(r.label) : '') + '</p><table><tbody><tr><td>Hluthafar</td><td class="r num">' + fmt(r.rows.length) + '</td></tr><tr><td>Heildarhlutir</td><td class="r num">' + fmt(t.total) + '</td></tr><tr><td>Eigin hlutir ' + esc(c.company) + '</td><td class="r num">' + fmt(t.own) + '</td></tr><tr><td><b>Virkir hlutir</b></td><td class="r num"><b>' + fmt(t.active) + '</b></td></tr></tbody></table>' +
    (own.length ? '' : '<p class="note">Engin eigin bréf fundust. Skráðu kennitölu félagsins undir Uppsetning.</p>') : '<p class="mute">Engin skrá lesin inn.</p>') + '<p class="note" style="margin-top:12px">Ný útgáfa uppfærir atkvæðavægi strax og tekur út, en geymir, atkvæði hluthafa sem eru ekki lengur á skránni.</p></div>' +
    '<form class="card" data-f="import" style="display:grid;gap:10px"><h2>Lesa inn nýja útgáfu</h2><p class="mute sm" style="margin:0">Ein lína á hvern hluthafa: kennitala; nafn; heimilisfang; fjöldi hluta.</p><input type="file" accept=".csv,.txt,.tsv" data-a="file"><textarea name="txt" rows="5" placeholder="5511264990;Spaðaásarnir ehf.;Borgartún 1, 105 Reykjavík;12500000"></textarea><input name="label" placeholder="Athugasemd, t.d. Staða á fundardegi"><div class="row"><button class="btn p">Lesa inn og virkja</button><button type="button" class="btn" data-a="sampleReg">Prufulisti (1.000)</button></div></form></div>' +
    (V.length ? '<div class="card"><h2>Útgáfur</h2><div class="scroll"><table class="stack"><thead><tr><th>Útgáfa</th><th>Lesin inn</th><th class="r">Hluthafar</th><th>Breytingar</th><th></th></tr></thead><tbody>' + V.map(([id, x]) => '<tr><td><b>' + x.v + '</b> ' + (id === c.reg ? '<span class="chip open">Virk</span>' : '') + '</td><td>' + when(x.at) + ' <span class="mute sm">' + esc(x.label || '') + '</span></td><td class="r num">' + fmt(x.rows.length) + '</td><td class="sm">' + (x.diff ? x.diff.add + ' nýir · ' + x.diff.chg + ' breyttir · ' + x.diff.rm + ' farnir' + (x.diff.upd != null ? '<div class="mute">' + x.diff.upd + ' kjósendur endurvigtaðir · ' + x.diff.arch + ' atkvæði geymd</div>' : '') : 'Fyrsta útgáfa') + '</td><td>' + (id === c.reg ? '' : '<button class="btn s" data-a="useReg" data-id="' + id + '">Gera virka</button>') + '</td></tr>').join('') + '</tbody></table></div></div>' : '') +
    (r ? '<div class="card"><div class="row sp"><h2>Hluthafar</h2><input data-a="rq" value="' + esc(F.rq) + '" placeholder="Leita að nafni eða kennitölu" style="max-width:320px"></div><div class="scroll"><table class="stack" id="regt"><thead><tr><th>Kennitala</th><th>Nafn</th><th>Heimilisfang</th><th class="r">Hlutir</th><th class="r">% af virkum</th></tr></thead><tbody>' + regRows() + '</tbody></table></div></div>' : '') + archCard()
}
function regRows() { const r = reg(), t = totals(), q = F.rq.trim().toLowerCase(); const L = (r?.rows || []).filter(x => !q || x[1].toLowerCase().includes(q) || x[0].includes(nk(q) || '§')); return L.slice(0, 60).map(x => '<tr><td class="num">' + esc(fkt(x[0])) + '</td><td>' + esc(x[1]) + (isOwn(x) ? ' <span class="chip">Eigin bréf – óvirk</span>' : '') + '</td><td class="sm">' + esc(x[2]) + '</td><td class="r num">' + fmt(x[3]) + '</td><td class="r num">' + (isOwn(x) ? '–' : pct(x[3], t.active)) + '</td></tr>').join('') + '<tr><td colspan="5" class="mute sm">Sýni ' + Math.min(60, L.length) + ' af ' + fmt(L.length) + '</td></tr>' }
function archCard() {
  const L = Object.entries(S.arch).sort((a, b) => b[1].at - a[1].at); if (!L.length) return '';
  return '<details class="card"><summary style="cursor:pointer;min-height:32px"><h2 style="display:inline">Geymd atkvæði (' + L.length + ')</h2></summary><p class="mute sm">Atkvæði hluthafa sem voru ekki á nýrri hluthafaskrá. Þau telja ekki en eru geymd ef eitthvað gerðist óvart.</p><div class="scroll"><table class="stack"><thead><tr><th>Hluthafi</th><th>Mál</th><th>Atkvæði</th><th>Ástæða</th><th></th></tr></thead><tbody>' +
    L.map(([id, x]) => '<tr><td>' + esc(x.nm || nm(x.kt)) + '<div class="mute sm">' + esc(fkt(x.kt)) + '</div></td><td class="sm">' + esc(S.items[x.item]?.t || 'Eytt mál') + '</td><td><b>' + esc(x.alloc ? choiceTxt(S.items[x.item] || {}, x) : CH[x.c]) + '</b></td><td class="sm">' + esc(x.why) + ' <span class="mute">' + when(x.at) + '</span></td><td><button class="btn s" data-a="restore" data-id="' + esc(id) + '">Endurheimta</button></td></tr>').join('') + '</tbody></table></div></details>'
}
function aUsers() {
  const U = Object.entries(S.users).map(([id, u]) => ({ id, ...u })).sort((a, b) => Object.keys(RL).indexOf(a.role) - Object.keys(RL).indexOf(b.role) || a.name.localeCompare(b.name, 'is'));
  const cnt = r => U.filter(u => u.role === r && u.active).length; const COL = [['admin', 'Admin'], ['starfsmenn', 'Starfsmenn'], ['fundarstjori', 'Fundarstjóri'], ['skjar', 'Skjár']];
  return '<div class="grid2"><div class="card"><h2>Hlutverk og aðgangur</h2><div class="scroll"><table class="mx"><thead><tr><th>Hlutverk</th>' + COL.map(c => '<th>' + c[1] + '</th>').join('') + '<th>Virkir</th></tr></thead><tbody>' +
    Object.entries(RL).map(([r, l]) => '<tr><td><b>' + l + '</b></td>' + COL.map(c => '<td>' + (ACC[r].includes(c[0]) ? '<span class="yes" aria-label="Já">✓</span>' : '<span class="mute">–</span>') + '</td>').join('') + '<td class="num">' + cnt(r) + '</td></tr>').join('') + '</tbody></table></div>' +
    '<p class="note" style="margin-top:12px">Eigandi (' + esc(OWNER_EMAIL) + ') er alltaf admin. Aðrir skrá sig inn með netfanginu sem skráð er hér. Öryggisreglur Firestore framfylgja hlutverkunum.</p></div>' +
    '<form class="card" data-f="user" style="display:grid;gap:10px"><h2>Nýr notandi</h2><input name="name" placeholder="Nafn" required><input name="email" type="email" placeholder="Netfang (notað við innskráningu)"><input name="kt" inputmode="numeric" placeholder="Kennitala (fyrir rafræn skilríki síðar)"><div class="grid2" style="gap:10px"><label class="sm">Hlutverk<select name="role">' + Object.entries(RL).map(([k, l]) => '<option value="' + k + '">' + l + '</option>').join('') + '</select></label><label class="sm">Innskráning<select name="login">' + Object.entries(LOGIN).map(([k, l]) => '<option value="' + k + '">' + l + '</option>').join('') + '</select></label></div><label class="row sm"><input type="checkbox" name="once" checked> Aðgangur rennur út að fundi loknum</label><div class="row"><button class="btn p">Bæta við notanda</button></div></form></div>' +
    '<div class="card"><div class="row sp"><h2>Notendur (' + U.length + ')</h2><span class="mute sm">Til að breyta hlutverki: eyddu notandanum og stofnaðu hann aftur. „Skoða sem“ sýnir viðmótið eins og notandinn sér það.</span></div><div class="scroll"><table class="stack"><thead><tr><th>Nafn</th><th>Hlutverk</th><th>Innskráning</th><th>Gildistími</th><th>Staða</th><th></th></tr></thead><tbody>' +
    (U.map(u => '<tr><td><b>' + esc(u.name) + '</b><div class="mute sm">' + esc([u.email, u.kt ? fkt(u.kt) : ''].filter(Boolean).join(' · ')) + '</div></td><td>' + esc(RL[u.role] || '') + '</td><td class="sm">' + (LOGIN[u.login] || '') + '</td><td class="sm">' + (u.once ? 'Þessi fundur' : 'Varanlegur') + '</td><td><label class="row sm"><input type="checkbox" data-a="uact" data-id="' + esc(u.id) + '" ' + (u.active ? 'checked' : '') + '> ' + (u.active ? 'Virkur' : 'Óvirkur') + '</label></td><td><div class="row"><button class="btn s" data-a="asUser" data-id="' + esc(u.id) + '" ' + (u.active ? '' : 'disabled') + '>Skoða sem</button><button class="btn s d" data-a="delUser" data-id="' + esc(u.id) + '">Eyða</button></div></td></tr>').join('') || '<tr><td colspan="6" class="mute">Engir notendur skráðir. Bættu við starfsmönnum og fundarstjóra hér.</td></tr>') + '</tbody></table></div></div>'
}
function aLog() { const L = Object.values(S.log).sort((a, b) => b.t - a.t); return '<div class="card"><h2>Atvikaskrá</h2><p class="mute sm">Opnun og lokun kosninga, birtingar, yfirferð umboða, innritun, notendabreytingar og skoðun á sundurliðun atkvæða.</p><div class="scroll"><table class="stack"><thead><tr><th>Tími</th><th>Hlutverk</th><th>Notandi</th><th>Atvik</th></tr></thead><tbody>' + (L.slice(0, 300).map(x => '<tr><td class="num sm">' + when(x.t) + '</td><td>' + esc(x.r) + '</td><td class="sm">' + esc(x.by || '') + '</td><td>' + esc(x.w) + '</td></tr>').join('') || '<tr><td colspan="4" class="mute">Ekkert skráð.</td></tr>') + '</tbody></table></div></div>' }

/* ---------- aðgangar (admin og starfsmenn) ---------- */
function hits(q, mode) {
  const r = reg(); if (!r) return '<p class="note">Lestu fyrst inn hluthafaskrá.</p>'; q = q.trim().toLowerCase(); if (q.length < 2) return '<p class="mute sm" style="margin:4px 0">Sláðu inn a.m.k. tvo stafi.</p>';
  return r.rows.filter(x => !isOwn(x) && (x[1].toLowerCase().includes(q) || x[0].includes(nk(q) || '§'))).slice(0, 20).map(x => { const tk = holderOf(x[0]); const inl = F.reps.includes(x[0]); return '<button type="button" data-a="' + (mode === 'pick' ? 'pick' : 'addRep') + '" data-id="' + x[0] + '" ' + (tk || inl ? 'disabled' : '') + '><span>' + esc(x[1]) + ' <span class="mute sm">' + esc(fkt(x[0])) + '</span></span><span class="num sm">' + (tk ? 'Með aðgang' : inl ? 'Valinn' : fmt(x[3])) + '</span></button>' }).join('') || '<p class="mute sm">Ekkert fannst.</p>'
}
function repsHtml() { return F.reps.length ? '<div class="sm mute">Mætir fyrir:</div>' + F.reps.map(k => '<span class="pill">' + esc(nm(k)) + ' · ' + fmt(sh(k)) + '<button type="button" data-a="rmRep" data-id="' + k + '" aria-label="Fjarlægja">×</button></span>').join('') : '' }
function accPanel(who) {
  const A = accs().sort((a, b) => a.holder.localeCompare(b.holder, 'is')); const t = totals();
  return '<div class="grid2"><form class="card" data-f="acc" data-w="' + who + '" style="display:grid;gap:10px"><h2>Bóka og tengja umboð</h2><p class="mute sm" style="margin:0">Veldu hluthafa sem aðgangurinn mætir fyrir. Ef umboðsmaður mætir fyrir aðra skráir þú nafn hans og kennitölu. Umboð telst samþykkt við skráningu.</p>' +
    '<input data-a="q" value="' + esc(F.q) + '" placeholder="Leita í hluthafaskrá"><div class="hits" id="hits">' + hits(F.q) + '</div><div id="reps">' + repsHtml() + '</div>' +
    '<details ' + (F.pname ? 'open' : '') + '><summary style="cursor:pointer;min-height:32px">Umboðsmaður eða vörsluaðili</summary><div style="display:grid;gap:8px;margin-top:8px"><input data-a="pname" value="' + esc(F.pname) + '" placeholder="Nafn"><input data-a="pkt" value="' + esc(F.pkt) + '" placeholder="Kennitala (notuð við innskráningu)" inputmode="numeric"><p class="note">Nafnið fyllist út sjálfkrafa ef kennitalan er í hluthafaskránni.</p></div></details><label class="row sm"><input type="checkbox" name="proxok"> Ég hef yfirfarið skriflegt eða rafrænt, dagsett umboð (á við ef mætt er fyrir aðra)</label><div class="row"><button class="btn p">Stofna aðgang</button>' + (who === 'Admin' ? '<button type="button" class="btn" data-a="sampleAcc">50 prufuaðgangar</button>' : '') + '</div></form>' +
    '<div class="card"><h2>Innskráning fundargesta</h2><p class="sm">Hver aðgangur fær 6 stafa kóða. Fundargestur skráir sig inn með kennitölu og kóða. Sami innskráningarmáti gildir fyrir QR-kóða í salnum og hlekk í tölvupósti.</p><p class="note">Kóðinn er ekki geymdur sem lykill í gagnagrunninum; aðgangurinn finnst aðeins með réttri samsetningu kennitölu og kóða.</p></div></div>' +
    '<div class="card"><div class="row sp"><h2>Bókaðir (' + A.length + ')</h2><span class="mute sm">' + A.filter(a => a.present).length + ' skráðir inn</span></div><div class="scroll"><table class="stack"><thead><tr><th>Handhafi</th><th>Mætir fyrir</th><th class="r">Hlutir</th><th>Kóði</th><th>Mæting</th><th></th></tr></thead><tbody>' +
    (A.map(a => '<tr><td><b>' + esc(a.holder) + '</b><div class="mute sm">' + esc(fkt(a.hkt)) + '</div></td><td class="sm">' + a.reps.map(k => { const s = repSt(a, k); return '<div>' + esc(nm(k)) + (s !== 'eigin' ? ' <span class="chip ' + (s === 'ok' ? 'ok' : s === 'nei' ? 'no' : '') + '">' + PST[s] + '</span>' : '') + '</div>' }).join('') + '</td><td class="r num">' + fmt(accShares(a, 1)) + '<div class="mute sm">' + pct(accShares(a, 1), t.active) + '</div></td><td class="num">' + (F.open[a.id] ? '<b>' + esc(a.code) + '</b>' : '<button class="btn s" data-a="reveal" data-id="' + a.id + '">Sýna</button>') + '</td><td><label class="row sm"><input type="checkbox" data-a="here" data-w="' + who + '" data-id="' + a.id + '" ' + (a.present ? 'checked' : '') + '> ' + (a.present ? esc(a.mode) : 'Ekki mætt') + '</label></td><td><div class="row"><button class="btn s" data-a="copyInv" data-id="' + a.id + '">Afrita boð</button>' + (who === 'Admin' ? '<button class="btn s d" data-a="delAcc" data-id="' + a.id + '">Eyða</button>' : '') + '</div></td></tr>').join('') || '<tr><td colspan="6" class="mute">Engir bókaðir.</td></tr>') + '</tbody></table></div></div>'
}

/* ---------- starfsmenn ---------- */
function sOver() { return kpis() + (reg() ? topList() : '<div class="card"><h2>Skráðir inn</h2>' + present() + '</div>') }
function sProx() {
  const L = []; accs().forEach(a => a.reps.forEach(k => { const s = repSt(a, k); if (s !== 'eigin') L.push({ a, k, s }) })); L.sort((x, y) => (x.s === 'bid' ? 0 : 1) - (y.s === 'bid' ? 0 : 1));
  return '<div class="card"><h2>Umboð</h2><p class="mute sm">Umboð telst samþykkt þegar það er skráð, því starfsmaður staðfestir við skráningu að skriflegt eða rafrænt, dagsett umboð liggi fyrir. Hér má afturkalla umboð sem reynist ógilt; atkvæði á bak við það hætta þá að telja.</p><div class="scroll"><table class="stack"><thead><tr><th>Hluthafi</th><th class="r">Hlutir</th><th>Umboðsmaður</th><th>Staða</th><th></th></tr></thead><tbody>' +
    (L.map(({ a, k, s }) => '<tr><td><b>' + esc(nm(k)) + '</b><div class="mute sm">' + esc(fkt(k)) + '</div></td><td class="r num">' + fmt(sh(k)) + '</td><td>' + esc(a.holder) + '<div class="mute sm">' + esc(fkt(a.hkt)) + '</div></td><td><span class="chip ' + (s === 'ok' ? 'ok' : s === 'nei' ? 'no' : '') + '">' + PST[s] + '</span>' + (a.prox?.[k]?.at ? '<div class="mute sm">' + esc(a.prox[k].by || '') + ' ' + when(a.prox[k].at) + '</div>' : '') + '</td><td><div class="row">' + (s === 'ok' ? '<button class="btn s d" data-a="prox" data-id="' + a.id + '" data-k="' + k + '" data-v="nei">Afturkalla</button>' : '<button class="btn s g" data-a="prox" data-id="' + a.id + '" data-k="' + k + '" data-v="ok">Skrá aftur</button>') + '</div></td></tr>').join('') || '<tr><td colspan="5" class="mute">Engin umboð skráð.</td></tr>') + '</tbody></table></div></div>'
}
function sRes() { const L = items().filter(i => i.st === 'closed' && i.pub && i.res); return L.map(i => { const r = i.res; return '<div class="card item"><div class="hd"><h3>' + esc(i.t) + '</h3><span class="chip ok">Niðurstaða birt</span></div><div class="sm mute">' + r.n + ' hluthafar kusu · ' + fmt(r.s) + ' hlutir</div>' + resultBlock(i, r) + '</div>' }).join('') || '<div class="card mute">Engar niðurstöður hafa verið samþykktar til birtingar.</div>' }

/* ---------- fundarstjóri ---------- */
function chair() {
  const c = cfg(); const L = items(); const sc = c.screen === 'qr' ? 'QR-kóði' : c.screen && S.items[c.screen] ? S.items[c.screen].t : 'Mæting';
  return kpis() + '<div class="card"><div class="row sp"><div><h2>Skjár</h2><p class="mute sm" style="margin:4px 0 0">Á skjá núna: <b>' + esc(sc) + '</b></p></div><div class="row"><button class="btn' + (!c.screen || (c.screen !== 'qr' && !S.items[c.screen]) ? ' p' : '') + '" data-a="scr" data-id="">' + (!c.screen ? '✓ ' : '') + 'Sýna mætingu</button><button class="btn' + (c.screen === 'qr' ? ' p' : '') + '" data-a="scr" data-id="qr">' + (c.screen === 'qr' ? '✓ ' : '') + 'Sýna QR-kóða</button><a class="btn p" href="#skjar">Opna skjá</a></div></div></div>' +
    L.map((i, n) => {
      const ok = i.st === 'closed' && i.pub && i.res; const r = i.res; const vt = voted(i.id); return '<div class="card item"><div class="hd"><h3>' + (n + 1) + '. ' + esc(i.t) + '</h3><span class="chip ' + stc(i) + '">' + STL(i) + '</span>' + (c.screen === i.id ? '<span class="chip open">Á skjá</span>' : '') + '</div>' +
        (ok ? '<div class="sm mute">' + r.n + ' hluthafar kusu · ' + fmt(r.s) + ' hlutir</div>' + resultBlock(i, r) + '<div class="row"><button class="btn' + (c.screen === i.id ? ' p' : '') + '" data-a="scr" data-id="' + (c.screen === i.id ? '' : i.id) + '">' + (c.screen === i.id ? '✓ Á skjá – taka af' : 'Setja á skjá') + '</button></div>' :
          i.st === 'open' ? '<p class="sm" style="margin:0">Kosning stendur yfir: <b class="num">' + vt.n + ' af ' + vt.elig + '</b> hafa kosið.</p>' : i.st === 'closed' ? '<p class="sm mute" style="margin:0">Kosningu lokið. Bíður samþykkis admin til birtingar.</p>' : '<p class="sm mute" style="margin:0">Ekki opið.</p>') + '</div>'
    }).join('') +
    '<div class="card"><details><summary style="cursor:pointer;min-height:32px"><b>Hverjir eru mættir (' + accs().filter(a => a.present).length + ')</b></summary>' + present() + '</details></div>'
}

/* ---------- skjár ---------- */
function screen() {
  const c = cfg(), t = totals(), ps = presentShares(); let i = c.screen && S.items[c.screen] ? { id: c.screen, ...S.items[c.screen] } : null; if (i && !(i.st === 'closed' && i.pub && i.res)) i = null;
  const back = '<a class="back" href="#' + (lastV === 'gestur' ? (ACC[effRole()]?.[0] || 'gestur') : lastV) + '">← Til baka</a>';
  const foot = '<footer><div>Mætt hlutafé<b class="num">' + pct(ps, t.active) + '</b></div><div>Skráðir inn<b class="num">' + accs().filter(a => a.present).length + '</b></div></footer>';
  const head = back + '<div class="row sp">' + logoTag() + '<span style="opacity:.85">' + esc(c.meeting) + '</span></div>';
  if (c.screen === 'qr') return '<div class="scr">' + head + '<div class="sb"><div class="qrw"><div class="qr">' + qrSvg(link('gestur-salur')) + '</div><div style="display:grid;gap:16px"><span class="tag" style="justify-self:start">Skráning</span><h1>Skannaðu kóðann til að skrá þig inn og kjósa</h1><p style="font-size:clamp(18px,2vw,28px);opacity:.85;margin:0">Kennitala og 6 stafa kóði.</p></div></div></div>' + foot + '</div>';
  if (!i) return '<div class="scr">' + head + '<div class="sb"><span class="tag" style="justify-self:start">Mæting</span><h1>' + esc(c.meeting) + '</h1><div style="font-size:clamp(48px,9vw,140px);font-weight:800;line-height:1" class="num">' + pct(ps, t.active) + '</div><div style="font-size:clamp(18px,2vw,28px);opacity:.85">virkra hluta eru mættir</div></div>' + foot + '</div>';
  const r = i.res, v = r.verd;
  return '<div class="scr">' + head + '<div class="sb"><span class="tag" style="justify-self:start">Niðurstaða</span><h1>' + esc(i.t) + '</h1>' + resultBlock(i, r, true).replace(/var\(--ja\)/g, '#fff').replace(/var\(--nei\)/g, '#ff8a80').replace(/var\(--hja\)/g, 'rgba(255,255,255,.45)') + vline(i, r) + '</div>' + foot + '</div>'
}

/* ---------- fundargestur ---------- */
let gUnsub = [];
function guestListen() {
  gUnsub.forEach(u => u()); gUnsub = []; G.votes = {};
  if (!G.id) return;
  gUnsub.push(onSnapshot(dref('access', G.id), s => { G.acc = s.exists() ? s.data() : null; if (!G.acc) { G.id = ''; try { sessionStorage.removeItem('hf_g') } catch (e) { } } guestVotes(); schedule() }, e => console.warn('access', e)));
}
let vUnsub = {};
function guestVotes() {
  const a = G.acc; if (!a) return; const want = new Set(); items().forEach(i => (a.repKts || []).forEach(k => want.add(i.id + '_' + nk(k))));
  for (const k of Object.keys(vUnsub)) if (!want.has(k)) { vUnsub[k](); delete vUnsub[k]; delete G.votes[k] }
  want.forEach(k => { if (vUnsub[k]) return; vUnsub[k] = onSnapshot(dref('votes', k), s => { if (s.exists()) G.votes[k] = s.data(); else delete G.votes[k]; schedule() }, e => console.warn('vote', k, e.code)) });
}
const myAcc = () => G.id && G.acc ? { id: G.id, ...G.acc, reps: G.acc.repKts || [] } : null;
const gsh = (a, k) => a.repInfo?.[nk(k)]?.sh || 0, gnm = (a, k) => a.repInfo?.[nk(k)]?.nm || fkt(k);
function guest() {
  const c = cfg(), a = myAcc(); const hd = '<header>' + logoTag() + (a ? '<button class="btn s" data-a="logout">Útskrá</button>' : '') + '</header>';
  if (!a) return '<div class="ph">' + hd + '<div><h1 style="font-size:30px">' + esc(c.meeting) + '</h1><p class="mute" style="margin:6px 0 0">' + esc([c.date, c.place].filter(Boolean).join(' · ')) + '</p></div><form class="card" data-f="login" style="display:grid;gap:12px"><h2>Innskráning</h2><button class="btn" type="button" disabled>Rafræn skilríki – kemur síðar</button><div class="or">eða</div><label>Kennitala<input name="kt" inputmode="numeric" placeholder="000000-0000" autocomplete="off"></label><label>6 stafa kóði<input name="code" inputmode="numeric" maxlength="6" autocomplete="one-time-code" placeholder="Úr boðsbréfi eða frá starfsmanni" style="letter-spacing:.2em"></label><button class="btn p">Skrá inn</button></form>' +
    (ROLE === 'admin' && accs().length ? '<p class="mute sm">Prófun: <button class="btn s" data-a="demoLogin">Skrá inn sem umboðsmaður</button></p>' : '') + '</div>';
  const open = items().filter(i => i.st === 'open'); const N = open.length; if (G.page > N + 1) G.page = N ? N + 1 : 0; if (!N && G.page) G.page = 0;
  const vote = (i, k) => G.votes[i.id + '_' + nk(k)]?.c || ''; const alloc = (i, k) => G.votes[i.id + '_' + nk(k)]?.alloc || null; const has = (i, k) => !!G.votes[i.id + '_' + nk(k)];
  const ok = a.reps.filter(k => repSt(a, k) !== 'nei'); const tot = a.reps.reduce((n, k) => n + gsh(a, k), 0); const act = (c.total || 0) - (c.own || 0);
  let body = '';
  if (G.page === 0) {
    body = '<div class="who"><div class="sm" style="opacity:.8">Velkomin(n) á ' + esc(c.meeting) + '</div><div class="big">' + esc(a.holder) + '</div><div class="num sm">' + fmt(tot) + ' hlutir' + (act ? ' · ' + pct(tot, act) + ' virkra hluta' : '') + '</div><div class="sm" style="margin-top:6px;opacity:.85">Þú mætir fyrir:</div><ul>' + a.reps.map(k => '<li><span>' + esc(gnm(a, k)) + (repSt(a, k) !== 'eigin' ? '<br><span style="opacity:.75;font-size:13px">' + PST[repSt(a, k)] + '</span>' : '') + '</span><span class="num">' + fmt(gsh(a, k)) + '</span></li>').join('') + '</ul></div>' +
      (N ? '<div class="card"><h2>' + N + ' ' + (N === 1 ? 'mál er opið' : 'mál eru opin') + ' til kosningar</h2><p class="mute sm">Eitt mál á hverri síðu. Notaðu örina neðst til að fara á milli.</p><button class="btn p" data-a="pg" data-v="1" style="width:100%">Hefja kosningu</button></div>' : '<div class="card"><h2>Engin kosning opin núna</h2><p class="mute sm" style="margin:0">Síðan uppfærist sjálfkrafa þegar fundarstjóri opnar mál.</p></div>') +
      '<p class="note">Atkvæði þitt sést aðeins af umsjónaraðila kosningakerfisins. Aðrir sjá eingöngu heildarniðurstöður.</p>'
  } else if (G.page <= N) {
    const i = open[G.page - 1]; const vs = ok.map(k => isC(i) ? JSON.stringify(alloc(i, k)) : vote(i, k)); const mode = G.vm[i.id] || (vs.some(v => v !== vs[0]) ? 'each' : 'same'); const cur = vs.every(v => v === vs[0]) ? vs[0] : '';
    body = '<div class="card item"><div class="sm mute">Mál ' + G.page + ' af ' + N + '</div><h2>' + esc(i.t) + '</h2>' + (i.d ? '<p class="mute" style="margin:0">' + esc(i.d) + '</p>' : '') +
      (ok.length > 1 ? '<div class="seg" role="radiogroup"><label><input type="radio" name="vm" data-a="vm" data-id="' + i.id + '" value="same" ' + (mode === 'same' ? 'checked' : '') + '>Eins fyrir alla</label><label><input type="radio" name="vm" data-a="vm" data-id="' + i.id + '" value="each" ' + (mode === 'each' ? 'checked' : '') + '>Mismunandi</label></div>' : '') +
      (isC(i) ? ((mode === 'same' || ok.length < 2) ? ballotC(i, ok, alloc(i, ok[0]), vs.some(v => v !== vs[0]) ? 'Mismunandi atkvæði skráð – val hér gildir fyrir alla umbjóðendur.' : '') : ok.map(k => '<div class="rep"><div class="row sp"><b>' + esc(gnm(a, k)) + '</b><span class="num sm mute">' + fmt(gsh(a, k)) + ' hlutir</span></div>' + ballotC(i, [k], alloc(i, k), '') + '</div>').join('')) : mode === 'same' || ok.length < 2 ? '<div class="vote">' + Object.keys(CH).map(k => '<button class="' + k + (cur === k ? ' on' : '') + '" data-a="vote" data-id="' + i.id + '" data-v="' + k + '">' + CH[k] + '</button>').join('') + '</div><p class="sm mute" style="margin:0">' + (cur ? 'Skráð: ' + CH[cur] + (ok.length > 1 ? ' fyrir alla ' + ok.length : '') + '. Þú getur breytt meðan kosning er opin.' : vs.some(Boolean) ? 'Mismunandi atkvæði skráð – veldu til að kjósa eins fyrir alla.' : 'Ekki kosið.') + '</p>' :
        ok.map(k => { const v = vote(i, k); return '<div class="rep"><div class="row sp"><b>' + esc(gnm(a, k)) + '</b><span class="num sm mute">' + fmt(gsh(a, k)) + ' hlutir</span></div><div class="vote">' + Object.keys(CH).map(x => '<button class="' + x + (v === x ? ' on' : '') + '" data-a="vote" data-id="' + i.id + '" data-k="' + k + '" data-v="' + x + '">' + CH[x] + '</button>').join('') + '</div></div>' }).join('')) +
      (a.reps.some(k => repSt(a, k) === 'bid') ? '<p class="note">Umboð í yfirferð: atkvæði teljast þegar starfsmenn hafa samþykkt umboðið.</p>' : '') + '</div>'
  } else {
    body = '<div class="card"><h2>Yfirlit</h2><p class="mute sm">Atkvæði eru vistuð um leið og þú velur. Þú getur breytt þeim meðan kosning er opin.</p><table><tbody>' + open.map((i, n) => { const vs = ok.map(k => isC(i) ? (has(i, k) ? 'x' : '') : vote(i, k)); const done = vs.every(Boolean); const same = vs.every(v => v === vs[0]); return '<tr><td><button class="btn s" data-a="pg" data-v="' + (n + 1) + '">' + (n + 1) + '</button></td><td>' + esc(i.t) + '</td><td class="r">' + (done ? '<span class="chip ok">' + (isC(i) ? 'Kosið' : same ? CH[vs[0]] : 'Mismunandi') + '</span>' : '<span class="chip no">Ekki lokið</span>') + '</td></tr>' }).join('') + '</tbody></table></div>'
  }
  const doneI = i => ok.every(k => has(i, k));
  const pager = N && G.page > 0 ? '<div class="pager"><div><button data-a="pg" data-v="' + (G.page - 1) + '" aria-label="Fyrra">←</button><div><div class="sm">' + (G.page <= N ? 'Mál ' + G.page + ' af ' + N : 'Yfirlit') + '</div><div class="dots">' + open.map((i, n) => '<i class="' + (G.page === n + 1 ? 'on' : doneI(i) ? 'd' : '') + '"></i>').join('') + '</div></div><button class="p" data-a="pg" data-v="' + (G.page + 1) + '" ' + (G.page > N ? 'disabled' : '') + ' aria-label="Næsta">→</button></div></div>' : '';
  return '<div class="ph">' + hd + body + '</div>' + pager
}
function ballotC(i, kts, al, note) {
  const seats = i.seats || 1, cum = i.type === 'cum'; al = al || {}; const sel = Object.keys(al);
  let h = '<div class="ballot" data-id="' + i.id + '" data-k="' + kts.join(',') + '"><p class="sm mute" style="margin:0">' + (cum ? 'Margfeldiskosning: atkvæði þín eru hlutir × ' + seats + ' sæti. Veldu frambjóðendur; atkvæðum er skipt jafnt nema þú breytir skiptingunni.' : 'Veldu allt að ' + seats + ' frambjóðendur. Hver þeirra fær öll atkvæði þín.') + ' <b>Valið: ' + sel.length + (cum ? '' : ' af ' + seats) + '</b></p><div class="cands">' +
    (i.cands || []).map((n, ix) => { const on = al[ix] !== undefined; return '<div class="cand' + (on ? ' on' : '') + '"><button type="button" data-a="cpick" data-v="' + ix + '">' + (on ? '✓ ' : '') + esc(n) + '</button>' + (cum && on && sel.length > 1 ? '<label class="pc"><input type="number" min="0" max="100" step="1" name="p_' + ix + '" value="' + Math.round(al[ix] * 100) + '" aria-label="Hlutfall"> %</label>' : '') + '</div>' }).join('') + '</div>';
  if (cum && sel.length > 1) h += '<div class="row"><button type="button" class="btn s p" data-a="cumSave">Vista skiptingu</button><button type="button" class="btn s" data-a="cumEven">Skipta jafnt</button></div>';
  return h + (note ? '<p class="note">' + note + '</p>' : '') + '</div>'
}
async function saveAlloc(id, kts, al, msg) { const x = myAcc(); if (!x || S.items[id]?.st !== 'open') return; const ops = []; kts.forEach(k => { ops.push(...voteOps(id, k, 'x', x.id, 'app', al)); G.votes[id + '_' + nk(k)] = { c: 'x', alloc: al } }); render(); await many(ops); toast(msg + (kts.length > 1 ? ' fyrir ' + kts.length : '')) }
async function login(kt, code) {
  kt = nk(kt); code = nk(code); if (kt.length !== 10 || code.length !== 6) { toast('Sláðu inn 10 stafa kennitölu og 6 stafa kóða'); return }
  if (!user) await signInAnonymously(auth);
  const id = await hid(kt, code); let s;
  try { s = await getDoc(dref('access', id)) } catch (e) { toast('Tenging mistókst: ' + (e.code || e.message)); return }
  if (!s.exists()) { toast('Kennitala og kóði passa ekki saman'); return }
  const x = s.data(), f = cfg().format; const ch = { uids: arrayUnion(auth.currentUser.uid) };
  if (!x.present) Object.assign(ch, { present: true, mode: f === 'stadur' ? 'staður' : f === 'net' ? 'rafrænt' : (location.hash === '#gestur-salur' ? 'staður' : 'rafrænt'), at: Date.now() });
  try { await updateDoc(dref('access', id), ch) } catch (e) { toast('Innskráning mistókst: ' + (e.code || e.message)); return }
  G.id = id; G.page = 0; G.vm = {}; try { sessionStorage.setItem('hf_g', id) } catch (e) { } guestListen(); render(); scrollTo(0, 0)
}

/* ---------- atburðir ---------- */
async function readImg(f, max) { return new Promise((ok, no) => { if (f.type === 'image/svg+xml') { const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.onerror = no; fr.readAsDataURL(f); return } const im = new Image(); im.onload = () => { const k = Math.min(1, max / Math.max(im.width, im.height)); const cv = document.createElement('canvas'); cv.width = Math.round(im.width * k); cv.height = Math.round(im.height * k); cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height); ok(cv.toDataURL('image/png')) }; im.onerror = no; im.src = URL.createObjectURL(f) }) }
async function copy(t) { try { await navigator.clipboard.writeText(t); toast('Afritað') } catch (e) { toast('Afritun ekki leyfð í þessum vafra') } }
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-a]'); if (!b || b.tagName === 'INPUT' || b.tagName === 'SELECT') return; const a = b.dataset.a, id = b.dataset.id, v = b.dataset.v;
  if (a === 'tab') { T[v] = id; try { sessionStorage.setItem('hf_t', JSON.stringify(T)) } catch (e) { } render(); return }
  if (a === 'signout') { await signOut(auth); location.hash = 'gestur'; return }
  if (a === 'sampleAll') { b.disabled = true; if (!reg()) await sampleReg(); await sampleAccess(); if (!items().length) await sampleItems(); toast('Prufugögn tilbúin'); return }
  if (a === 'sampleReg') { b.disabled = true; await sampleReg(); return }
  if (a === 'sampleAcc') { b.disabled = true; await sampleAccess(); return }
  if (a === 'sampleItems') { await sampleItems(); return }
  if (a === 'simulate') { await simulate(); return }
  if (a === 'openPre') { const L = items().filter(i => i.open === 'pre' && i.st === 'draft'); await many(L.map(i => ['items', i.id, { ...S.items[i.id], st: 'open' }])); log('Admin', 'Forkosning opnuð (' + L.length + ' mál)'); return }
  if (a === 'st') { await put('items', id, { ...S.items[id], st: v, pub: false, res: null }); if (cfg().screen === id) await setCfg({ screen: '' }); log('Admin', (v === 'open' ? 'Kosning opnuð: ' : 'Kosningu lokað: ') + S.items[id].t); return }
  if (a === 'pub') { const it = S.items[id]; const p = !it.pub; let res = null; if (p) { const r = tally(id); res = { ja: r.ja, nei: r.nei, hja: r.hja, n: r.n, s: r.s, ps: r.ps, cand: r.cand, verd: isC(it) ? null : verdict(it, r), at: Date.now() } } await put('items', id, { ...it, pub: p, res }); if (!p && cfg().screen === id) await setCfg({ screen: '' }); log('Admin', (p ? 'Samþykkt til birtingar: ' : 'Birting afturkölluð: ') + it.t); return }
  if (a === 'scr') { await setCfg({ screen: id }); log('Fundarstjóri', 'Á skjá: ' + (id === 'qr' ? 'QR-kóði' : id ? S.items[id].t : 'Mæting')); return }
  if (a === 'bids') { F.show[id] = !F.show[id]; if (F.show[id]) log('Admin', 'Skoðaði sundurliðun atkvæða: ' + S.items[id].t); render(); return }
  if (a === 'mv') { const L = items(); const i = L.findIndex(x => x.id === id), j = i + (+v); if (j < 0 || j >= L.length) return; await many([['items', L[i].id, { ...S.items[L[i].id], ord: L[j].ord }], ['items', L[j].id, { ...S.items[L[j].id], ord: L[i].ord }]]); return }
  if (a === 'delItem') { if (b.dataset.c !== '1') { b.dataset.c = '1'; b.textContent = 'Staðfesta eyðingu'; return } const ops = [['del', 'items', id]]; Object.keys(S.votes).filter(k => k.startsWith(id + '_')).forEach(k => ops.push(['del', 'votes', k])); Object.keys(S.ballots).filter(k => k.startsWith(id + '_')).forEach(k => ops.push(['del', 'ballots', k])); await many(ops); return }
  if (a === 'useReg') { await setCfg({ reg: id }); const t = totals(); await setCfg({ total: t.total, own: t.own }); await syncRepInfo(); const n = await archiveMissing(new Set(S.regs[id].rows.map(x => x[0])), S.regs[id].v); log('Admin', 'Hluthafaskrá útgáfa ' + S.regs[id].v + ' gerð virk'); toast(n ? n + ' atkvæði tekin út og geymd' : 'Útgáfa gerð virk'); return }
  if (a === 'restore') { const x = S.arch[id]; if (!x) return; if (S.votes[x.vid]) { toast('Nýrra atkvæði er þegar skráð í þessu máli'); return } await many([...voteOps(x.item, x.kt, x.c, x.acc || '', x.src || 'app', x.alloc), ['del', 'arch', id]]); log('Admin', 'Atkvæði endurheimt: ' + nm(x.kt)); toast(sh(x.kt) ? 'Atkvæði endurheimt' : 'Endurheimt – telur þegar hluthafinn er á virkri skrá'); return }
  if (a === 'wipeVotes') { if (b.dataset.c !== '1') { b.dataset.c = '1'; b.textContent = 'Ertu viss? Öll atkvæði fara út – smelltu aftur'; return } b.disabled = true; const ops = []; ['votes', 'ballots', 'arch'].forEach(c => Object.keys(S[c]).forEach(k => ops.push(['del', c, k]))); items().forEach(i => ops.push(['items', i.id, { ...S.items[i.id], st: 'draft', pub: false, res: null }])); await many(ops); await setCfg({ screen: '' }); log('Admin', 'Kosning hreinsuð: atkvæðum eytt og mál sett á Ekki opið'); toast('Kosning hreinsuð'); return }
  if (a === 'addRep') { F.reps.push(id); $('#reps').innerHTML = repsHtml(); $('#hits').innerHTML = hits(F.q); return }
  if (a === 'rmRep') { F.reps = F.reps.filter(k => k !== id); $('#reps').innerHTML = repsHtml(); $('#hits').innerHTML = hits(F.q); return }
  if (a === 'pick') { F.pk = id; F.pq = ''; render(); return }
  if (a === 'pkClear') { F.pk = ''; render(); return }
  if (a === 'prox') { await setProx(id, b.dataset.k, v, effRole() === 'admin' ? 'Admin' : 'Starfsmenn'); return }
  if (a === 'reveal') { F.open[id] = 1; render(); return }
  if (a === 'copyInv') { const x = S.access[id], c = cfg(); await copy('Boð á ' + c.meeting + (c.date ? ' – ' + c.date : '') + (c.place ? ', ' + c.place : '') + '\n\n' + x.holder + ((x.repKts || []).length > 1 || nk(x.repKts?.[0]) !== nk(x.hkt) ? ', þú mætir fyrir: ' + x.repKts.map(nm).join(', ') + '.' : '.') + '\n\nSkráningarsíða: ' + link('gestur') + '\nInnskráning: kennitala ' + fkt(x.hkt) + ' og kóðinn ' + x.code + '.\n\nÞú getur kosið um mál sem eru opin í forkosningu fyrir fund.'); return }
  if (a === 'delAcc') { if (b.dataset.c !== '1') { b.dataset.c = '1'; b.textContent = 'Staðfesta'; return } await removeAccess(id); log('Admin', 'Aðgangi eytt'); toast('Aðgangi eytt'); return }
  if (a === 'resetLook') { await setCfg({ company: DEF.company, meeting: DEF.meeting, brand: DEF.brand, logo: '', icon: '' }); toast('Sjálfgefið útlit endurstillt'); return }
  if (a === 'logout') { gUnsub.forEach(u => u()); gUnsub = []; Object.values(vUnsub).forEach(u => u()); vUnsub = {}; G = { page: 0, vm: {}, id: '', acc: null, votes: {} }; try { sessionStorage.removeItem('hf_g') } catch (e) { } render(); return }
  if (a === 'demoLogin') { const L = accs(); const p = L.find(x => x.reps.length > 2) || L.find(x => x.reps.length > 1) || L[0]; await login(p.hkt, p.code); return }
  if (a === 'cpick' || a === 'cumSave' || a === 'cumEven') {
    const box = b.closest('.ballot'); const iid = box.dataset.id, kts = box.dataset.k.split(','), it = S.items[iid]; if (!it || it.st !== 'open') return;
    const cur = { ...(G.votes[iid + '_' + nk(kts[0])]?.alloc || {}) }; const seats = it.seats || 1, cum = it.type === 'cum';
    if (a === 'cpick') { const ix = String(v); if (cur[ix] !== undefined) delete cur[ix]; else { if (!cum && Object.keys(cur).length >= seats) { toast('Þú getur valið allt að ' + seats); return } cur[ix] = 0 } const ks = Object.keys(cur); const al = {}; ks.forEach(k => al[k] = cum ? 1 / ks.length : 1); await saveAlloc(iid, kts, al, ks.length ? 'Val skráð' : 'Ekkert valið – skráð sem autt'); return }
    if (a === 'cumEven') { const ks = Object.keys(cur); const al = {}; ks.forEach(k => al[k] = 1 / ks.length); await saveAlloc(iid, kts, al, 'Skipt jafnt'); return }
    const al = {}; let sum = 0; box.querySelectorAll('input[name^=p_]').forEach(inp => { const p = Math.max(0, Math.min(100, +inp.value || 0)); sum += p; if (p > 0) al[inp.name.slice(2)] = p / 100 }); if (sum > 100.5) { toast('Samtals má ekki fara yfir 100% (nú ' + Math.round(sum) + '%)'); return } await saveAlloc(iid, kts, al, 'Skipting vistuð' + (sum < 99.5 ? ' – ' + Math.round(100 - sum) + '% ónotað' : '')); return
  }
  if (a === 'pg') { G.page = Math.max(0, +v); render(); scrollTo(0, 0); return }
  if (a === 'vote') { const x = myAcc(); if (!x || S.items[id]?.st !== 'open') return; const tgt = b.dataset.k ? [b.dataset.k] : x.reps.filter(k => repSt(x, k) !== 'nei'); const ops = []; tgt.forEach(k => { ops.push(...voteOps(id, k, v, x.id, 'app')); G.votes[id + '_' + nk(k)] = { c: v } }); render(); await many(ops); toast('Atkvæði skráð: ' + CH[v] + (tgt.length > 1 ? ' fyrir ' + tgt.length : '')); return }
  if (a === 'asUser') { asU = id; try { sessionStorage.setItem('hf_as', id) } catch (e) { } const u = S.users[id]; log('Admin', 'Skoðaði viðmót sem ' + u.name + ' (' + RL[u.role] + ')'); location.hash = ACC[u.role][0]; render(); return }
  if (a === 'asStop') { asU = ''; try { sessionStorage.removeItem('hf_as') } catch (e) { } T.admin = 'notendur'; location.hash = 'admin'; render(); return }
  if (a === 'delUser') { if (b.dataset.c !== '1') { b.dataset.c = '1'; b.textContent = 'Staðfesta'; return } const u = S.users[id]; await del('users', id); if (asU === id) asU = ''; log('Admin', 'Notanda eytt: ' + u.name); return }
});
document.addEventListener('input', e => {
  const el = e.target, a = el.dataset.a;
  if (a === 'q') { F.q = el.value; $('#hits').innerHTML = hits(F.q) }
  if (a === 'pq') { F.pq = el.value; $('#phits').innerHTML = hits(F.pq, 'pick') }
  if (a === 'rq') { F.rq = el.value; $('#regt tbody').innerHTML = regRows() }
  if (a === 'pname') F.pname = el.value; if (a === 'pkt') { F.pkt = el.value; const x = nk(el.value).length === 10 && reg() ? regMap().get(nk(el.value)) : null; const ne = el.form?.querySelector('[data-a=pname]'); if (x && ne) { ne.value = x[1]; F.pname = x[1] } }
  if (el.name === 'brandc') el.form.brand.value = el.value
});
document.addEventListener('change', async e => {
  const el = e.target, a = el.dataset.a;
  if (a === 'ty') { const f = el.form; const c = el.value !== 'yn'; f.querySelector('.cf').hidden = !c; f.querySelector('.mf').hidden = c }
  if (a === 'vm') { G.vm[el.dataset.id] = el.value; render() }
  if (a === 'maj') await put('items', el.dataset.id, { ...S.items[el.dataset.id], maj: el.value });
  if (a === 'here') await checkin(el.dataset.id, el.checked, el.dataset.w);
  if (a === 'urole') { const u = S.users[el.dataset.id]; await put('users', el.dataset.id, { ...u, role: el.value }); log('Admin', 'Hlutverki breytt: ' + u.name + ' → ' + RL[el.value]) }
  if (a === 'uact') { const u = S.users[el.dataset.id]; await put('users', el.dataset.id, { ...u, active: el.checked }); log('Admin', (el.checked ? 'Virkjaður: ' : 'Gerður óvirkur: ') + u.name) }
  if (a === 'file' && el.files[0]) { el.form.txt.value = await el.files[0].text(); toast('Skrá lesin – yfirfarðu og smelltu á „Lesa inn“') }
  if ((a === 'upLogo' || a === 'upIcon') && el.files[0]) { try { const d = await readImg(el.files[0], a === 'upLogo' ? 480 : 192); if (d.length > 300000) { toast('Myndin er of stór'); return } await setCfg(a === 'upLogo' ? { logo: d } : { icon: d }); toast('Merki vistað') } catch (x) { toast('Gat ekki lesið myndina') } }
});
document.addEventListener('submit', async e => {
  const f = e.target; e.preventDefault(); const k = f.dataset.f, d = Object.fromEntries(new FormData(f));
  if (k === 'mail' && e.submitter?.value !== 'link') { const em = String(d.email || '').trim().toLowerCase(); if (!d.pw) { toast('Sláðu inn lykilorð, eða veldu innskráningarhlekk'); return } try { await signInWithEmailAndPassword(auth, em, d.pw); location.hash = 'admin' } catch (x) { toast(['auth/invalid-credential', 'auth/wrong-password', 'auth/user-not-found'].includes(x.code) ? 'Rangt netfang eða lykilorð' : 'Innskráning mistókst: ' + (x.code || x.message)) } return }
  if (k === 'mail') { const em = String(d.email || '').trim().toLowerCase(); if (!em) { toast('Sláðu inn netfang'); return } try { await sendSignInLinkToEmail(auth, em, { url: location.origin + location.pathname + '#admin', handleCodeInApp: true }); try { localStorage.setItem('hf_mail', em) } catch (x) { } toast('Innskráningarhlekkur sendur á ' + em); render() } catch (x) { toast('Gat ekki sent hlekk: ' + (x.code || x.message)) } return }
  if (k === 'user') {
    const em = String(d.email || '').trim().toLowerCase(); const kt = nk(d.kt); if (!em && !kt) { toast('Skráðu netfang eða kennitölu'); return } if (d.login === 'sso' && !em) { toast('Innskráning með netfangi þarf netfang'); return } if (d.login === 'eid' && kt.length !== 10) { toast('Rafræn skilríki þurfa 10 stafa kennitölu'); return }
    const id = em || ('kt_' + kt); if (S.users[id]) { toast('Notandinn er þegar skráður'); return }
    await put('users', id, { name: d.name.trim(), email: em, kt, role: d.role, login: d.login, once: !!d.once, active: true, at: Date.now() }); log('Admin', 'Notandi stofnaður: ' + d.name.trim() + ' (' + RL[d.role] + ')'); f.reset(); toast('Notanda bætt við'); return
  }
  if (k === 'addItem') { const ty = d.ty || 'yn'; const cands = String(d.cands || '').split(/\r?\n/).map(x => x.trim()).filter(Boolean); const seats = Math.max(1, Math.min(15, +d.seats || 1)); if (ty !== 'yn' && cands.length < 1) { toast('Skráðu frambjóðendur, einn í hverri línu'); return }
    await put('items', uid(), { t: d.t, d: d.d || '', open: d.o, maj: d.m || 'half', type: ty, ...(ty !== 'yn' ? { cands, seats } : {}), st: 'draft', pub: false, res: null, ord: items().length ? Math.max(...items().map(i => i.ord)) + 1 : 0 }); f.reset(); f.querySelector('.cf').hidden = true; f.querySelector('.mf').hidden = false }
  if (k === 'import') await importReg(parseReg(d.txt || ''), d.label);
  if (k === 'acc') {
    if (!F.reps.length) { toast('Veldu a.m.k. einn hluthafa'); return } const px = F.pname.trim(); if ((px || F.reps.length > 1) && !d.proxok) { toast('Staðfestu að umboð hafi verið yfirfarið'); return } if (px && nk(F.pkt).length !== 10) { toast('Kennitala umboðsmanns þarf að vera 10 tölustafir'); return }
    const r = await createAccess(px || nm(F.reps[0]), px ? nk(F.pkt) : F.reps[0], F.reps, {}); if (r) { log(f.dataset.w, 'Aðgangur stofnaður: ' + (px || nm(F.reps[0])) + (F.reps.length > 1 || px ? ' (' + F.reps.length + ' umboð)' : '')); F = { ...F, reps: [], q: '', pname: '', pkt: '' }; F.open[r.id] = 1; toast('Aðgangur stofnaður – kóði ' + r.code); render() }
  }
  if (k === 'paper') {
    const kt = F.pk; if (!kt) return; let a = holderOf(kt); let id = a?.id; if (!a) { const r = await createAccess('Bréflegt atkvæði – ' + nm(kt), kt, [kt], { present: true, mode: 'bréf', at: Date.now(), paper: true }); if (!r) return; id = r.id }
    const ops = []; items().filter(i => d['v_' + i.id]).forEach(i => ops.push(...voteOps(i.id, kt, d['v_' + i.id], id, 'bréf'))); await many(ops); log('Admin', 'Bréfleg atkvæði skráð: ' + nm(kt) + ' (' + ops.length / 2 + ' mál)'); F.pk = ''; toast('Bréfleg atkvæði skráð'); render()
  }
  if (k === 'look') { const b = /^#[0-9a-f]{6}$/i.test(d.brand) ? d.brand : cfg().brand; const u = /^https:\/\//.test(d.url || '') ? d.url.trim() : ''; await setCfg({ company: d.company.trim() || DEF.company, kt: nk(d.kt), meeting: d.meeting, date: d.date, place: d.place || '', format: d.format || 'hybrid', url: u, brand: b }); toast('Stillingar vistaðar') }
  if (k === 'login') await login(d.kt, d.code);
});
addEventListener('hashchange', () => { render(); scrollTo(0, 0) });
addEventListener('keydown', e => { if (e.key === 'Escape' && view() === 'skjar') location.hash = lastV === 'gestur' ? (ACC[effRole()]?.[0] || 'gestur') : lastV });
window.qrReady = () => { if (ready) render() };

/* ---------- áskriftir og innskráning ---------- */
let unsubs = [];
function subscribe() {
  unsubs.forEach(u => u()); unsubs = []; COLS.forEach(c => S[c] = {});
  unsubs.push(onSnapshot(rootDoc, s => { S.cfg.main = s.exists() ? s.data() : {}; schedule() }, e => console.warn('cfg', e.code)));
  (SUBS[ROLE] || SUBS['']).forEach(c => unsubs.push(onSnapshot(cref(c), s => { const o = {}; s.docs.forEach(d => o[d.id] = dec(c, d.data())); S[c] = o; if (c === 'items') guestVotes(); schedule() }, e => console.warn(c, e.code))));
}
async function resolveRole(u) {
  if (!u || u.isAnonymous) return '';
  const em = (u.email || '').toLowerCase();
  try { const s = await getDoc(dref('users', em)); if (s.exists() && s.data().active) return s.data().role } catch (e) { console.warn('role', e.code) }
  return em && em === OWNER_EMAIL.toLowerCase() ? 'admin' : ''
}
(async () => {
  if (isSignInWithEmailLink(auth, location.href)) {
    let em = ''; try { em = localStorage.getItem('hf_mail') || '' } catch (e) { }
    if (!em) em = (window.prompt ? window.prompt('Staðfestu netfangið þitt') : '') || '';
    try { await signInWithEmailLink(auth, em, location.href); try { localStorage.removeItem('hf_mail') } catch (e) { } } catch (e) { toast('Innskráning mistókst: ' + (e.code || e.message)) }
    history.replaceState(null, '', location.pathname + '#admin');
  }
  onAuthStateChanged(auth, async u => {
    user = u; ROLE = await resolveRole(u); authReady = true; ready = true;
    if (!u && view() === 'gestur') { try { await signInAnonymously(auth) } catch (e) { toast('Tenging mistókst: ' + (e.code || e.message)) } return }
    subscribe(); if (G.id) guestListen(); render()
  });
})();
