// ANY FIGHT — Configuration, état, utilitaires et règles métier (présences, vie dans la guilde)
// Scripts classiques chargés dans l'ordre par index.html : ils partagent la même portée globale.

/* ============ configuration ============ */
const sb = createApiClient();   // js/api.js

const DEC = {
  justifie:{label:"Justifié / AFK", tone:"ok"},                         // absence justifiée ou AFK prévenu (précise dans la note)
  excuse:{label:"Excusé", short:"Excusé", tone:"ok"},                    // ancien choix, gardé pour l'historique
  warn:{label:"Avertissement", tone:"warn"},
  conseil:{label:"À contacter", tone:"danger"},                          // un staff doit le contacter, puis 2e chance ou kick
  contacte:{label:"Contacté", tone:"warn"},                             // contacté par le staff, en attente de décision
  second:{label:"2e chance", tone:"warn"},
  kick:{label:"Kick", tone:"danger"},
};
const STATUS = {
  "":{label:"Standard"}, jour:{label:"Joue en journée"}, alt:{label:"Reroll / alt"},
  afk:{label:"AFK déclaré"}, exempt:{label:"Exempté (autre)"}, seuil:{label:"Seuil personnalisé"},
};
const CAT = { todo:"À traiter", contact:"À contacter", contacte:"Contactés", traite:"Traités", exempt:"Exemptés", ok:"Au-dessus du seuil", hors:"Hors guilde", all:"Tous" };
const GROUPS = ["Caller","Tank","Support","Heal","DPS","Battlemount"];
const KICK_REASONS = ["Inactivité","Présences insuffisantes","Comportement","Autre"];
const EVENT = { arrivee:{label:"Arrivée", tone:"ok"}, kick:{label:"Kick", tone:"danger"}, depart:{label:"Départ", tone:"warn"}, retour:{label:"Retour", tone:"ok"} };
// État d'un joueur dans la guilde (voir memberState)
const MSTATE = {
  membre:{label:"Membre"},
  kick_a_faire:{label:"Kick à faire en jeu", cls:"danger"}, retour:{label:"De retour en jeu ?", cls:"warn"},
  kicke:{label:"Kické"}, parti:{label:"Parti"}, depart_a_confirmer:{label:"Vient de partir", cls:"warn"},
  attente:{label:"Pas encore dans la liste Albion", cls:"new"},
};

/* ============ état ============ */
const S = {
  view:"loading",           // loading | auth | recovery | pseudo | pending | refused | error | app
  authMsg:null, config:{},
  vods:[], criteria:[], rnotes:new Map(), medians:{}, pp:null, ppDirty:false,   // page joueur
  user:null, me:null,       // me = profil {id,pseudo,role}
  weeks:new Map(), dec:new Map(), players:new Map(), profiles:new Map(),
  roster:null, events:[], catalog:[], postes:[], groles:[], wmap:new Map(), compos:[], compo:null, compoEdit:false, specsBy:new Map(), shotsBy:new Map(), reviews:[], items:new Map(), itemLabels:new Map(), builds:[],   // + rôles de la guilde
  rfilter:[], psort:"alertes",   // liste officielle la plus récente, journal de guilde, postes connus
  week:null, tab:"bilan", filter:"todo", q:"", pq:"", pfilter:"membres",
  sel:new Set(), drawer:null, modal:null,
};
let channel = null;

/* ============ utilitaires ============ */
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const fmtD = iso => new Date(iso+"T12:00:00Z").toLocaleDateString("fr-FR",{day:"numeric",month:"short",timeZone:"UTC"});
const fmtDT = iso => new Date(iso).toLocaleString("fr-FR",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"});
const weekLabel = w => `${fmtD(w.start)} → ${fmtD(w.end)} ${w.start.slice(0,4)}`;
const weekIds = () => [...S.weeks.keys()].sort();
// Semaine finie (dimanche passé, UTC) : la semaine en cours se remplit en direct, ses présences sont provisoires
const weekDone = w => !!w && w.end < new Date().toISOString().slice(0,10);
const doneWeekIds = () => weekIds().filter(id=>weekDone(S.weeks.get(id)));
const dkey = (w,n) => w+"|"+n;
const r2 = n => Math.round(n*100)/100;
const PSEUDO_RE = /^[A-Za-zÀ-ÿ0-9_.-]{3,20}$/;
const ROLE = { owner:"Propriétaire", admin:"Admin", staff:"Staff", reviewer:"Reviewer", member:"Membre", pending:"En attente", refused:"Accès retiré" };
// Les tables signent avec l'identifiant du compte : on affiche son pseudo (jamais d'email)
function shortBy(id){
  if (!id) return "";
  if (id==="auto") return "relevé automatique";
  const p=S.profiles.get(id);
  if (p) return p.pseudo || "compte sans pseudo";
  return "compte supprimé";
}
const isAdmin = () => can("accounts_manage");
function toast(msg, kind="err"){ const t=document.createElement("div"); t.className="toast "+kind; t.textContent=msg; document.body.appendChild(t); setTimeout(()=>t.remove(), 4500); }
function previousWeek(){
  const now=new Date(), day=(now.getUTCDay()+6)%7;
  const mon=Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),now.getUTCDate()-day);
  return {start:new Date(mon-7*864e5).toISOString().slice(0,10), end:new Date(mon-864e5).toISOString().slice(0,10)};
}

/* ============ logique métier ============ */
const meta = n => S.players.get(n) || {};
const decisionOf = (wid,n) => S.dec.get(dkey(wid,n)) || null;
function isExempt(m, w){
  const s=m.status||"";
  if (s==="jour"||s==="alt"||s==="exempt") return true;
  // AFK sur une période : la semaine compte si elle la recoupe (début facultatif)
  if (s==="afk") return (!m.until || m.until >= w.start) && (!m.afk_from || !w.end || m.afk_from <= w.end);
  return false;
}
// pourquoi un joueur est exempté d'attendance (statut de sa fiche, AFK) ; "" s'il ne l'est pas
function exemptWhy(m, w, n){
  if (!isExempt(m, w)) return "";
  const s=m.status||"", note=m.note ? ` (${m.note})` : "";
  if (s==="afk") return `AFK déclaré${m.afk_from?` du ${fmtD(m.afk_from)}`:""}${m.until?` jusqu'au ${fmtD(m.until)}`:""}${note}`;
  return `statut « ${STATUS[s]?.label||s} »${note}`;
}
// semaine (lundi → dimanche, UTC) d'une date
function weekOfDay(day){ const d=new Date(String(day).slice(0,10)+"T00:00:00Z"), k=(d.getUTCDay()+6)%7, mon=new Date(d.getTime()-k*864e5); return {start:mon.toISOString().slice(0,10), end:new Date(mon.getTime()+6*864e5).toISOString().slice(0,10)}; }
function thresholdFor(m, w){ return (m.status==="seuil" && m.threshold!=null && m.threshold!=="") ? +m.threshold : (w.threshold ?? 5); }
const WKIND = { absence:"Absence à un call", stuff:"Erreur de stuff", comportement:"Comportement", autre:"Autre" };
const warningsOf = n => (S.warnings||[]).filter(x=>x.player===n);
const finesOf = n => (S.fines||[]).filter(x=>x.player===n);
// avertissements en cours (pas encore transformés en amende), du plus ancien au plus récent ; beforeWid : avant cette semaine
function strikes(n, beforeWid){
  return warningsOf(n).filter(x=>!x.fine_id && (!beforeWid || x.happened_on < beforeWid))
    .map(x=>({...x, week:x.happened_on, note:[x.call_name, x.reason].filter(Boolean).join(" : ")}))
    .sort((a,b)=>a.week.localeCompare(b.week) || a.id-b.id);
}
/* ---------- date d'arrivée dans la guilde ---------- */
// Par ordre de confiance : fiche (saisie du staff), première apparition dans la liste
// des membres depuis le début du suivi. Jamais après sa première présence en combat. null = membre depuis avant le suivi.
let ARR=null;   // cache, vidé à chaque rendu
function arrivals(){
  if (ARR) return ARR;
  ARR=new Map();
  const firstAtt=new Map(); for (const id of weekIds()) for (const [n,p] of Object.entries(S.weeks.get(id).players)) if ((p.att||0)>0 && !firstAtt.has(n)) firstAtt.set(n, id);
  // début du suivi : une date de fiche égale à ce jour-là vient de l'ancien remplissage par défaut, pas d'une vraie arrivée
  const start=weekIds().map(id=>{ const w=S.weeks.get(id); return (w.rosterAt||w.importedAt||w.start||"").slice(0,10); }).filter(Boolean).sort()[0];
  for (const n of new Set([...roster().names, ...S.players.keys(), ...(S.rhist?.keys?.()||[])])){
    const m=meta(n);
    if (m.joined_at && m.joined_at!==start){ const fa=firstAtt.get(n); ARR.set(n, fa && fa<m.joined_at ? {date:fa, src:"première présence"} : {date:m.joined_at, src:"fiche"}); continue; }
    let a=null, src="";
    const seen=S.rhist?.get(n); if (seen){ a=seen.slice(0,10); src="liste des membres"; }
    if (a && firstAtt.has(n) && firstAtt.get(n)<a){ a=firstAtt.get(n); src="première présence"; }
    if (a) ARR.set(n, {date:a, src});
  }
  return ARR;
}
const arrivalOf = n => arrivals().get(n) || null;
// Membre pendant cette semaine : dans la liste des membres de la semaine, et arrivé au plus tard le jeudi
const arrivedBy = (n, w) => { const a=arrivalOf(n); return !a || a.date <= addDays(w.start, 3); };   // arrivé au plus tard le jeudi : la semaine compte
const inWeek = (n, w) => w.roster.includes(n) && arrivedBy(n, w);
const staffNote = n => (S.pnotes||[]).find(x=>x.player===n)?.body || meta(n).note || "";
const bilanCat = (n, w, wid) => isMemberState(memberState(n)) ? catOf(n, w, wid) : "hors";
function prevWeekOf(wid){ const ids=weekIds(), i=ids.indexOf(wid); return i>0 ? S.weeks.get(ids[i-1]) : null; }
function catOf(n, w, wid){
  if (!inWeek(n, w)) return "hors";
  const m=meta(n), att=w.players[n]?.att||0;
  if (att >= thresholdFor(m,w)) return "ok";
  if (isExempt(m,w)) return "exempt";
  // circuit : À traiter → À contacter → Contactés → Traités (décision finale)
  const d=decisionOf(wid,n)?.d;
  if (d==="contacte") return "contacte";
  if (d==="conseil") return "contact";
  if (d) return "traite";
  return "todo";
}
// Une semaine d'un joueur : présences, seuil, état (ok, en dessous, zéro, exempté, hors guilde)
function weekCell(n, id){
  const w=S.weeks.get(id), member=inWeek(n, w), notYet=w.roster.includes(n) && !member, att=w.players[n]?.att||0, m=meta(n), thr=thresholdFor(m,w);
  let c="out"; if (member||att){ if (att>=thr) c="ok"; else if (member && isExempt(m,w)) c="ex"; else if (!weekDone(w)) c="live"; else c = att ? "low" : "zero"; }
  return {id, w, member, notYet, att, thr, c};
}
const MOIS = ["janv.","févr.","mars","avr.","mai","juin","juil.","août","sept.","oct.","nov.","déc."];
// Historique : les `count` dernières semaines une par une ; avec months, les semaines du mois en cours une par une
// et les mois précédents en une case chacun (total dans la case, détail de chaque semaine dans la bulle). Bulles immédiates au survol.
function histCells(n, uptoWid, count=4, {months=false}={}){
  const ids=weekIds().filter(id=>id<=uptoWid), ym=uptoWid.slice(0,7);
  const recent=months ? ids.filter(id=>id.slice(0,7)===ym) : ids.slice(-count), older=months ? ids.filter(id=>id.slice(0,7)<ym).slice(-26) : [];
  const groups=new Map();
  for (const id of older) (groups.get(id.slice(0,7)) || groups.set(id.slice(0,7),[]).get(id.slice(0,7))).push(weekCell(n,id));
  const monthHtml=[...groups.entries()].slice(-6).map(([ym, cells])=>{
    const inG=cells.filter(x=>x.member||x.att), tot=cells.reduce((a,x)=>a+x.att,0);
    // couleur du mois : toutes ses semaines au seuil (ou exemptées) = vert, aucune présence = rouge, sinon orange
    const c = !inG.length ? "out" : inG.every(x=>x.c==="ok"||x.c==="ex") ? (inG.every(x=>x.c==="ex")?"ex":"ok") : tot ? "low" : "zero";
    const name=MOIS[+ym.slice(5,7)-1];
    const tip=`${name} ${ym.slice(0,4)} · ${tot} présence${tot>1?"s":""} — ${cells.map(x=>`${fmtD(x.id)} : ${x.member||x.att?`${x.att}/${x.thr}`:"hors guilde"}`).join(" · ")}`;
    return `<span class="${c} mo" data-tip="${esc(tip)}" aria-label="${esc(tip)}"><small>${name}</small>${inG.length?tot:"–"}</span>`;
  }).join("");
  const weekHtml=recent.map(id=>{
    const x=weekCell(n,id), tip=`${weekLabel(x.w)} · ${x.att}/${x.thr} présence${x.att>1?"s":""}${weekDone(x.w)?"":" · semaine en cours"}${x.member?"":x.notYet?" · pas encore arrivé":" · hors guilde"}`;
    return `<span class="${x.c}${id===uptoWid?" cur":""}" data-tip="${esc(tip)}" aria-label="${esc(tip)}">${x.member||x.att?x.att:"–"}</span>`;
  }).join("");
  return monthHtml + (monthHtml && weekHtml ? `<i class="hist-sep" aria-hidden="true"></i>` : "") + weekHtml;
}
function statusTag(m, w){
  const s=m.status||"";
  if (!s) return "";
  let t=STATUS[s].label;
  if (s==="afk" && m.until) t += m.afk_from ? ` du ${fmtD(m.afk_from)} au ${fmtD(m.until)}` : ` jusqu'au ${fmtD(m.until)}`;
  if (s==="seuil") t = `Seuil ${m.threshold}`;
  const cls = s==="seuil" ? "" : (w && !isExempt(m,w) ? "" : "exempt");
  return `<span class="tag ${cls}" title="${esc(m.name?staffNote(m.name):(m.note||''))}">${esc(t)}</span>`;
}

/* ============ vie dans la guilde (fiches) ============ */
const today = () => new Date().toISOString().slice(0,10);
function addDays(iso, n){ return new Date(Date.parse(iso+"T12:00:00Z")+n*864e5).toISOString().slice(0,10); }
function latestWeek(){ const ids=weekIds(); return ids.length ? S.weeks.get(ids[ids.length-1]) : null; }
// Liste officielle des membres la plus récente : dernier relevé de la guilde ou liste de la semaine
let RC=null;   // cache, vidé à chaque rendu
function roster(){
  if (RC) return RC;
  const lw=latestWeek();
  if (S.roster?.fetched_at && (!lw || S.roster.fetched_at >= (lw.importedAt||""))) {
    RC={names:new Set(S.roster.members.map(m=>m.name)), ids:new Map(S.roster.members.map(m=>[m.name,m.id])), at:S.roster.fetched_at};
  } else RC={names:new Set(lw?.roster||[]), ids:new Map(), at:lw?.importedAt||null};
  return RC;
}
// Déjà passé par la guilde : dans une liste des membres, ou dans les présences d'une semaine
// (un joueur parti avant la première récupération de la liste n'apparaît que là)
// Première apparition dans la liste des membres (date du relevé), pour préremplir l'arrivée
function firstSeen(n){
  for (const id of weekIds()){ const w=S.weeks.get(id); if (w.roster.includes(n)) return (w.rosterAt||w.importedAt||w.start).slice(0,10); }
  return roster().names.has(n) && roster().at ? roster().at.slice(0,10) : today();
}
function memberState(n){
  const m=meta(n), inG=roster().names.has(n);
  if (m.left_at){
    if (inG) return m.left_reason==="kick" ? "kick_a_faire" : "retour";
    return m.left_reason==="kick" ? "kicke" : "parti";
  }
  if (inG) return "membre";
  // jamais vu dans une liste des membres et compte ou fiche récent : recrue qu'Albion n'affiche pas encore, pas un départ
  return !everInRoster(n) && isRecentRecruit(n) ? "attente" : "depart_a_confirmer";
}
function isRecentRecruit(n){
  const since=addDays(today(), -14), lo=n.toLowerCase();
  if ((meta(n).joined_at||"") >= since) return true;
  for (const p of S.profiles?.values?.()||[]) if (p.player?.toLowerCase()===lo && (p.created_at||"").slice(0,10) >= since) return true;
  return false;
}
function everInRoster(n){
  if (S.rhist?.has?.(n)) return true;
  for (const w of S.weeks.values()) if (w.roster.includes(n)) return true;
  return false;
}
const isMemberState = s => ["membre","kick_a_faire","retour","attente"].includes(s);
// « membre » n'a pas de tag : le rôle (Membres / Membres Trials) le montre déjà
function stateTag(n){ const s=memberState(n), d=MSTATE[s]; return s==="membre" ? "" : `<span class="tag ${d.cls||''}">${esc(d.label)}</span>`; }
// Arrivés depuis le début du suivi, sans fiche remplie
function newcomersWithoutSheet(){
  const ids=weekIds(); if (!ids.length) return [];
  const first=new Set(S.weeks.get(ids[0]).roster);
  return [...roster().names].filter(n=>!first.has(n) && !meta(n).joined_at).sort((a,b)=>a.localeCompare(b));
}
function posLabel(p){ return [p.role,p.spec].filter(Boolean).join(" · "); }
function eventsOf(n){ return S.events.filter(e=>e.name===n); }
