// ANY FIGHT — serveur du site (Node 22+, aucune dépendance).
//   node server.js                       démarre le site sur http://localhost:8000
//   node server.js role <pseudo> <rôle>  change le rôle d'un compte (member, reviewer, staff, admin, owner, refused)
//
// - Comptes : pseudo + mot de passe. L'inscription n'est acceptée que si le personnage choisi est dans la guilde
//   ANY FIGHT d'après l'API officielle d'Albion. Le premier compte créé devient propriétaire.
// - Données : data/db.json (créé au premier lancement à partir de l'historique de la guilde, demo/fixtures.json),
//   captures (spé, preuves) dans data/files/.
// - Relevé automatique sur l'API publique d'Albion : membres de la guilde (toutes les heures) et batailles
//   (toutes les 10 min), puis présences de la semaine recalculées (5 joueurs ANY FIGHT et 15 joueurs en tout).
"use strict";
const http = require("http"), fs = require("fs"), path = require("path"), crypto = require("crypto");

const ROOT = __dirname;
const PORT = Number(process.env.PORT) || 8000;
const DATA_DIR = path.join(ROOT, "data"), DB_FILE = path.join(DATA_DIR, "db.json");
const API = "https://gameinfo-ams.albiononline.com/api/gameinfo";   // serveur Europe
const GUILD = "Q1ekvi6LSVGDWepEadeoAA";                              // ANY FIGHT
const GUILD_NAME = "ANY FIGHT";
const PSEUDO_RE = /^[A-Za-zÀ-ÿ0-9_.-]{3,20}$/;
const SESSION_DAYS = 30;

/* ============ base (fichier JSON) ============ */
let DB;
function loadDb() {
  if (fs.existsSync(DB_FILE)) { DB = JSON.parse(fs.readFileSync(DB_FILE, "utf8")); return; }
  const F = JSON.parse(fs.readFileSync(path.join(ROOT, "demo", "fixtures.json"), "utf8"));
  const tables = F.tables;
  tables.profiles = (tables.profiles || []).filter((p) => p.id !== F.owner);   // compte « Demo » de l'aperçu
  DB = { tables, accounts: [], sessions: {} };
  fs.mkdirSync(DATA_DIR, { recursive: true });
  saveNow();
  console.log("Base créée : data/db.json");
}
let saveTimer = null;
function saveNow() { const tmp = DB_FILE + ".tmp"; fs.writeFileSync(tmp, JSON.stringify(DB)); fs.renameSync(tmp, DB_FILE); }
function save() { clearTimeout(saveTimer); saveTimer = setTimeout(saveNow, 500); }
const T = (name) => (DB.tables[name] ||= []);
const nowIso = () => new Date().toISOString();
const cfg = (key, def) => { const r = T("app_config").find((x) => x.key === key); const v = r ? String(r.value).trim() : ""; return /^\d{1,3}$/.test(v) ? Number(v) : def; };

/* ============ comptes, sessions, droits ============ */
const hashPass = (pass, salt) => crypto.scryptSync(pass, salt, 64).toString("hex");
function checkPass(acc, pass) {
  const h = Buffer.from(hashPass(pass, acc.salt), "hex"), ref = Buffer.from(acc.hash, "hex");
  return h.length === ref.length && crypto.timingSafeEqual(h, ref);
}
const ALL_PERMS = ["bilan_view", "players_view", "players_edit", "decisions_write", "reviews_write", "postes_edit", "guild_view", "compos_edit", "builds_edit"];
const ROLE_PERMS = {
  member: ["bilan_view", "players_view", "guild_view"],
  reviewer: ["bilan_view", "players_view", "guild_view", "reviews_write"],
  staff: ["bilan_view", "players_view", "guild_view", "reviews_write", "players_edit", "decisions_write", "postes_edit"],
  admin: ALL_PERMS, owner: ALL_PERMS,
};
const ROLE_NAME = { owner: "Propriétaire", admin: "Admin", staff: "Staff", reviewer: "Reviewer", member: "Membre" };
const profileOf = (id) => T("profiles").find((p) => p.id === id);
const permsOf = (user) => new Set(user ? ROLE_PERMS[profileOf(user.id)?.role] || [] : []);
const isOwnerUser = (user) => ["owner", "admin"].includes(profileOf(user?.id)?.role);

function parseCookies(req) { return Object.fromEntries((req.headers.cookie || "").split(";").map((c) => c.trim().split("=")).filter((x) => x[0]).map(([k, ...v]) => [k, decodeURIComponent(v.join("="))])); }
function userOf(req) {
  const tok = parseCookies(req).af_sess, s = tok && DB.sessions[tok];
  if (!s) return null;
  if (s.exp < Date.now()) { delete DB.sessions[tok]; save(); return null; }
  const acc = DB.accounts.find((a) => a.id === s.id);
  if (!acc || profileOf(acc.id)?.role === "refused") return null;
  return { id: acc.id };
}
function openSession(res, id) {
  const tok = crypto.randomBytes(32).toString("hex");
  DB.sessions[tok] = { id, exp: Date.now() + SESSION_DAYS * 864e5 }; save();
  res.setHeader("Set-Cookie", `af_sess=${tok}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_DAYS * 86400}`);
}
// limite les essais de connexion (10 par minute et par adresse)
const tries = new Map();
function tooMany(req) {
  const ip = req.socket.remoteAddress || "", t = Date.now(), list = (tries.get(ip) || []).filter((x) => t - x < 60e3);
  list.push(t); tries.set(ip, list); return list.length > 10;
}

/* ============ API Albion ============ */
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function albion(url) {
  let last = "";
  for (let i = 0; i < 4; i++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(20000) });
      if (r.ok) return await r.json();
      last = `code ${r.status}`; await sleep(r.status === 429 ? 5000 * (i + 1) : 2000);
    } catch (e) { last = e.message; await sleep(2000); }
  }
  throw new Error(`API Albion indisponible (${last})`);
}
// Personnage par son nom exact (sans tenir compte des majuscules) : {found, name, id, guild, inGuild}
async function checkPlayer(name) {
  const q = String(name || "").trim();
  if (!/^[A-Za-z0-9]{3,16}$/.test(q)) return { found: false, error: "Nom de personnage invalide (3 à 16 lettres ou chiffres)." };
  const s = await albion(`${API}/search?q=${encodeURIComponent(q)}`);
  const p = (s.players || []).find((x) => x.Name.toLowerCase() === q.toLowerCase());
  if (!p) return { found: false };
  let guildId = p.GuildId, guildName = p.GuildName;
  try { const d = await albion(`${API}/players/${p.Id}`); guildId = d.GuildId; guildName = d.GuildName; } catch {}
  const inRoster = (T("guild_roster")[0]?.members || []).some((m) => m.id === p.Id || m.name.toLowerCase() === p.Name.toLowerCase());
  return { found: true, name: p.Name, id: p.Id, guild: guildName || "", inGuild: guildId === GUILD || inRoster };
}

/* ============ requêtes du site (sb.from(...)) ============ */
// table -> droit d'écriture ; les autres tables ne s'écrivent que par le propriétaire
const WRITE_PERM = {
  decisions: "decisions_write", member_events: "players_edit", player_status: "players_edit", player_notes: "players_edit",
  warnings: "players_edit", fines: "players_edit", player_specs: "players_edit", reviews: "reviews_write",
  review_notes: "reviews_write", vods: "reviews_write", player_spec_shots: "players_edit",
  review_criteria: "postes_edit", compos: "compos_edit", builds: "builds_edit",
};
const PRIVATE_TABLES = new Set(["accounts", "sessions"]);
// tables où chacun peut ajouter (ou retirer) ses propres lignes : sa spé, ses captures, ses VOD
const SELF_TABLES = new Set(["player_specs", "player_spec_shots", "vods"]);
const KEYS = { decisions: ["week_id", "player"], player_status: ["name"], app_config: ["key"], weapon_roles: ["weapon"], weapon_meta: ["weapon"], roster_history: ["name"] };
const same = (a, b) => String(a) === String(b);
function matchFilter(r, [op, c, v]) {
  const x = r[c];
  switch (op) {
    case "eq": return same(x, v);
    case "neq": return !same(x, v);
    case "gt": return x > v; case "gte": return x >= v; case "lt": return x < v; case "lte": return x <= v;
    case "in": return (v || []).some((y) => same(x, y));
    case "is": return v === null ? x == null : x === v;
    case "ilike": return new RegExp("^" + String(v).replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/%/g, ".*") + "$", "i").test(String(x ?? ""));
    default: return true;
  }
}
function project(rows, sel) {
  if (!sel || sel.trim() === "*") return rows;
  const cols = sel.split(",").map((c) => c.trim()).filter(Boolean);
  return rows.map((r) => Object.fromEntries(cols.map((c) => [c, r[c] ?? null])));
}
function query(user, q) {
  const table = String(q.table || "");
  if (!/^[a-z_]+$/.test(table) || PRIVATE_TABLES.has(table)) throw new Error("Table inconnue.");
  const rows = T(table), filters = q.filters || [];
  if (q.op === "select") {
    let out = rows.filter((r) => filters.every((f) => matchFilter(r, f)));
    for (const [c, asc] of (q.order || []).slice().reverse())
      out = out.slice().sort((a, b) => (a[c] == null) - (b[c] == null) || (a[c] > b[c] ? 1 : a[c] < b[c] ? -1 : 0) * (asc ? 1 : -1));
    if (q.range) out = out.slice(q.range[0], q.range[1] + 1);
    if (q.limit) out = out.slice(0, q.limit);
    out = project(out, q.select);
    return q.single ? out[0] ?? null : out;
  }
  // écritures
  const perm = WRITE_PERM[table], me = String(profileOf(user.id)?.player || "").toLowerCase();
  const vals0 = Array.isArray(q.values) ? q.values : q.values ? [q.values] : [];
  const self = SELF_TABLES.has(table) && me && (
    (q.op === "insert" && vals0.length && vals0.every((v) => String(v.player || "").toLowerCase() === me)) ||
    (q.op === "delete" && filters.some(([op, c, v]) => op === "eq" && c === "player" && String(v).toLowerCase() === me)));
  if (!self && !isOwnerUser(user) && !(perm && permsOf(user).has(perm))) throw new Error("Droit insuffisant pour modifier « " + table + " ».");
  const stamp = (r, isNew) => {
    if (isNew) { r.created_at ??= nowIso(); if ("created_by" in (rows[0] || { created_by: 1 })) r.created_by ??= user.id; }
    if (rows[0] && "updated_at" in rows[0]) r.updated_at = nowIso();
    if (rows[0] && "updated_by" in rows[0]) r.updated_by = user.id;
    return r;
  };
  const nextId = () => rows.reduce((m, r) => (typeof r.id === "number" && r.id > m ? r.id : m), 0) + 1;
  const vals = Array.isArray(q.values) ? q.values : q.values ? [q.values] : [];
  let changed = [];
  if (q.op === "insert") {
    for (const v of vals) { const r = stamp({ ...v }, true); if (r.id == null && rows.some((x) => typeof x.id === "number")) r.id = nextId(); rows.push(r); changed.push(r); }
  } else if (q.op === "upsert") {
    const keys = q.onConflict ? q.onConflict.split(",").map((s) => s.trim()) : KEYS[table] || ["id"];
    for (const v of vals) {
      const cur = rows.find((r) => keys.every((k) => same(r[k], v[k])));
      if (cur) { Object.assign(cur, stamp({ ...v }, false)); changed.push(cur); }
      else { const r = stamp({ ...v }, true); if (r.id == null && rows.some((x) => typeof x.id === "number")) r.id = nextId(); rows.push(r); changed.push(r); }
    }
  } else if (q.op === "update") {
    if (!filters.length) throw new Error("Mise à jour sans filtre refusée.");
    for (const r of rows) if (filters.every((f) => matchFilter(r, f))) { Object.assign(r, stamp({ ...q.values }, false)); changed.push(r); }
  } else if (q.op === "delete") {
    if (!filters.length) throw new Error("Suppression sans filtre refusée.");
    DB.tables[table] = rows.filter((r) => { const hit = filters.every((f) => matchFilter(r, f)); if (hit) changed.push(r); return !hit; });
  } else throw new Error("Opération inconnue.");
  save();
  const out = project(changed, q.select);
  return q.single ? out[0] ?? null : q.select ? out : null;
}

/* ============ fonctions (sb.rpc(...)) ============ */
const weeksDesc = () => T("weeks").slice().sort((a, b) => (a.id < b.id ? 1 : -1));
const omit = (o, ks) => Object.fromEntries(Object.entries(o || {}).filter(([k]) => !ks.includes(k)));
function median(xs) {
  const v = xs.filter((x) => x != null && Number.isFinite(x)).sort((a, b) => a - b);
  if (!v.length) return null;
  const i = (v.length - 1) / 2, lo = Math.floor(i), hi = Math.ceil(i);
  return v[lo] + (v[hi] - v[lo]) * (i - lo);
}
function perfMedians() {
  const agg = new Map();
  for (const w of weeksDesc().slice(0, 4))
    for (const [pl, pv] of Object.entries(w.players || {}))
      for (const v of Object.values(pv.s && typeof pv.s === "object" ? pv.s : {})) {
        const k = pl + "\u0000" + (v.ro ?? ""), a = agg.get(k) || { ro: v.ro ?? null, n: 0, kf: 0, hl: 0, d: 0, ip: 0, ipn: 0, eq: 0, eqn: 0 };
        for (const f of ["n", "kf", "hl", "d", "ip", "ipn", "eq", "eqn"]) a[f] += Number(v[f]) || 0;
        agg.set(k, a);
      }
  const by = {};
  for (const a of agg.values()) if (a.n >= 3 && a.ro) (by[a.ro] ||= []).push(a);
  return Object.fromEntries(Object.entries(by).map(([ro, xs]) => [ro, {
    n: xs.length, kf: median(xs.map((a) => a.kf / a.n)), hl: median(xs.map((a) => a.hl / a.n)), d: median(xs.map((a) => a.d / a.n)),
    bonus: median(xs.map((a) => (a.ipn >= 2 && a.eqn > 0 ? a.ip / a.ipn - (300 + 100 * a.eq / a.eqn) : null))),
  }]));
}
const RPC = {
  my_perms: (u) => [...permsOf(u)],
  my_role_names: (u) => [ROLE_NAME[profileOf(u.id)?.role]].filter(Boolean),
  weeks_slim: () => T("weeks").slice().sort((a, b) => (a.id < b.id ? -1 : 1)).map((w) => ({
    ...omit(w, ["players"]), players: Object.fromEntries(Object.entries(w.players || {}).map(([k, v]) => [k, omit(v, ["w", "r", "s", "g"])])),
    has_gear: Object.values(w.players || {}).some((v) => v.g) })),
  weeks_heavy: (u, a) => weeksDesc().slice(0, Math.max(a?.k || 1, 1)).map((w) => ({ id: w.id, players: Object.fromEntries(Object.entries(w.players || {}).map(([k, v]) => [k, omit(v, ["g"])])) })),
  weeks_gear: (u, a) => weeksDesc().slice(0, Math.max(a?.k || 1, 1)).map((w) => ({ id: w.id, gear: Object.fromEntries(Object.entries(w.players || {}).filter(([, v]) => v.g).map(([k, v]) => [k, v.g])) })),
  perf_medians: () => perfMedians(),
  compo_catalog: () => T("compos").slice().sort((a, b) => (a.position ?? 0) - (b.position ?? 0) || String(a.name).localeCompare(b.name))
    .map((c) => ({ id: c.id, name: c.name, postes: [...new Set((c.parties || []).flatMap((p) => (p.slots || []).map((s) => s.poste)).filter(Boolean))] })),
  pseudo_available: (u, a) => !pseudoTaken(a?.p),
  set_my_pseudo: (u, a) => {
    const p = String(a?.p || "").trim();
    if (!PSEUDO_RE.test(p)) throw new Error("Pseudo invalide : 3 à 20 caractères, lettres, chiffres, _ . ou -");
    if (pseudoTaken(p, u.id)) throw new Error("Ce pseudo est déjà pris.");
    profileOf(u.id).pseudo = p; DB.accounts.find((x) => x.id === u.id).username = p; save(); return null;
  },
  set_my_review_cats: (u, a) => {
    const ok = ["caller", "tank", "support", "dps", "heal", "bm", "autre"];
    profileOf(u.id).review_cats = [...new Set((a?.c || []).filter((x) => ok.includes(x)))]; save(); return null;
  },
  set_poste_level: (u, a) => {
    if (!permsOf(u).has("reviews_write") && !isOwnerUser(u)) throw new Error("Action réservée aux reviewers et au staff.");
    if (a.p_level != null && !["conf", "inter", "deb"].includes(a.p_level)) throw new Error("Niveau invalide.");
    let ps = T("player_status").find((r) => r.name === a.p_player);
    if (!ps) { ps = { name: a.p_player, positions: [] }; T("player_status").push(ps); }
    const pos = Array.isArray(ps.positions) ? ps.positions : (ps.positions = []);
    const e = pos.find((x) => x.spec === a.p_poste);
    if (e) { if (a.p_level == null) delete e.level; else e.level = a.p_level; }
    else pos.push({ role: "", spec: a.p_poste, ...(a.p_level ? { level: a.p_level } : {}) });
    save(); return null;
  },
  vod_claim: (u, a) => {
    if (!permsOf(u).has("reviews_write") && !isOwnerUser(u)) throw new Error("Réservé aux reviewers.");
    const lc = (s) => String(s ?? "").toLowerCase(), old = Date.now() - 48 * 36e5;
    for (const v of T("vods"))
      if (v.status === "pending" && lc(v.player) === lc(a.p_player) && lc(v.poste) === lc(a.p_poste)
          && (!a.p_take || !v.claimed_by || v.claimed_by === u.id || Date.parse(v.claimed_at) < old))
        Object.assign(v, a.p_take ? { claimed_by: u.id, claimed_name: profileOf(u.id)?.pseudo, claimed_at: nowIso() } : { claimed_by: null, claimed_name: null, claimed_at: null });
    save(); return null;
  },
  rebuild_weeks: (u, a) => {
    if (!isOwnerUser(u)) throw new Error("Réservé au propriétaire.");
    if (a?.p_start) return [rebuildWeek(a.p_start)];
    const out = [];
    for (let d = mondayOf(liveFrom()); d <= mondayOf(nowIso().slice(0, 10)); d = addDays(d, 7)) out.push(rebuildWeek(d));
    return out;
  },
  // page du joueur connecté : ses semaines et sa fiche seulement
  my_weeks: (u) => {
    const n = String(profileOf(u.id)?.player || "").toLowerCase(); if (!n) return [];
    return T("weeks").map((w) => { const k = Object.keys(w.players || {}).find((x) => x.toLowerCase() === n);
      return { id: w.id, end_date: w.end_date, min_players: w.min_players, threshold: w.threshold, battles: w.battles,
        in_roster: (w.roster || []).some((x) => x.toLowerCase() === n), me: k ? w.players[k] : null }; });
  },
  my_sheet: (u) => { const n = String(profileOf(u.id)?.player || "").toLowerCase(); return n ? T("player_status").find((r) => r.name.toLowerCase() === n) || null : null; },
  report_site_error: (u, a) => { console.error(`[site] ${profileOf(u.id)?.pseudo || "?"} ${a?.p_page || ""} : ${a?.p_msg || ""}`); return null; },
};
function pseudoTaken(p, exceptId) {
  const l = String(p || "").trim().toLowerCase();
  return DB.accounts.some((a) => a.id !== exceptId && a.username.toLowerCase() === l) || T("profiles").some((x) => x.id !== exceptId && String(x.pseudo || "").toLowerCase() === l);
}

/* ============ présences calculées depuis les batailles ============ */
const addDays = (d, n) => new Date(Date.parse(d + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);
const mondayOf = (d) => { const t = new Date(d.slice(0, 10) + "T00:00:00Z"); return addDays(t.toISOString().slice(0, 10), -((t.getUTCDay() + 6) % 7)); };
const liveFrom = () => { const r = T("app_config").find((x) => x.key === "att_live_from"); return r && /^\d{4}-\d{2}-\d{2}$/.test(String(r.value).trim()) ? String(r.value).trim() : "2026-11-30"; };
function gearBase(t) {
  if (!t) return null;
  const s = t.replace(/@\d+$/, "");
  if (/^T\d_(POTION|MEAL)_/.test(s)) return s;
  return s.replace(/^T\d_/, "").replace(/^(UNIQUE_MOUNT_.+)_(CRYSTAL|GOLD|SILVER|BRONZE)$/, "$1");
}
const gearEq = (t) => { const m = /^T(\d)_/.exec(t || ""); return m ? Number(m[1]) + Number((/@(\d+)$/.exec(t) || [0, 0])[1]) : null; };
function weaponRole(w) {
  if (!w) return null;
  const r = T("weapon_roles").find((x) => x.weapon === w);
  if (r) return r.role;
  if (/(HOLYSTAFF|NATURESTAFF|WILDSTAFF|DIVINESTAFF|LIFETOUCH|NATURE|ROOTBOUND|FALLENSTAFF|REDEMPTION|HALLOWFALL|BLIGHT)/.test(w)) return "healer";
  if (/(BOW|CROSSBOW|FIRE|INFERNO|FROST|ICE|GLACIAL|CURSE|SKULL|DEMONIC|SHADOWCALLER|ARCANE)/.test(w)) return "range";
  return "melee";
}
function weekBattles(start) {
  const a = Date.parse(start + "T00:00:00Z"), b = a + 7 * 864e5, mo = cfg("att_min_ours", 5), mt = cfg("att_min_total", 15);
  return T("battles").filter((x) => { const t = Date.parse(x.start_time); return t >= a && t < b && x.our_count >= mo && (x.total_count ?? x.our_count) >= mt; });
}
function weekPlayers(start) {
  const pl = [];
  for (const bt of weekBattles(start))
    for (const [name, v] of Object.entries(bt.players || {})) {
      const g = v.g || {}, ip = Number(v.ip) || null;
      const lo = g.a || g.h || g.s ? Object.fromEntries(["w", "o", "h", "a", "s", "c", "b", "m", "p", "f"].map((k) => [k, gearBase(g[k])])) : null;
      pl.push({ name, t: bt.start_time, k: v.k || 0, d: v.d || 0, f: v.f || 0, dmg: v.dmg || 0, heal: v.heal || 0, ip, wpn: gearBase(g.w), eq: gearEq(g.w), lo });
    }
  const by = new Map();
  for (const r of pl) { if (!by.has(r.name)) by.set(r.name, []); by.get(r.name).push(r); }
  const out = {};
  for (const [name, rs] of by) {
    rs.sort((a, b) => (a.t < b.t ? -1 : 1));
    const ips = rs.map((r) => r.ip).filter((x) => x != null);
    const o = { att: rs.length, k: rs.reduce((s, r) => s + r.k, 0), d: rs.reduce((s, r) => s + r.d, 0) };
    if (ips.length) o.ip = Math.round(ips.reduce((s, x) => s + x, 0) / ips.length);
    o.last = rs[rs.length - 1].t.slice(0, 10);
    o.h = rs.map((r) => r.t.slice(0, 13));
    const ws = new Map();
    for (const r of rs) if (r.wpn) {
      const a = ws.get(r.wpn) || { n: 0, ro: weaponRole(r.wpn), dm: 0, hl: 0, kf: 0, k: 0, d: 0, ip: 0, ipn: 0, eq: 0, eqn: 0 };
      a.n++; a.dm += r.dmg; a.hl += r.heal; a.kf += r.f; a.k += r.k; a.d += r.d;
      if (r.ip != null) { a.ip += r.ip; a.ipn++; } if (r.eq != null) { a.eq += r.eq; a.eqn++; }
      ws.set(r.wpn, a);
    }
    if (ws.size) {
      o.w = Object.fromEntries([...ws].map(([k, a]) => [k, a.n]));
      const rr = {}; for (const a of ws.values()) if (a.ro) rr[a.ro] = (rr[a.ro] || 0) + a.n;
      if (Object.keys(rr).length) o.r = rr;
      o.s = Object.fromEntries([...ws].map(([k, a]) => [k, a.ro ? a : omit(a, ["ro"])]));
    }
    const los = new Map();
    for (const r of rs) if (r.lo) { const k = JSON.stringify(r.lo), a = los.get(k) || { lo: r.lo, n: 0, ips: [] }; a.n++; if (r.ip != null) a.ips.push(r.ip); los.set(k, a); }
    if (los.size) o.g = [...los.entries()].sort((x, y) => y[1].n - x[1].n || (x[0] < y[0] ? -1 : 1)).slice(0, 12)
      .map(([, a]) => ({ ...a.lo, n: a.n, ip: a.ips.length ? Math.round(a.ips.reduce((s, x) => s + x, 0) / a.ips.length) : null }));
    out[name] = o;
  }
  return out;
}
function rebuildWeek(day) {
  const start = mondayOf(day), mt = cfg("att_min_total", 15), players = weekPlayers(start), n = weekBattles(start).length;
  const weeks = T("weeks"), old = weeks.find((w) => w.id === start), ended = Date.parse(addDays(start, 7) + "T00:00:00Z") <= Date.now();
  let roster, rosterAt;
  if (old && (old.roster || []).length && ended) { roster = old.roster; rosterAt = old.roster_at; }
  else { const g = T("guild_roster")[0]; roster = (g?.members || []).map((m) => m.name).sort(); rosterAt = g?.fetched_at || null; }
  const row = { id: start, end_date: addDays(start, 6), min_players: mt, threshold: old?.threshold ?? 5, roster, players, roster_at: rosterAt, imported_at: nowIso(), imported_by: "auto", battles: n };
  if (old) Object.assign(old, row); else weeks.push(row);
  save();
  return { week: start, battles: n, players: Object.keys(players).length };
}

/* ============ relevé automatique (API publique d'Albion) ============ */
async function syncRoster() {
  const list = await albion(`${API}/guilds/${GUILD}/members`);
  const members = list.map((m) => ({ id: m.Id, name: m.Name })).sort((a, b) => a.name.localeCompare(b.name));
  if (!members.length) return;
  const rows = T("guild_roster"), row = { id: 1, members, fetched_at: nowIso() };
  if (rows[0]) Object.assign(rows[0], row); else rows.push(row);
  const hist = T("roster_history"), today = nowIso().slice(0, 10);
  for (const m of members) { const h = hist.find((x) => x.name === m.name); if (h) h.last_seen = today; else hist.push({ name: m.name, first_seen: today, last_seen: today }); }
  save();
  console.log(`Guilde : ${members.length} membres.`);
}
const GEAR = [["w", "MainHand"], ["o", "OffHand"], ["h", "Head"], ["a", "Armor"], ["s", "Shoes"], ["c", "Cape"], ["b", "Bag"], ["m", "Mount"], ["p", "Potion"], ["f", "Food"]];
const LOST = ["MainHand", "OffHand", "Head", "Armor", "Shoes", "Cape", "Bag", "Mount"];
async function battleEvents(id) {
  const all = [];
  for (let off = 0; off <= 2000; off += 51) { const page = await albion(`${API}/events/battle/${id}?offset=${off}&limit=51`); all.push(...page); if (page.length < 51) break; await sleep(300); }
  return all;
}
function summarize(b, events) {
  const ours = Object.values(b.players || {}).filter((p) => p.guildId === GUILD), players = {}, deaths = [];
  for (const p of ours) players[p.name] = { k: p.kills || 0, d: p.deaths || 0, f: p.killFame || 0, dmg: 0, heal: 0, ip: 0, g: null };
  const filled = (t) => (t ? Object.values(t).filter(Boolean).length : 0);
  for (const e of events) {
    for (const x of [e.Killer, e.Victim, ...(e.Participants || []), ...(e.GroupMembers || [])].filter(Boolean)) {
      const me = x.GuildId === GUILD && players[x.Name]; if (!me) continue;
      const g = Object.fromEntries(GEAR.map(([k, slot]) => [k, x.Equipment?.[slot]?.Type || ""]));
      if (g.w && filled(g) > filled(me.g)) me.g = g;
      const ip = Math.round(Number(x.AverageItemPower) || 0); if (ip > me.ip) me.ip = ip;
    }
    for (const x of e.Participants || []) { const me = x.GuildId === GUILD && players[x.Name]; if (!me) continue; me.dmg += Math.round(Number(x.DamageDone) || 0); me.heal += Math.round(Number(x.SupportHealingDone) || 0); }
    const v = e.Victim;
    if (v?.GuildId === GUILD) deaths.push({ id: e.EventId, battle_id: b.id, ts: e.TimeStamp, victim: v.Name, victim_ip: Math.round(Number(v.AverageItemPower) || 0),
      gear: Object.fromEntries(LOST.filter((s) => v.Equipment?.[s]?.Type).map((s) => [s, { t: v.Equipment[s].Type, q: v.Equipment[s].Quality || 0 }])),
      killer: e.Killer?.Name || null, killer_guild: e.Killer?.GuildName || null, fame: e.TotalVictimKillFame || 0 });
  }
  const count = {}; for (const p of Object.values(b.players || {})) count[p.guildId] = (count[p.guildId] || 0) + 1;
  const guilds = Object.values(b.guilds || {}).map((g) => ({ name: g.name, alliance: g.alliance || "", count: count[g.id] || 0, kills: g.kills || 0, deaths: g.deaths || 0, fame: g.killFame || 0 })).sort((x, y) => y.count - x.count);
  return { battle: { id: b.id, start_time: b.startTime, end_time: b.endTime, cluster: b.clusterName || "", total_kills: b.totalKills || 0, total_fame: b.totalFame || 0,
    our_count: ours.length, total_count: Object.keys(b.players || {}).length, guilds, players, fetched_at: nowIso() }, deaths };
}
let scanning = false;
async function syncBattles() {
  if (scanning) return; scanning = true;
  try {
    const known = new Set(T("battles").map((b) => b.id)), weeks = new Set(); let n = 0;
    for (let page = 0; page < 40; page++) {
      const list = await albion(`${API}/battles?offset=${page * 50}&limit=50&sort=recent&guildId=${GUILD}`);
      let fresh = 0;
      for (const b of list) {
        if (known.has(b.id) || Date.now() - Date.parse(b.startTime) > 7 * 864e5) continue;
        fresh++;
        if (Date.now() - Date.parse(b.endTime) < 10 * 60e3) continue;   // pas encore finie : au prochain passage
        const ours = Object.values(b.players || {}).filter((p) => p.guildId === GUILD).length;
        const { battle, deaths } = summarize(b, ours >= 5 ? await battleEvents(b.id) : []);
        T("battles").push(battle); T("battle_deaths").push(...deaths); known.add(b.id); n++;
        weeks.add(mondayOf(battle.start_time));
        await sleep(ours >= 5 ? 500 : 100);
      }
      const oldest = list.length ? Date.parse(list[list.length - 1].startTime) : 0;
      if (!fresh || list.length < 50 || Date.now() - oldest > 7 * 864e5) break;
      await sleep(1000);
    }
    const from = mondayOf(liveFrom());
    for (const w of weeks) if (w >= from) rebuildWeek(w);
    if (n) { save(); console.log(`Batailles : ${n} nouvelle(s), semaines recalculées : ${[...weeks].join(", ")}`); }
  } catch (e) { console.error("Batailles :", e.message); }
  finally { scanning = false; }
}

/* ============ serveur HTTP ============ */
const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml", ".webp": "image/webp", ".ico": "image/x-icon" };
/* ============ fichiers : captures de spé et preuves d'avertissement (data/files/<dossier>/<chemin>) ============ */
const FILE_DIR = path.join(DATA_DIR, "files");
// dossier -> droit pour lire, pour écrire (null = tout compte connecté)
const BUCKETS = { "spec-shots": { read: null, write: null }, proofs: { read: "bilan_view", write: "decisions_write" } };
const FILE_MAX = 5 * 1024 * 1024;
async function files(req, res, user, rest) {
  const [bucket, ...parts] = rest.split("/").map(decodeURIComponent), rel = parts.join("/"), B = BUCKETS[bucket];
  if (!B || !/^[\w.@-]+(\/[\w.@-]+)*$/.test(rel) || rel.split("/").includes("..")) return send(res, 404, { error: "Fichier inconnu." });
  if (!user) return send(res, 401, { error: "Connecte-toi d'abord." });
  const perms = permsOf(user), f = path.join(FILE_DIR, bucket, rel);
  if (req.method === "GET") {
    if (B.read && !perms.has(B.read)) return send(res, 403, { error: "Droit insuffisant." });
    return fs.readFile(f, (e, d) => { if (e) return send(res, 404, { error: "Fichier introuvable." }); res.writeHead(200, { "Content-Type": "image/webp", "Cache-Control": "private, max-age=3600" }); res.end(d); });
  }
  if (B.write && !perms.has(B.write)) return send(res, 403, { error: "Droit insuffisant." });
  if (req.method === "PUT") {
    const chunks = []; let n = 0;
    for await (const c of req) { n += c.length; if (n > FILE_MAX) return send(res, 413, { error: "Image trop lourde (5 Mo maximum)." }); chunks.push(c); }
    fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, Buffer.concat(chunks));
    return send(res, 200, { data: { path: rel } });
  }
  if (req.method === "DELETE") { fs.rmSync(f, { force: true }); return send(res, 200, { data: null }); }
  return send(res, 405, { error: "Méthode non autorisée." });
}
function send(res, code, obj) { res.writeHead(code, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }); res.end(JSON.stringify(obj)); }
function body(req) {
  return new Promise((ok, ko) => { let s = ""; req.on("data", (c) => { s += c; if (s.length > 2e6) { ko(new Error("Requête trop grosse.")); req.destroy(); } }); req.on("end", () => { try { ok(s ? JSON.parse(s) : {}); } catch { ko(new Error("JSON invalide.")); } }); });
}
async function api(req, res, url) {
  const route = url.pathname.slice(4);
  if (route === "/health") return send(res, 200, { ok: true });
  if (route === "/auth/me") { const u = userOf(req); return send(res, 200, { user: u }); }
  if (route === "/albion/check") return send(res, 200, await checkPlayer(url.searchParams.get("name")));
  if (route.startsWith("/files/")) return files(req, res, userOf(req), route.slice(7));
  if (req.method !== "POST") return send(res, 405, { error: "Méthode non autorisée." });
  const b = await body(req);
  if (route === "/auth/login") {
    if (tooMany(req)) return send(res, 429, { error: "Trop d'essais, attends une minute." });
    const acc = DB.accounts.find((a) => a.username.toLowerCase() === String(b.username || "").trim().toLowerCase());
    if (!acc || !checkPass(acc, String(b.password || ""))) return send(res, 401, { error: "Pseudo ou mot de passe incorrect." });
    if (profileOf(acc.id)?.role === "refused") return send(res, 403, { error: "Accès retiré." });
    openSession(res, acc.id); return send(res, 200, { user: { id: acc.id } });
  }
  if (route === "/auth/signup") {
    if (tooMany(req)) return send(res, 429, { error: "Trop d'essais, attends une minute." });
    const username = String(b.username || "").trim(), password = String(b.password || "");
    if (!PSEUDO_RE.test(username)) return send(res, 400, { error: "Pseudo invalide : 3 à 20 caractères, lettres, chiffres, _ . ou -" });
    if (password.length < 8) return send(res, 400, { error: "Mot de passe trop court (8 caractères minimum)." });
    if (pseudoTaken(username)) return send(res, 400, { error: "Ce pseudo est déjà pris." });
    const p = await checkPlayer(b.player);
    if (!p.found) return send(res, 400, { error: p.error || "Personnage introuvable sur le serveur Europe." });
    if (!p.inGuild) return send(res, 403, { error: `${p.name} n'est pas dans la guilde ${GUILD_NAME}${p.guild ? " (guilde actuelle : " + p.guild + ")" : ""}.` });
    if (T("profiles").some((x) => String(x.player || "").toLowerCase() === p.name.toLowerCase() && DB.accounts.some((a) => a.id === x.id)))
      return send(res, 400, { error: `Un compte existe déjà pour ${p.name}.` });
    const id = crypto.randomUUID(), salt = crypto.randomBytes(16).toString("hex");
    const first = !DB.accounts.length;
    DB.accounts.push({ id, username, salt, hash: hashPass(password, salt), created_at: nowIso() });
    T("profiles").push({ id, pseudo: username, role: first ? "owner" : "member", created_at: nowIso(), player: p.name, player_verified: true, in_guild: true, review_cats: null });
    openSession(res, id); save();
    console.log(`Compte créé : ${username} (${p.name})${first ? " — propriétaire" : ""}`);
    return send(res, 200, { user: { id } });
  }
  if (route === "/auth/logout") {
    const tok = parseCookies(req).af_sess; if (tok) { delete DB.sessions[tok]; save(); }
    res.setHeader("Set-Cookie", "af_sess=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0"); return send(res, 200, { ok: true });
  }
  const user = userOf(req);
  if (!user) return send(res, 401, { error: "Connexion requise." });
  if (route === "/q") return send(res, 200, { data: query(user, b) });
  if (route.startsWith("/rpc/")) {
    const fn = RPC[route.slice(5)];
    if (!fn) return send(res, 400, { error: "Fonction inconnue." });
    return send(res, 200, { data: fn(user, b) ?? null });
  }
  return send(res, 404, { error: "Route inconnue." });
}
function serveFile(req, res, url) {
  let u = decodeURIComponent(url.pathname); if (u === "/") u = "/index.html";
  const f = path.normalize(path.join(ROOT, u)), rel = path.relative(ROOT, f);
  if (rel.startsWith("..") || path.isAbsolute(rel) || /(^|[\\/])(\.|data[\\/]|data$|node_modules)/.test(rel) || rel === "server.js") { res.writeHead(404); return res.end("404"); }
  fs.readFile(f, (e, d) => {
    if (e) { res.writeHead(404); return res.end("404"); }
    res.writeHead(200, { "Content-Type": MIME[path.extname(f)] || "application/octet-stream", "Cache-Control": "no-cache" }); res.end(d);
  });
}

/* ============ démarrage ============ */
loadDb();
if (process.argv[2] === "role") {
  const [, , , who, role] = process.argv;
  const acc = DB.accounts.find((a) => a.username.toLowerCase() === String(who || "").toLowerCase());
  if (!acc || !["member", "reviewer", "staff", "admin", "owner", "refused"].includes(role)) { console.log("Usage : node server.js role <pseudo> <member|reviewer|staff|admin|owner|refused>"); process.exit(1); }
  profileOf(acc.id).role = role; saveNow(); console.log(`${acc.username} : ${role}`); process.exit(0);
}
http.createServer((req, res) => {
  const url = new URL(req.url, "http://localhost");
  if (url.pathname.startsWith("/api/")) api(req, res, url).catch((e) => send(res, 400, { error: e.message || String(e) }));
  else serveFile(req, res, url);
}).listen(PORT, () => console.log(`ANY FIGHT : http://localhost:${PORT}`));
if (process.env.NO_SYNC !== "1") {
  syncRoster().catch((e) => console.error("Guilde :", e.message)).then(syncBattles);
  setInterval(() => syncRoster().catch((e) => console.error("Guilde :", e.message)), 60 * 60e3).unref?.();
  setInterval(syncBattles, 10 * 60e3).unref?.();
}
process.on("SIGINT", () => { saveNow(); process.exit(0); });
