// ANY FIGHT — Rôles de guilde (attribués sur la fiche joueur), suivi renforcé, lecture de captures
// Scripts classiques chargés dans l'ordre par index.html : ils partagent la même portée globale.

/* ============ lecture de captures (OCR dans le navigateur) ============ */
const TESS_URL="https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js";
let tessWorker=null;
async function ocrWorker(){
  if (!window.Tesseract) await new Promise((ok,ko)=>{ const s=document.createElement("script"); s.src=TESS_URL; s.onload=ok; s.onerror=()=>ko(new Error("Outil de lecture des captures indisponible (réseau ?).")); document.head.appendChild(s); });
  if (!tessWorker) tessWorker=await Tesseract.createWorker("eng");
  return tessWorker;
}
// Distance d'édition entre deux noms (fautes de frappe, lecture approximative)
function lev(a,b){
  const m=a.length, n=b.length; if (!m) return n; if (!n) return m;
  let prev=Array.from({length:n+1},(_,j)=>j);
  for (let i=1;i<=m;i++){ const cur=[i]; for (let j=1;j<=n;j++) cur[j]=Math.min(prev[j]+1, cur[j-1]+1, prev[j-1]+(a[i-1]===b[j-1]?0:1)); prev=cur; }
  return prev[n];
}

/* ---------- rôles de guilde ---------- */
const groles = () => S.groles;                                   // triés par position (hiérarchie de la guilde)
const groleOf = name => S.groles.find(r=>r.name===name);
// États où le joueur fait partie de la guilde : rôle automatique « Membres »
const GUILD_STATES = ["membre","kick_a_faire","retour","attente"];
const storedRoles = n => (Array.isArray(meta(n).roles) ? meta(n).roles : []).filter(r=>!groleOf(r)?.is_auto);
// « Membres » automatique : dans la guilde ET pas à l'essai (Membres Trials est une catégorie à part)
const isTrialRole = n => storedRoles(n).some(r=>groleOf(r)?.is_trial);
const isAutoMember = n => GUILD_STATES.includes(memberState(n)) && !isTrialRole(n);
const autoRoles = n => { const auto=S.groles.filter(r=>r.is_auto); return auto.length && isAutoMember(n) ? auto.map(r=>r.name) : []; };
const rolesOf = n => [...storedRoles(n), ...autoRoles(n)];
const hasRole = (n, r) => rolesOf(n).includes(r);
/* ---------- suivi renforcé : à surveiller (staff), débutant (rôle « Débutant ») ---------- */
const BEGINNER_ROLE = "Débutant";
const isBeginner = n => storedRoles(n).includes(BEGINNER_ROLE);
const isWatched = n => !!meta(n).watch;
const followMarks = n => (isStaff() && isWatched(n) ? `<span class="fmark" title="À surveiller${meta(n).watch_reason?" : "+esc(meta(n).watch_reason):""}">👁</span>` : "")
  + (isBeginner(n) ? '<span class="fmark" title="Débutant">🌱</span>' : "");
const followText = n => (isStaff() && isWatched(n) ? "👁 " : "") + (isBeginner(n) ? "🌱 " : "");
// Objectifs de sortie du statut débutant : spé au minimum sur un de ses postes, au moins une review
function beginnerGoals(n){
  const m=meta(n), postes=[...new Set([...Object.values(m.compo_postes||{}).flat(), ...(m.positions||[]).map(p=>p.spec)].filter(Boolean))];
  let best=null;
  for (const p of postes) for (const b of posteSpecNeeds(p).weapon){ const sp=specOf(n,b); if (sp && (!best || sp.value>best.value)) best={poste:p, branch:b, value:sp.value}; }
  const revs=(S.reviews||[]).filter(r=>r.player===n).length;
  const goals=[
    {label:`Spé d'arme au minimum (${SPEC_MIN}) sur un de ses postes`, ok: !!best && best.value>=SPEC_MIN, detail: best ? `meilleure : ${best.poste} ${best.value}` : "aucune spé déclarée"},
    {label:"Au moins une review de VOD", ok: revs>0, detail: `${revs} review${revs>1?"s":""}`},
  ];
  return {goals, ready: goals.every(g=>g.ok)};
}
async function followClick(ds){
  if (ds.watchon){
    const n=ds.watchon, ok=await savePlayers([n], {watch:true, watch_reason:ds.why||null, watch_since:today(), follow_next:addDays(today(), 7)});
    if (ok){ await sb.from("player_notes").insert({player:n, body:`👁 Mis sous surveillance : ${ds.why||"suggestion du site"}.`}); await loadPlayerNotes(); render(); toast(`${n} est sous surveillance (point dans 7 jours).`,"ok"); }
  } else if (ds.watchignore){
    if (await savePlayers([ds.watchignore], {watch_ignored_until:addDays(today(), 14)})) toast("Suggestion masquée 14 jours.","ok");
  } else if (ds.begdone){
    const n=ds.begdone, roles=storedRoles(n).filter(r=>r!==BEGINNER_ROLE);
    const ok=await savePlayers([n], {roles:roles, small_access:"full", follow_next:null});
    if (ok){ await sb.from("player_notes").insert({player:n, body:"🌱 Fin du statut débutant : objectifs atteints, smalls ouverts."}); await loadPlayerNotes(); render();
      toast(`${n} n'est plus débutant.`,"ok"); }
  }
}
// Suggestions de surveillance (le staff valide ou ignore) : avertissements, présences basses deux semaines de suite
function watchSuggestion(n){
  const m=meta(n); if (m.watch || (m.watch_ignored_until && m.watch_ignored_until>=today())) return null;
  const why=[];
  if (strikes(n).length>=2) why.push(`${strikes(n).length} avertissements en cours`);
  const ids=doneWeekIds().slice(-2);
  // sous le seuil deux semaines de suite, sans absence justifiée ni excusée (non traité, ou averti)
  const low=id=>{ const w=S.weeks.get(id), c=inWeek(n, w) ? catOf(n, w, id) : null; return ["todo","contact","contacte"].includes(c) || (c==="traite" && decisionOf(id,n)?.d==="warn"); };
  if (ids.length===2 && ids.every(low)) why.push("présences sous le seuil 2 semaines de suite");
  return why.length ? why.join(" · ") : null;
}
// Rôles d'un joueur en pastilles discrètes (le nom au survol), sans « Membres » (tout le monde l'a)
function roleDots(n, max=6){
  const rs=S.groles.filter(r=>!r.is_auto && !/^membres$/i.test(r.name) && hasRole(n, r.name));
  if (!rs.length) return "";
  return ` <span class="rdots">${rs.slice(0,max).map(r=>`<span class="rdot" style="--c:${esc(r.color)}" title="${esc(r.name)}"></span>`).join("")}${rs.length>max?`<span class="hint">+${rs.length-max}</span>`:''}</span>`;
}
function roleChips(n){
  return S.groles.filter(r=>hasRole(n, r.name)).map(r=>`<span class="rchip" style="--c:${esc(r.color)}">${esc(r.name)}</span>`).join("");
}

/* ---------- captures de spé déposées sur la fiche ---------- */
const specDropOk = () => S.drawer && !S.modal && document.getElementById("specDrop");
document.addEventListener("dragover", e=>{ if (specDropOk()) e.preventDefault(); });
document.addEventListener("drop", e=>{
  if (specDropOk()){ e.preventDefault(); specAddImages([...e.dataTransfer.files]); }
});
