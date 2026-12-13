// ANY FIGHT — Perfs et avertissements depuis la fiche
// Scripts classiques chargés dans l'ordre par index.html : ils partagent la même portée globale.

/* ============ perfs (chiffres de chaque combat, killboard officiel) ============ */
// Rôle du joueur sur le combat (déduit de son arme)
const PERF_ROLES = { tank:{label:"Tank",cat:"tank"}, healer:{label:"Heal",cat:"heal"}, support:{label:"Support",cat:"support"}, melee:{label:"DPS mêlée",cat:"dps"}, range:{label:"DPS distance",cat:"dps"} };
const PERF_ROLE_ORDER = ["tank","healer","support","melee","range"];
// IP de base d'un objet : T4.0 = 700, +100 par tier ou par niveau d'enchantement (T8.1 = T4.4 + 100 = 1200)
const ipBase = eq => 300 + 100*eq;
const fmtNum = v => v==null || isNaN(v) ? "–" : v>=10000 ? Math.round(v/1000).toLocaleString("fr-FR")+" k" : Math.round(v).toLocaleString("fr-FR");
const median = a => { if (!a.length) return null; const s=[...a].sort((x,y)=>x-y), m=s.length>>1; return s.length%2 ? s[m] : (s[m-1]+s[m])/2; };

// Lignes joueur × rôle sur les `weeks` dernières semaines (seules les semaines qui ont les chiffres des combats comptent)
function perfData(weeks){
  const ids=weekIds().slice(-weeks), acc=new Map(); let withStats=0;
  for (const id of ids){
    const w=S.weeks.get(id); let has=false;
    for (const [n,pl] of Object.entries(w.players)){
      if (!pl.s) continue; has=true;
      for (const [weapon,s] of Object.entries(pl.s)){
        const role=PERF_ROLES[s.ro] ? s.ro : null; if (!role) continue;
        const k=n+"|"+role, e=acc.get(k) || {n, role, nb:0, dm:0, hl:0, kf:0, k:0, d:0, ip:0, ipn:0, eq:0, eqn:0, weapons:new Map()};
        e.nb+=s.n; e.dm+=s.dm; e.hl+=s.hl; e.kf+=s.kf||0; e.k+=s.k; e.d+=s.d; e.ip+=s.ip; e.ipn+=s.ipn; e.eq+=s.eq; e.eqn+=s.eqn;
        e.weapons.set(weapon,(e.weapons.get(weapon)||0)+s.n); acc.set(k,e);
      }
    }
    if (has) withStats++;
  }
  const rows=[...acc.values()].map(e=>{
    const ip=e.ipn ? e.ip/e.ipn : null, eq=e.eqn ? e.eq/e.eqn : null;
    return {...e, ipAvg:ip, eqAvg:eq, bonus: ip!=null && eq!=null ? ip-ipBase(eq) : null, dmPer:e.dm/e.nb, hlPer:e.hl/e.nb, kfPer:e.kf/e.nb, kPer:e.k/e.nb, dPer:e.d/e.nb,
      main:[...e.weapons.entries()].sort((a,b)=>b[1]-a[1])[0]?.[0]||""};
  });
  return {rows, weeks:ids.length, withStats};
}
// Médianes par rôle (sur les joueurs assez présents) et signaux de chaque ligne
function perfStats(rows, minN, override){
  const med={};
  for (const r of PERF_ROLE_ORDER){
    // vue joueur : médianes calculées par la base sur toute la guilde (le joueur ne voit que ses chiffres)
    if (override){ const o=override[r]||{}; med[r]={bonus:o.bonus??null, kf:o.kf??null, hl:o.hl??null, d:o.d??null, n:o.n||0}; continue; }
    const g=rows.filter(x=>x.role===r && x.nb>=minN);
    med[r]={ bonus:median(g.filter(x=>x.bonus!=null && x.ipn>=2).map(x=>x.bonus)), kf:median(g.map(x=>x.kfPer)), hl:median(g.map(x=>x.hlPer)), d:median(g.map(x=>x.dPer)), n:g.length };
  }
  for (const x of rows){
    const m=med[x.role], f=[];
    if (x.nb>=Math.max(minN,5) && m.n>=3){   // pas de signal sur moins de 5 combats
      if (x.bonus!=null && x.ipn>=2 && m.bonus!=null && x.bonus < m.bonus-80) f.push({k:"ip", t:"IP basse", h:`${Math.round(m.bonus-x.bonus)} d'IP sous la médiane des ${PERF_ROLES[x.role].label.toLowerCase()} à équipement égal : peu spé (destinée) ou stuff plus bas que l'arme`});
      if ((x.role==="melee" || x.role==="range") && m.kf>0 && x.kfPer < m.kf*0.3) f.push({k:"kf", t:"Peu présent sur les kills", h:`${fmtNum(x.kfPer)} de fame de kill par combat contre ${fmtNum(m.kf)} pour la médiane des ${PERF_ROLES[x.role].label} : tape peu, ou pas au bon moment`});
      if (x.role==="healer" && m.hl>0 && x.hlPer < m.hl*0.3) f.push({k:"hl", t:"Peu de soins", h:`${fmtNum(x.hlPer)} par combat contre ${fmtNum(m.hl)} pour la médiane des heals`});
      if (x.dPer>=0.3 && m.d!=null && x.dPer > Math.max(m.d*2, 0.3)) f.push({k:"d", t:"Meurt souvent", h:`${x.d} morts en ${x.nb} combats (médiane du rôle : ${m.d.toFixed(2).replace(".",",")} par combat)`});
    }
    x.flags=f;
  }
  return med;
}
// Signaux d'un joueur sur les 4 dernières semaines (pour la file des reviews et la fiche)
let PERF_CACHE=null;
function perfFlagsOf(n){
  const key=weekIds().slice(-PLAY_WEEKS).join(",")+"|"+S.weeks.size;
  if (!PERF_CACHE || PERF_CACHE.key!==key){ const d=perfData(PLAY_WEEKS); perfStats(d.rows, 3, isSelfView(n)?S.medians:null); PERF_CACHE={key, d}; }
  return PERF_CACHE.d.rows.filter(r=>r.n===n);
}
const flagTag = f => `<span class="tag warn" title="${esc(f.h)}">${esc(f.t)}</span>`;
const perfCell = (v, med, hiGood=true) => {
  if (v==null || isNaN(v)) return '<span class="hint">–</span>';
  const cls = med>0 ? (v<med*0.3 ? "warn-t" : v>=med*1.5 ? (hiGood?"ok-t":"") : "") : "";
  return `<span class="${cls}">${fmtNum(v)}</span>`;
};

function renderPerfs(){
  const P=S.perf ||= {weeks:4, minN:3, role:"", only:false, sort:"flags", dir:1, members:true};
  const d=perfData(P.weeks), med=perfStats(d.rows, P.minN), q=(S.perfq||"").trim().toLowerCase();
  let rows=d.rows.filter(x=>x.nb>=P.minN && (!P.role || x.role===P.role) && (!q || x.n.toLowerCase().includes(q)) && (!P.only || x.flags.length));
  if (P.members) rows=rows.filter(x=>GUILD_STATES.includes(memberState(x.n)));
  const SORT={
    flags:(a,b)=>b.flags.length-a.flags.length || (a.bonus??1e9)-(b.bonus??1e9),
    nom:(a,b)=>a.n.localeCompare(b.n), nb:(a,b)=>b.nb-a.nb, ip:(a,b)=>(a.ipAvg??1e9)-(b.ipAvg??1e9),
    bonus:(a,b)=>(a.bonus??1e9)-(b.bonus??1e9), kf:(a,b)=>a.kfPer-b.kfPer, hl:(a,b)=>a.hlPer-b.hlPer, d:(a,b)=>b.dPer-a.dPer,
  };
  rows.sort((a,b)=>P.dir*(SORT[P.sort]||SORT.flags)(a,b) || PERF_ROLE_ORDER.indexOf(a.role)-PERF_ROLE_ORDER.indexOf(b.role) || a.n.localeCompare(b.n));
  const th=(k,l,cls="")=>`<th class="${cls}"><button type="button" class="thsort${P.sort===k?" on":""}" data-perfsort="${k}">${l}${P.sort===k?(P.dir===1?" ▲":" ▼"):""}</button></th>`;
  let h=`<div class="toolbar">
      <input class="search" id="perfq" type="search" placeholder="Chercher un joueur…" value="${esc(S.perfq||"")}" aria-label="Chercher un joueur">
      <label class="sortsel" style="margin-left:0">Période <select id="perfWeeks">${[1,2,4,8].map(n=>`<option value="${n}"${P.weeks===n?" selected":""}>${n} semaine${n>1?"s":""}</option>`).join("")}</select></label>
      <label class="sortsel" style="margin-left:0">Au moins <select id="perfMin">${[1,3,5,10].map(n=>`<option value="${n}"${P.minN===n?" selected":""}>${n} combat${n>1?"s":""}</option>`).join("")}</select></label>
      <label class="check"><input type="checkbox" id="perfOnly"${P.only?" checked":""}> À surveiller seulement</label>
      <label class="check"><input type="checkbox" id="perfMembers"${P.members?" checked":""}> Membres de la guilde</label>
    </div>
    <div class="toolbar"><div class="chipset" role="group" aria-label="Rôle">${[["","Tous les rôles"],...PERF_ROLE_ORDER.map(r=>[r,PERF_ROLES[r].label])].map(([k,l])=>`<button type="button" data-perfrole="${k}" aria-pressed="${P.role===k}">${l}${k?`<span class="n">${d.rows.filter(x=>x.role===k && x.nb>=P.minN).length}</span>`:""}</button>`).join("")}</div></div>`;
  if (!d.withStats){
    return h+`<div class="card"><p>Aucune semaine avec les chiffres des combats pour l'instant.</p><p class="hint">Les chiffres (IP, soins, kills, morts) arrivent avec les batailles relevées sur l'API Albion.</p></div>`;
  }
  if (d.withStats<d.weeks) h+=`<p class="msg">${d.weeks-d.withStats} semaine${d.weeks-d.withStats>1?"s":""} de la période n'${d.weeks-d.withStats>1?"ont":"a"} pas les chiffres des combats : elle${d.weeks-d.withStats>1?"s ne sont":" n'est"} pas comptée${d.weeks-d.withStats>1?"s":""}.</p>`;
  // médianes du rôle affiché
  if (P.role){ const m=med[P.role]; h+=`<p class="hint">Médiane des ${esc(PERF_ROLES[P.role].label)} (${m.n} joueurs) : bonus d'IP ${m.bonus!=null?"+"+Math.round(m.bonus):"–"} · fame de kill ${fmtNum(m.kf)} · soins ${fmtNum(m.hl)} par combat.</p>`; }
  h+=`<div class="list scroll"><table class="ptable perft"><thead><tr>${th("nom","Joueur")}<th>Rôle · arme</th>${th("nb","Combats","r")}${th("ip","IP moy.","r")}${th("bonus","Bonus IP","r")}${th("kf","Fame kills / combat","r")}${th("hl","Soins / combat","r")}${th("flags","Signaux")}</tr></thead><tbody>`;
  if (!rows.length) h+=`<tr><td colspan="8" class="hint">Aucun joueur pour ces filtres.</td></tr>`;
  for (const x of rows){
    const m=med[x.role], last=lastReview(x.n);
    h+=`<tr>
      <td><button type="button" class="name" data-open="${esc(x.n)}">${esc(x.n)}</button></td>
      <td><span class="pchip" style="--c:${PCAT[PERF_ROLES[x.role].cat].color}">${esc(PERF_ROLES[x.role].label)}</span> <span class="hint" title="${esc([...x.weapons.entries()].map(([w,c])=>`${weaponName(w)} ×${c}`).join(", "))}">${esc(weaponName(x.main))}${x.weapons.size>1?` +${x.weapons.size-1}`:""}</span></td>
      <td class="r num">${x.nb}</td>
      <td class="r num">${x.ipAvg!=null?Math.round(x.ipAvg):'<span class="hint" title="IP inconnue : le joueur n\'apparaît sur aucun kill ni aucune mort">–</span>'}</td>
      <td class="r num">${x.bonus!=null?`<span class="${m.bonus!=null && x.ipn>=2 && x.bonus<m.bonus-80?"warn-t":""}">+${Math.round(x.bonus)}</span>`:'<span class="hint">–</span>'}</td>
      <td class="r num">${perfCell(x.kfPer, (x.role==="melee"||x.role==="range")?m.kf:0)}</td>
      <td class="r num">${x.role==="healer"?perfCell(x.hlPer, m.hl):(x.hlPer?'<span class="hint">'+fmtNum(x.hlPer)+'</span>':'<span class="hint">–</span>')}</td>
      <td>${x.flags.map(flagTag).join(" ")||'<span class="hint">–</span>'}</td>
      </tr>`;
  }
  h+=`</tbody></table></div>
    <details class="card hint perfhelp"><summary>Comment lire ces chiffres</summary>
      <p><b>D'où ils viennent.</b> Du killboard officiel d'Albion (batailles de l'onglet Combat) : un joueur n'y apparaît que lorsqu'il participe à un kill ou qu'il meurt. Ça suffit à comparer les joueurs entre eux sur plusieurs combats, pas à juger un combat isolé.</p>
      <p><b>Fame kills / combat.</b> Fame des kills auxquels le joueur a participé. Pour un DPS, c'est le meilleur indicateur disponible : il tape, et au moment où ça tue. Les dégâts bruts ne sont pas affichés : le killboard ne les donne presque jamais (souvent 0 même pour un joueur qui a tué).</p>
      <p><b>Soins / combat.</b> Soins comptés sur les kills et les morts du combat : fiables pour comparer les heals entre eux.</p>
      <p><b>Bonus IP.</b> IP moyenne du joueur moins l'IP de base de son arme (tier + enchantement). C'est ce que lui apportent sa spé (tableau de destinée), la qualité et le reste de son stuff : à arme égale, un bonus bas veut dire un joueur peu spé ou mal stuffé.</p>
      <p><b>Comparaison par rôle.</b> Chaque joueur est comparé à la médiane de son rôle (déduit de son arme) (un tank fait peu de dégâts, c'est normal). En orange : moins de 30 % de la médiane ; en vert : plus de 150 %. Aucun signal sous 5 combats : trop peu pour conclure. Les tanks et les supports ne sont jugés que sur l'IP et les morts. Les supports (purge, contrôle, buffs) ne laissent presque aucune trace : jugez-les en review.</p>
      <p><b>Ce que les chiffres ne disent pas.</b> Le placement, le timing des sorts et le respect du call ne se voient qu'en VOD : un signal ici sert à choisir qui reviewer en priorité, pas à noter le joueur.</p>
    </details>`;
  return h;
}

// File des reviews : joueurs avec un signal sur 4 semaines, pas reviewés depuis 14 jours
function perfReviewQueue(){
  const key=weekIds().slice(-PLAY_WEEKS).join(",")+"|"+S.weeks.size;
  if (!PERF_CACHE || PERF_CACHE.key!==key){ const d=perfData(PLAY_WEEKS); perfStats(d.rows, 3); PERF_CACHE={key, d}; }
  return PERF_CACHE.d.rows.filter(x=>x.flags.length && GUILD_STATES.includes(memberState(x.n)))
    .map(x=>({...x, last:lastReview(x.n)?.reviewed_at||null}))
    .filter(x=>!x.last || daysSince(x.last)>=14)
    .sort((a,b)=>b.flags.length-a.flags.length || (a.last?1:0)-(b.last?1:0) || a.n.localeCompare(b.n));
}
function renderPerfQueue(pred){
  const q=perfReviewQueue().filter(e=>!pred || pred(e.n)), rq=(S.revq||"").trim().toLowerCase(), ql=rq ? q.filter(e=>e.n.toLowerCase().includes(rq)) : q;
  if (!ql.length) return "";
  return `<details class="card fold"${keep("fold:signaux")}><summary><h3>Signaux dans les perfs <span class="n">${ql.length}</span></h3></summary>
    <div class="scroll"><table class="ptable revq"><thead><tr><th>Joueur</th><th>Rôle · arme</th><th>Signaux</th><th>Dernière review</th><th></th></tr></thead><tbody>${ql.slice(0,25).map(x=>`<tr>
      <td><button type="button" class="name" data-open="${esc(x.n)}">${esc(x.n)}</button></td>
      <td><span class="pchip" style="--c:${PCAT[PERF_ROLES[x.role].cat].color}">${esc(PERF_ROLES[x.role].label)}</span> <span class="hint">${esc(weaponName(x.main))} · ${x.nb} combats</span></td>
      <td>${x.flags.map(flagTag).join(" ")}</td>
      <td>${x.last?`${esc(fmtD(x.last))} <span class="hint">(${daysSince(x.last)} j)</span>`:'<span class="tag warn">jamais</span>'}</td>
      <td><button type="button" class="mini" data-revnew="${esc(x.n)}" data-revposte="${esc(S.wmap.get(x.main)||"")}">Reviewer</button></td></tr>`).join("")}</tbody></table></div></details>`;
}

// Fiche joueur : ses chiffres par rôle sur 4 semaines, avec la médiane du rôle
function drawerPerfs(n){
  const rows=perfFlagsOf(n);
  if (!rows.length) return `<p class="hint">Pas de chiffres de combat sur ${lastWeeksTxt()} (joueur absent du killboard).</p>`;
  return perfMiniTable(n, rows);
}
function perfMiniTable(n, rows){
  const med=perfStats(PERF_CACHE.d.rows, 3, isSelfView(n)?S.medians:null);
  return `<div class="scroll"><table class="ptable mini-t"><thead><tr><th>Rôle</th><th class="r">Combats</th><th class="r">IP</th><th class="r">Bonus IP</th><th class="r">Fame kills</th><th class="r">Soins</th><th class="r">K / M</th></tr></thead><tbody>${rows.sort((a,b)=>b.nb-a.nb).map(x=>{ const m=med[x.role]; return `<tr>
      <td><span class="pchip" style="--c:${PCAT[PERF_ROLES[x.role].cat].color}">${esc(PERF_ROLES[x.role].label)}</span> <span class="hint">${esc(weaponName(x.main))}</span></td>
      <td class="r num">${x.nb}</td><td class="r num">${x.ipAvg!=null?Math.round(x.ipAvg):"–"}</td>
      <td class="r num">${x.bonus!=null?"+"+Math.round(x.bonus):"–"} <span class="hint">/ ${m.bonus!=null?"+"+Math.round(m.bonus):"–"}</span></td>
      <td class="r num">${fmtNum(x.kfPer)} <span class="hint">/ ${fmtNum(m.kf)}</span></td>
      <td class="r num">${fmtNum(x.hlPer)} <span class="hint">/ ${fmtNum(m.hl)}</span></td>
      <td class="r num">${x.k} / ${x.d}</td></tr>`; }).join("")}</tbody></table></div>
    <p class="hint">Par combat, sur ${lastWeeksTxt()} ; après le « / » : médiane du rôle.</p>
    ${rows.flatMap(x=>x.flags).length?`<p>${rows.flatMap(x=>x.flags).map(flagTag).join(" ")}</p>`:""}`;
}

/* ---------- avertissements et amendes de la fiche joueur ---------- */
function drawerSanctions(n){
  const all=warningsOf(n).slice().sort((x,y)=>y.happened_on.localeCompare(x.happened_on)||y.id-x.id), active=strikes(n), fines=finesOf(n), unpaid=fines.filter(f=>!f.paid);
  const edit=can("decisions_write");
  let h=`<div class="sanc-sum">
      <div class="sanc-k"><span class="sanc-v num">${active.length}<small>/3</small></span><span class="hint">avertissement${active.length>1?"s":""} en cours</span><span class="sanc-dots">${[0,1,2].map(i=>`<i class="${i<active.length?"on":""}"></i>`).join("")}</span></div>
      <div class="sanc-k"><span class="sanc-v num">${fines.length}</span><span class="hint">amende${fines.length>1?"s":""}${unpaid.length?` · <b class="warn-t">${unpaid.length} à payer</b>`:""}</span></div>
      <div class="sanc-k"><span class="sanc-v num">${all.length}</span><span class="hint">avertissement${all.length>1?"s":""} au total</span></div>
    </div>`;
  // en vue : avertissements en cours, amendes à payer ; le reste dans « Historique »
  const fineList = l => l.length ? `<ul class="fines">${l.map(f=>`<li class="${f.paid?"paid":""}"><b>Amende ${(f.amount/1e6).toLocaleString("fr-FR")} M</b> <span class="hint">le ${esc(fmtD(f.created_at.slice(0,10)))} (3 avertissements)</span>
      ${f.paid?`<span class="tag ok">payée${f.paid_at?` le ${esc(fmtD(f.paid_at.slice(0,10)))}`:""}</span>`:`<span class="tag warn">à payer</span>`}
      ${edit?`<button type="button" class="mini" data-finepaid="${f.id}" data-v="${f.paid?0:1}">${f.paid?"Annuler le paiement":"Marquer payée"}</button>`:""}</li>`).join("")}</ul>` : "";
  const warnList = l => l.length ? `<ul class="timeline warns">${l.map(x=>`<li class="${x.fine_id?"fined":""}"><span class="tag ${x.kind==="absence"?"warn":x.kind==="stuff"?"new":"danger"}">${esc(WKIND[x.kind]||x.kind)}</span>
        <span class="num">${esc(fmtD(x.happened_on))}</span>${x.call_name?` · <b>${esc(x.call_name)}</b>`:""}${x.reason?` · ${esc(x.reason)}`:""}
        ${x.proof_path?`<button type="button" class="linkbtn" data-proof="${esc(x.proof_path)}">voir la preuve</button>`:""}
        ${x.fine_id?'<span class="hint">· compté dans une amende</span>':""}
        <div class="byline">${x.source==="bilan"?"bilan de la semaine":"ajouté"}${x.created_by?` par ${esc(shortBy(x.created_by))}`:""}${edit&&!x.fine_id?` · <button type="button" class="linkbtn danger-link" data-warndel="${x.id}">supprimer</button>`:""}</div></li>`).join("")}</ul>` : "";
  const now = all.filter(x=>!x.fine_id), oldW = all.filter(x=>x.fine_id), paid = fines.filter(f=>f.paid);
  h+=fineList(unpaid) + (now.length ? warnList(now) : `<p class="hint">Aucun avertissement en cours.</p>`);
  if (oldW.length || paid.length)
    h+=`<details class="fold sanc-old"><summary><span>Historique</span><span class="hint">${[oldW.length?`${oldW.length} avertissement${oldW.length>1?"s":""}`:"", paid.length?`${paid.length} amende${paid.length>1?"s":""} payée${paid.length>1?"s":""}`:""].filter(Boolean).join(" · ")}</span></summary>
      ${fineList(paid)}${warnList(oldW)}</details>`;
  if (!edit) return h;
  return h+`<div class="inline warnadd"><button type="button" class="btn" data-warnnew="${esc(n)}">Ajouter un avertissement</button></div>`;
}
// Preuve choisie ou collée (Ctrl+V) pour le nouvel avertissement
let WARN_PROOF=null;
function warnSetProof(f){
  if (!f) return; WARN_PROOF=f;
  const z=document.getElementById("wProofZone"); if (z){ z.classList.add("has"); z.innerHTML=`<img src="${URL.createObjectURL(f)}" alt="">✓ Preuve`; }
}
document.addEventListener("paste", e=>{
  if (!document.getElementById("warnForm")) return;
  const img=[...(e.clipboardData?.items||[])].find(i=>i.kind==="file" && i.type.startsWith("image/")); if (!img) return;
  if (document.getElementById("profForm") && !document.activeElement?.closest?.("#warnForm")) return;
  e.preventDefault(); const f=img.getAsFile(); warnSetProof(new File([f], `preuve-${Date.now()}.png`, {type:f.type||"image/png"}));
});
async function sanctionClick(t, ds){
  if (ds.finepaid){ const on=ds.v==="1"; const {error}=await sb.from("fines").update({paid:on, paid_at:on?new Date().toISOString():null, paid_by:on?S.user.id:null}).eq("id",+ds.finepaid); if (error){ toast(error.message); return true; } await loadFines(); render(); toast(on?"Amende marquée payée.":"Paiement annulé.","ok"); return true; }
  if (ds.warndel){ if (t.dataset.confirm!=="1"){ t.dataset.confirm="1"; t.textContent="confirmer la suppression"; return true; } const {error}=await sb.from("warnings").delete().eq("id",+ds.warndel); if (error){ toast(error.message); return true; } await loadWarnings(); render(); toast("Avertissement supprimé.","ok"); return true; }
  if (ds.proof){ const {data,error}=await sb.storage.from("proofs").createSignedUrl(ds.proof, 3600); if (error){ toast(error.message); return true; } window.open(data.signedUrl, "_blank", "noopener"); return true; }
  return false;
}
