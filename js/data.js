// ANY FIGHT — Chargement des données, connexion et écritures
// Scripts classiques chargés dans l'ordre par index.html : ils partagent la même portée globale.

/* ============ chargement ============ */
function weekFromRow(r){ return {start:r.id, end:r.end_date, minPlayers:r.min_players, threshold:r.threshold, roster:r.roster||[], players:r.players||{}, rosterAt:r.roster_at, importedAt:r.imported_at, importedBy:r.imported_by, battles:r.battles, hasGear:r.has_gear}; }
function decFromRow(r){ return {d:r.decision, note:r.note||"", by:r.updated_by, at:r.updated_at, contacted:r.contacted_at||null}; }
const SHEET_COLS = ["prev_guild","vouched_by","arrived_with","small_exp","spec_todo","status","afk_from","until","threshold","note","albion_id","roles","joined_at","recruited_by","trial_until","availability","positions","compo_postes","left_at","left_reason","left_note","small_access","watch","watch_reason","watch_since","follow_ref","follow_next","watch_ignored_until"];
function playerFromRow(r){
  const m={exists:true, by:r.updated_by, at:r.updated_at};
  for (const c of SHEET_COLS) m[c]=r[c];
  m.status=m.status||""; m.note=m.note||""; m.left_note=m.left_note||"";
  m.availability=m.availability||{}; m.positions=Array.isArray(m.positions)?m.positions:[]; m.compo_postes=m.compo_postes&&typeof m.compo_postes==="object"?m.compo_postes:{}; m.roles=Array.isArray(m.roles)?m.roles:[];
  return m;
}

// Semaines : toutes en version légère (présences), le détail lourd (armes, stats, stuff) pour les plus récentes seulement.
// Une année d'historique pèse ~10 fois moins à l'ouverture ; le détail plus ancien se charge si on choisit une période plus longue.
const HEAVY_WEEKS = 12;
let HEAVY_LOADED = 0;
async function loadWeeks(){
  const want=Math.max(HEAVY_WEEKS, typeof PLAY_WEEKS==="number" ? PLAY_WEEKS : 0);
  const [slim, heavy]=await Promise.all([sb.rpc("weeks_slim"), weeksHeavy(want)]);
  if (slim.error || !Array.isArray(slim.data)){   // fonction pas encore installée : tout en une fois, comme avant
    const {data,error}=await sb.from("weeks").select("*"); if (error) throw error;
    S.weeks=new Map(data.map(r=>[r.id, weekFromRow(r)])); HEAVY_LOADED=Infinity; RC=null; renderDatalists(); return;
  }
  if (heavy.error) throw heavy.error;
  S.weeks=new Map(slim.data.map(r=>[r.id, weekFromRow(r)]));
  for (const h of heavy.data||[]) { const w=S.weeks.get(h.id); if (w) w.players=h.players||{}; }
  HEAVY_LOADED=want; GEAR_LOADED=heavy.withGear ? want : 0; applyAttendance(); RC=null; renderDatalists();
}
// Une semaine recalculée (nouvelle bataille relevée) : relue seule, avec tout son détail
async function loadWeek(id){
  if (!S.weeks?.size) return loadWeeks();
  const {data,error}=await sb.from("weeks").select("*").eq("id", id).maybeSingle();
  if (error || !data) return;
  const w=weekFromRow(data); w.hasGear=Object.values(w.players).some(p=>p.g);
  S.weeks.set(id, w); applyAttendance(); RC=null; if (typeof PERF_CACHE!=="undefined") PERF_CACHE=null;
}
// Détail des semaines sans le stuff porté (weeks_heavy) ; base pas encore à jour : tout, comme avant
async function weeksHeavy(k){
  const r=await sb.rpc("weeks_heavy",{k});
  if (!r.error && Array.isArray(r.data)) return {data:r.data, error:null, withGear:false};
  const o=await sb.from("weeks").select("id,players").order("id",{ascending:false}).limit(k);
  return {...o, withGear:true};
}
// Stuff porté en combat (comparaison au build) : chargé seulement quand une page en a besoin, puis l'écran se met à jour
let GEAR_LOADED=0, GEAR_P=null;
function needGear(k){
  if (k<=GEAR_LOADED || GEAR_P) return;
  GEAR_P=sb.rpc("weeks_gear",{k}).then(({data,error})=>{
    if (error || !Array.isArray(data)){ console.warn("stuff porté indisponible :", error?.message); GEAR_LOADED=k; return; }
    for (const x of data){ const w=S.weeks.get(x.id); if (!w) continue; for (const [n,g] of Object.entries(x.gear||{})) (w.players[n] ||= {att:0, bb:0}).g=g; }
    GEAR_LOADED=k; RC=null; render();
  }).finally(()=>{ GEAR_P=null; });
}
// Détail des semaines plus anciennes, à la demande (période « Tout », 26 semaines…)
async function ensureHeavyWeeks(k){
  if (k<=HEAVY_LOADED) return;
  const {data,error,withGear}=await weeksHeavy(k);
  if (error){ toast("Semaines plus anciennes non chargées : "+error.message); return; }
  // le stuff déjà chargé est gardé (il n'est pas dans ce détail)
  for (const h of data) { const w=S.weeks.get(h.id); if (!w) continue; const old=w.players||{}; w.players=h.players||{}; if (!withGear) for (const [n,p] of Object.entries(old)) if (p.g && w.players[n]) w.players[n].g=p.g; }
  HEAVY_LOADED=k; if (withGear) GEAR_LOADED=Math.max(GEAR_LOADED,k); applyAttendance(); PERF_CACHE=null; RC=null;
}
// Présences comptées dans une semaine : les batailles de la guilde relevées sur l'API Albion.
// Timers (heures UTC, timer_main et timer_extra dans app_config). Un combat compte pour le timer H s'il commence à l'heure H ou H+1
// (ex. main 20 h : de 20:00 à 21:59 UTC). Si deux timers conviennent, le plus récent l'emporte.
// Attendance = main timer ; attendance étendue = main + secondaires. Chaque combat compte 1.
const hoursOf = v => String(v??"").split(/[,; ]+/).map(x=>parseInt(x,10)).filter(h=>h>=0 && h<=23);
function attTimers(){
  const main=hoursOf(S.config?.timer_main ?? "20"), extra=hoursOf(S.config?.timer_extra ?? "16,18,22");
  return {main:new Set(main.length?main:[20]), all:new Set([...(main.length?main:[20]), ...extra])};
}
// clé « AAAA-MM-JJTHH » du timer auquel rattacher un instant (ms), ou null s'il ne tombe dans aucun timer
function timerSlot(ms, hours){
  if (!isFinite(ms)) return null;
  const H=3600e3, day=Math.floor(ms/864e5)*864e5; let best=null;
  for (const d of [day, day-864e5]) for (const h of hours){ const st=d+h*H; if (ms>=st-H/2 && ms<st+2*H && (best===null || st>best)) best=st; }
  return best===null ? null : new Date(best).toISOString().slice(0,13);
}
function applyAttendance(){
  if (!S.weeks?.size) return;
  const T=attTimers();
  for (const w of S.weeks.values()){
    for (const p of Object.values(w.players)) if (p.bb===undefined) p.bb=p.att||0;
    // semaine avec l'heure des combats : attendance par timer ; sinon le total de la semaine
    w.timed=Object.values(w.players).some(p=>Array.isArray(p.h));
    for (const p of Object.values(w.players)){
      if (w.timed){
        // détail par timer (fiche joueur) : {k, f: combats, c: compté, main}
        const det=new Map(), slot=k=>det.get(k)||det.set(k,{k, f:0, v:[], main:T.main.has(+k.slice(11,13))}).get(k); let off=0;
        for (const f of p.h||[]){ const k=timerSlot(Date.parse(f+":00:00Z"), T.all); if (k) slot(k).f++; else off++; }
        let m=0, x=0;
        for (const s of det.values()){ s.c=s.f; if (s.main) m+=s.c; x+=s.c; }
        p.att=m; p.attExt=x; p.det=[...det.values()].sort((a,b)=>a.k<b.k?-1:1); p.off=off;
      } else { p.att=p.bb; p.attExt=null; }
    }
  }
  RC=null; if (typeof PERF_CACHE!=="undefined") PERF_CACHE=null;
}
async function loadProfiles(){
  const {data,error}=await sb.from("profiles").select("*"); if (error) throw error;
  S.profiles=new Map(data.map(p=>[p.id,p])); if (S.user) S.me=S.profiles.get(S.user.id)||S.me;
}
async function loadPlayers(){ const {data,error}=await sb.from("player_status").select("*"); if (error) throw error; S.players=new Map(data.map(r=>[r.name, playerFromRow(r)])); }
async function loadDecisions(){
  const m=new Map(); const page=1000;
  for (let from=0;;from+=page){
    const {data,error}=await sb.from("decisions").select("*").order("week_id").order("player").range(from, from+page-1);
    if (error) throw error;
    data.forEach(r=>m.set(dkey(r.week_id,r.player), decFromRow(r)));
    if (data.length<page) break;
  }
  S.dec=m;
}
async function loadEvents(){ const {data,error}=await sb.from("member_events").select("*").order("date").order("id").limit(5000); if (error) throw error; S.events=data; }
// Réglages de la guilde (table app_config) : timers, objectifs de spé
async function loadConfig(){
  const {data}=await sb.from("app_config").select("key,value"); S.config=Object.fromEntries((data||[]).map(r=>[r.key,r.value]));
  const ok=parseInt(S.config.spec_ok,10), mn=parseInt(S.config.spec_min,10);
  SPEC_OK = ok>0 ? ok : 800; SPEC_MIN = mn>0 && mn<=SPEC_OK ? mn : Math.min(500, SPEC_OK);
}
async function loadRoster(){ const {data,error}=await sb.from("guild_roster").select("*").eq("id",1).maybeSingle(); if (error) throw error; S.roster=data; RC=null; renderDatalists(); }
async function loadGuildRoles(){ const {data,error}=await sb.from("guild_roles").select("name,position,color,is_trial,is_auto").order("position"); if (error) throw error; S.groles=data; }
// Postes de chaque compo (sans les titulaires), lisibles par tous les membres
// Avertissements, amendes (le joueur ne lit que les siens), suivi (staff seulement)
async function loadWarnings(){ const {data,error}=await sb.from("warnings").select("*").order("happened_on",{ascending:false}).order("id",{ascending:false}); S.warnings=error?[]:data; }
async function loadFines(){ const {data,error}=await sb.from("fines").select("*").order("created_at",{ascending:false}); S.fines=error?[]:data; }
async function loadRosterHistory(){
  const {data,error}=await sb.from("roster_history").select("name,first_seen");
  S.rhist=new Map(error ? [] : data.map(r=>[r.name, r.first_seen]));
}
async function loadPlayerNotes(){ if (!can("players_view")){ S.pnotes=[]; return; } const {data,error}=await sb.from("player_notes").select("*").order("created_at",{ascending:false}).limit(3000); S.pnotes=error?[]:data; }
async function loadCompoCatalog(){ const {data,error}=await sb.rpc("compo_catalog"); if (error){ console.warn("compos indisponibles :", error.message); S.compoCat=[]; return; } S.compoCat=(data||[]).filter(c=>(c.postes||[]).length); }
async function loadCompos(){ const {data,error}=await sb.from("compos").select("*").order("position"); if (error) throw error; S.compos=data.map(c=>({...c, parties:Array.isArray(c.parties)?c.parties:[]})); }
async function loadSpecs(){
  const m=new Map(); const page=1000;
  for (let from=0;;from+=page){
    const {data,error}=await sb.from("player_specs").select("player,branch,value,max_value,declared_at,id,poste,item_level").order("declared_at",{ascending:false}).order("id",{ascending:false}).range(from,from+page-1);
    if (error) throw error;
    for (const r of data) (m.get(r.player)||m.set(r.player,[]).get(r.player)).push(r);
    if (data.length<page) break;
  }
  S.specsBy=m;
}
async function loadReviews(){ const {data,error}=await sb.from("reviews").select("*").order("reviewed_at",{ascending:false}).order("id",{ascending:false}).limit(2000); if (error) throw error; S.reviews=data; }
// Ouverture du site en deux temps : l'essentiel du bilan d'abord (affiché tout de suite), le reste derrière
async function loadEssential(){ await Promise.all([loadWeeks(), loadProfiles(), loadPlayers(), loadDecisions(), loadEvents(), loadCatalog(), loadRoster(), loadGuildRoles(), loadConfig(), loadWarnings(), loadRosterHistory()]); applyAttendance(); }
async function loadRest(){ await Promise.all([loadCompos(), loadCompoCatalog(), loadSpecs(), loadReviews(), loadShots(), loadBuilds(), loadVods(), loadCriteria(), loadReviewNotes(), loadFines(), loadPlayerNotes()]); }
async function loadAll(){ await loadEssential(); await loadRest(); }

let reloadTimers={};
// Données arrivées en arrière-plan : on ne redessine jamais pendant une saisie, sinon la page redessinée
// ferme la liste ouverte et efface la recherche. On redessine dès que le champ est quitté.
let LIVE_PENDING=false;
function isTyping(){ const a=document.activeElement; if (!a || a===document.body) return false;
  return (a.tagName==="INPUT" && !["button","submit","checkbox","radio","range","color","file"].includes(a.type)) || a.tagName==="TEXTAREA" || a.tagName==="SELECT" || a.isContentEditable; }
function liveRender(){ if (isTyping()){ LIVE_PENDING=true; return; } LIVE_PENDING=false; render(); }
document.addEventListener("focusout", ()=>{ if (LIVE_PENDING) setTimeout(()=>{ if (LIVE_PENDING && !isTyping()) liveRender(); }, 250); });
function debounced(name, fn){ clearTimeout(reloadTimers[name]); reloadTimers[name]=setTimeout(async()=>{ try{ await fn(); liveRender(); }catch(e){ console.error(e); } }, 300); }
// Au retour sur l'onglet après plus de 10 minutes, on recharge les données
let HIDDEN_AT = 0;
document.addEventListener("visibilitychange", ()=>{
  if (document.visibilityState==="hidden"){ HIDDEN_AT=Date.now(); return; }
  if (S.view==="app" && HIDDEN_AT && Date.now()-HIDDEN_AT > 10*60e3) debounced("all", loadAll);
});

/* ============ authentification ============ */
let bootedFor=null;
function clearData(){ S.weeks=new Map(); S.dec=new Map(); S.players=new Map(); S.profiles=new Map(S.me?[[S.me.id,S.me]]:[]); S.sel.clear(); S.drawer=null; S.modal=null; }
// Décide quel écran montrer selon le profil du compte connecté
async function gate(){
  if (!S.me){ S.view="error"; S.errorMsg="Aucun profil trouvé pour ce compte. Préviens un admin."; return; }
  await loadPerms();
  // aucun droit : accès retiré
  if (!isOwner() && !S.perms.size){
    if (S.view==="app") clearData();
    S.view="refused"; return;
  }
  if (S.view!=="app"){
    S.view="loading"; render();
    await loadEssential(); S.REST_P=loadRest().then(()=>{ RC=null; render(); }).catch(e=>{ console.error("chargement en arrière-plan :", e); reportSiteError(e); });
    S.view="app"; if (location.hash){ readHash(); LAST_PAGE=null; }   // lien partagé : la page demandée, une fois les données là
  }
}
async function handleSession(session){
  if (!session){ bootedFor=null; S.user=null; S.me=null; clearData(); S.view="auth"; render(); return; }
  if (bootedFor===session.user.id) { S.user=session.user; return; }
  bootedFor=session.user.id; S.user=session.user; S.view="loading"; render();
  try {
    const {data,error}=await sb.from("profiles").select("*").eq("id",session.user.id).maybeSingle();
    if (error) throw error;
    S.me=data; S.profiles=new Map(data?[[data.id,data]]:[]);
    await gate(); render();
  } catch(e){
    console.error(e); S.view="error"; S.errorMsg=e.message||String(e); render(); reportSiteError(e);
  }
}
// Signale une panne de chargement au serveur (journal du serveur)
function reportSiteError(e){ try { sb.rpc("report_site_error",{p_page:location.hash||"/", p_msg:String(e?.message||e).slice(0,300)}).then(()=>{},()=>{}); } catch {} }
// Démarrage de la connexion : appelé à la fin de events.js, une fois TOUS les scripts chargés
// (sur le réseau, les fichiers arrivent un par un : démarrer plus tôt appellerait des fonctions pas encore définies)
async function startAuth(){
  sb.auth.onAuthStateChange((event, session)=>{
    setTimeout(()=>handleSession(session), 0);   // hors du callback
  });
}

/* ============ écritures ============ */
async function saveDecisions(wid, rows){
  // rows: [{player, decision?, note?}]
  for (const r of rows){
    const k=dkey(wid,r.player), cur=S.dec.get(k)||{d:null,note:""};
    if (r.decision==="contacte" && !cur.contacted) cur.contacted=new Date().toISOString();
    else if (cur.d==="contacte" && (r.decision===null || r.decision==="conseil")) cur.contacted=null;
    S.dec.set(k, {...cur, ...(r.decision!==undefined?{d:r.decision}:{}), ...(r.note!==undefined?{note:r.note}:{}), by:S.user.id, at:new Date().toISOString()});
  }
  render();
  const payload=rows.map(r=>({week_id:wid, player:r.player, ...(r.decision!==undefined?{decision:r.decision}:{}), ...(r.note!==undefined?{note:r.note}:{})}));
  const {error}=await sb.from("decisions").upsert(payload,{onConflict:"week_id,player"});
  if (error){ toast("Décision non enregistrée : "+error.message); await loadDecisions(); render(); }
}
function setDecision(n, d){ const cur=decisionOf(S.week,n); saveDecisions(S.week,[{player:n, decision: cur?.d===d ? null : d}]); }
function setNote(n, note){ const cur=decisionOf(S.week,n); if ((cur?.note||"")===note) return; saveDecisions(S.week,[{player:n, note}]); }
// data : colonnes de player_status à modifier (les autres restent telles quelles)
async function savePlayers(names, data){
  for (const n of names) S.players.set(n, {...meta(n), ...data, exists:true, by:S.user.id, at:new Date().toISOString()});
  render();
  const {error}=await sb.from("player_status").upsert(names.map(n=>({name:n, ...data})),{onConflict:"name"});
  if (error){ toast("Fiche non enregistrée : "+error.message); await loadPlayers(); render(); return false; }
  return true;
}
async function addEvent(name, type, date, note=""){
  const {error}=await sb.from("member_events").insert({name, type, date, note});
  if (error){ toast("Journal non mis à jour : "+error.message); return false; }
  await loadEvents(); return true;
}
// Les postes sont les armes du jeu : plus rien à ajouter au catalogue
async function learnSpecs(){}
// Suggestions de saisie partagées : postes précis et joueurs (pour « recruté par »)
function renderDatalists(){
  let el=document.getElementById("lists");
  if (!el){ el=document.createElement("div"); el.id="lists"; el.hidden=true; document.body.appendChild(el); }
  const names=[...new Set([...roster().names, ...[...S.profiles.values()].map(p=>p.pseudo).filter(Boolean)])].sort((a,b)=>a.localeCompare(b));
  el.innerHTML=`<datalist id="dl-specs">${S.catalog.map(n=>`<option value="${esc(n)}">`).join("")}</datalist>
    <datalist id="dl-weapons">${(S.postes||[]).map(p=>`<option value="${esc(p.name)}" label="${esc(p.en||"")}">`).join("")}</datalist>
    <datalist id="dl-names">${names.map(n=>`<option value="${esc(n)}">`).join("")}</datalist>`;
}
