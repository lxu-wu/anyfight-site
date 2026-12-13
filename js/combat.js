// ANY FIGHT — Onglet Combat › Batailles : toutes les batailles d'ANY FIGHT relevées sur l'API Albion
// Scripts classiques chargés dans l'ordre par index.html : ils partagent la même portée globale (voir report.js).

/* ================= Batailles ================= */
// Toutes les batailles avec au moins un joueur d'ANY FIGHT. La liste se charge sans le détail des
// joueurs (léger) ; le détail d'une bataille se charge quand on l'ouvre.
let BATT=null;   // {loading, days} | {err} | {rows, days}
const BATT_COLS="id,start_time,end_time,cluster,total_kills,total_fame,our_count,total_count,guilds";
async function loadBattles(days){
  days=Math.max(days||0, 30); BATT={loading:true, days};
  try {
    const since=new Date(Date.now()-days*864e5).toISOString(), rows=[];
    for (let from=0;; from+=1000){
      const {data,error}=await sb.from("battles").select(BATT_COLS).gte("start_time", since).order("start_time", {ascending:false}).order("id").range(from, from+999);
      if (error) throw error; rows.push(...(data||[])); if ((data||[]).length<1000) break;
    }
    BATT={rows, days};
  } catch(e){ BATT={err:e.message||String(e)}; }
  liveRender();
}
const bUs = b => (b.guilds||[]).find(g=>g.name===AF_GUILD) || {};
const bFoes = b => (b.guilds||[]).filter(g=>g.name!==AF_GUILD && g.count>0).sort((x,y)=>y.count-x.count);
const bDate = iso => new Date(iso).toLocaleDateString("fr-FR", {weekday:"short", day:"2-digit", month:"2-digit", timeZone:"UTC"});
const bTotal = b => b.total_count ?? b.our_count;
// règle des présences (app_config) : 5 joueurs d'ANY FIGHT et 15 joueurs en tout
function attRule(){
  const n=(k,d)=>{ const v=parseInt(S.config?.[k],10); return v>0 ? v : d; };
  return {ours:n("att_min_ours",5), total:n("att_min_total",15)};
}
const bCounts = (b, R=attRule()) => b.our_count>=R.ours && bTotal(b)>=R.total;
// filtres de la liste ; deux vues toutes faites : les main timers (comme avant) et tous les fights
const BF_VIEWS={main:{ours:15, total:0, timer:"main", att:""}, all:{ours:1, total:0, timer:"", att:""}};
function bFilter(){ return S.bf || (S.bf={...BF_VIEWS.main}); }

function renderBattles(){
  if (S.battleId) return renderBattle(S.battleId);
  const days=+S.bdays||30;
  if (!BATT || (!BATT.loading && !BATT.err && BATT.days<days)){ loadBattles(days); return `<p class="hint">Chargement…</p>`; }
  if (BATT.loading) return `<p class="hint">Chargement…</p>`;
  if (BATT.err) return `<p class="msg err">Batailles indisponibles : ${esc(BATT.err)}</p>`;
  const F=bFilter(), R=attRule(), T=attTimers(), q=(S.bq||"").trim().toLowerCase(), from=Date.now()-days*864e5;
  const view=Object.entries(BF_VIEWS).find(([,v])=>Object.keys(v).every(k=>v[k]===F[k]))?.[0]||"";
  const rows=BATT.rows.filter(b=>Date.parse(b.start_time)>=from && b.our_count>=F.ours && bTotal(b)>=F.total
    && (!F.timer || timerSlot(Date.parse(b.start_time), F.timer==="main"?T.main:T.all))
    && (!F.att || (F.att==="yes") === bCounts(b,R))
    && (!q || (b.guilds||[]).some(g=>String(g.name).toLowerCase().includes(q) || String(g.alliance||"").toLowerCase().includes(q))));
  const opt=(list, cur)=>list.map(([v,l])=>`<option value="${v}"${String(v)===String(cur)?" selected":""}>${l}</option>`).join("");
  let h=`<div class="bfbar"><div class="bfrow"><span class="seg bfseg" role="group" aria-label="Vue">
      <button type="button" aria-pressed="${view==="main"}" data-bfview="main" title="Batailles d'au moins 15 joueurs ANY FIGHT sur le main timer">Main timers</button>
      <button type="button" aria-pressed="${view==="all"}" data-bfview="all" title="Toutes les batailles avec au moins un joueur d'ANY FIGHT">Tous les fights</button></span>
      <i class="bfsep" aria-hidden="true"></i>
      <select id="bdays" class="sel" aria-label="Période">${opt([[7,"7 jours"],[30,"30 jours"],[90,"90 jours"]], days)}</select>
      <select class="sel" data-bf="ours" aria-label="Joueurs ANY FIGHT">${opt([[1,"ANY FIGHT 1+"],[5,"ANY FIGHT 5+"],[10,"ANY FIGHT 10+"],[15,"ANY FIGHT 15+"],[20,"ANY FIGHT 20+"],[30,"ANY FIGHT 30+"]], F.ours)}</select>
      <select class="sel" data-bf="total" aria-label="Joueurs en tout">${opt([[0,"Total : tous"],[15,"Total : 15+"],[30,"Total : 30+"],[50,"Total : 50+"],[100,"Total : 100+"]], F.total)}</select>
      <select class="sel" data-bf="timer" aria-label="Timer">${opt([["","Toutes les heures"],["main","Main timer"],["all","Tous les timers"]], F.timer)}</select>
      <select class="sel" data-bf="att" aria-label="Présences">${opt([["","Présences : toutes"],["yes","Comptent pour les présences"],["no","Ne comptent pas"]], F.att)}</select></div>
    <input class="search bfq" id="bq" type="search" placeholder="Guilde ou alliance adverse…" value="${esc(S.bq||"")}" aria-label="Chercher un adversaire"></div>
    <p class="hint bfhint">${rows.length} bataille${rows.length>1?"s":""} · ${rows.filter(b=>bCounts(b,R)).length} comptent pour les présences (${R.ours}+ joueurs ANY FIGHT et ${R.total}+ joueurs en tout) ; les autres sont en grisé. Relevées automatiquement sur l'API Albion 10 à 15 min après leur fin.</p>`;
  if (!rows.length) return h+`<div class="statusline"><p>Aucune bataille avec ces filtres.</p></div>`;
  const byDay=new Map(); for (const b of rows){ const k=b.start_time.slice(0,10); (byDay.get(k)||byDay.set(k,[]).get(k)).push(b); }
  for (const [day, list] of byDay){
    h+=`<h4 class="sph">${esc(bDate(day+"T12:00:00Z"))}</h4><div class="scroll"><table class="ptable battles"><colgroup><col class="c-t"><col class="c-af"><col class="c-n"><col class="c-n"><col></colgroup><thead><tr><th>Heure (UTC)</th><th class="r" title="Joueurs d'ANY FIGHT / joueurs en tout"><span class="b-full">ANY FIGHT / total</span><span class="b-short">AF / tot.</span></th><th class="r">Kills</th><th class="r">Morts</th><th>Adversaires</th></tr></thead><tbody>
      ${list.map(b=>{ const u=bUs(b), foes=bFoes(b).slice(0,3), ok=bCounts(b,R);
        return `<tr class="brow${ok?"":" nc"}" data-battle="${b.id}" tabindex="0" role="button" title="${ok?"Compte pour les présences":"Ne compte pas pour les présences"} · voir la bataille"><td class="bt"><b>${repTime(b.start_time)}</b>${b.cluster?`<span class="hint bcl">${esc(b.cluster)}</span>`:""}</td><td class="r"><b>${b.our_count}</b><span class="hint">/${bTotal(b)}</span></td>
          <td class="r ok-t">${u.kills||0}</td><td class="r warn-t">${u.deaths||0}</td><td class="bfoes">${foes.map(g=>`${esc(g.name)}&nbsp;<span class="hint">(${g.count})</span>`).join(" · ")||'<span class="hint">–</span>'}</td></tr>`; }).join("")}</tbody></table></div>`;
  }
  return h;
}
document.addEventListener("click", e=>{ const v=e.target.closest?.("[data-bfview]"); if (v){ S.bf={...BF_VIEWS[v.dataset.bfview]}; render(); } });
document.addEventListener("change", e=>{ const k=e.target.dataset?.bf; if (k){ const F=bFilter(); F[k]=(k==="ours"||k==="total")?+e.target.value:e.target.value; render(); } });

// Détail d'une bataille (joueurs, tenues), chargé à l'ouverture
const BFULL=new Map();   // id -> {loading} | {err} | {b}
async function loadBattleFull(id){
  BFULL.set(id, {loading:true});
  const {data,error}=await sb.from("battles").select("*").eq("id", id).maybeSingle();
  BFULL.set(id, error ? {err:error.message} : {b:data}); liveRender();
}
const BDET=new Map();   // id -> {loading} | {err} | {deaths}
async function loadBattleDeaths(id){
  BDET.set(id, {loading:true});
  const {data,error}=await sb.from("battle_deaths").select("*").eq("battle_id", id).order("ts");
  BDET.set(id, error ? {err:error.message} : {deaths:data||[]}); liveRender();
}
function renderBattle(id){
  id=Number(id);
  const back=`<div class="toolbar"><button type="button" class="btn" data-battleback="1">← Toutes les batailles</button></div>`;
  if (!BFULL.has(id)) loadBattleFull(id);
  const F=BFULL.get(id)||{loading:true};
  if (F.loading) return back+`<p class="hint">Chargement…</p>`;
  if (F.err) return back+`<p class="msg err">${esc(F.err)}</p>`;
  const b=F.b;
  if (!b) return back+`<p class="msg">Bataille introuvable (pas encore relevée).</p>`;
  if (!BDET.has(b.id)) loadBattleDeaths(b.id);
  const D=BDET.get(b.id)||{loading:true}, P=repPlayers([b]), R=attRule();
  const dur=b.end_time ? Math.max(1, Math.round((Date.parse(b.end_time)-Date.parse(b.start_time))/60e3)) : null;
  let h=back+`<div class="card rep"><div class="bhead"><div><h2 style="margin:0">Bataille du ${esc(bDate(b.start_time))} · ${repTime(b.start_time)} UTC</h2>
      <span class="hint">${b.cluster?esc(b.cluster)+" · ":""}${dur?`${dur} min · `:""}${b.our_count} joueurs ANY FIGHT sur ${bTotal(b)} · ${b.total_kills} kills au total · ${repFame(b.total_fame)} de fame · ${bCounts(b,R)?"compte pour les présences":"ne compte pas pour les présences"}</span></div>
      <span class="inline"><a class="btn" href="https://europe.albionbb.com/battles/${b.id}" target="_blank" rel="noopener">albionbb ↗</a></span></div>`;
  h+=repSummary({battles:[b]}, P);
  h+=`<h4 class="sph">Guildes</h4><div class="scroll"><table class="ptable"><thead><tr><th>Guilde</th><th>Alliance</th><th class="r">Joueurs</th><th class="r">Kills</th><th class="r">Morts</th><th class="r">Fame</th></tr></thead><tbody>
    ${(b.guilds||[]).filter(g=>g.count>0).map(g=>`<tr${g.name===AF_GUILD?' class="us"':""}><td>${esc(g.name)}</td><td class="hint">${esc(g.alliance||"")}</td><td class="r">${g.count}</td><td class="r">${g.kills}</td><td class="r">${g.deaths}</td><td class="r">${repFame(g.fame)}</td></tr>`).join("")}</tbody></table></div>`;
  h+=repLeaders(P);
  h+=D.loading ? `<p class="hint">Chargement des morts…</p>` : D.err ? `<p class="msg err">${esc(D.err)}</p>` : repDeaths({id:`b${b.id}`}, {deaths:D.deaths});
  h+=repAll(P).replace('<details class="repall">','<details class="repall" open>');
  return h+`</div>`;
}
document.addEventListener("click", e=>{
  const r=e.target.closest?.("tr[data-battle]"); if (!r || e.target.closest("button,a")) return;
  S.battleId=+r.dataset.battle; render(); window.scrollTo(0,0);
});
document.addEventListener("keydown", e=>{ if (e.key==="Enter" && e.target.matches?.("tr[data-battle]")) e.target.click(); });
document.addEventListener("click", e=>{ if (e.target.closest?.("[data-battleback]")){ S.battleId=null; render(); } });
document.addEventListener("change", e=>{ if (e.target.id==="bdays"){ S.bdays=+e.target.value; render(); } });
document.addEventListener("input", e=>{ if (e.target.id==="bq"){ S.bq=e.target.value; render(); } });
