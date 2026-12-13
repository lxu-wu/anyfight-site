// ANY FIGHT — Droits et page « Mon compte »
// Scripts classiques chargés dans l'ordre par index.html : ils partagent la même portée globale.

/* ============ droits ============ */
// Les droits viennent du rôle du compte (membre, reviewer, staff, admin, propriétaire), fixé côté serveur
const PERMS = [
  ["guild_view","Voir les batailles, les compos et les builds"],
  ["players_view","Voir les fiches joueurs (postes, spé, perfs, reviews)"],
  ["bilan_view","Voir le bilan des présences et les avertissements"],
  ["reviews_write","Écrire des reviews, poser niveaux et spé"],
  ["decisions_write","Poser décisions et avertissements"],
  ["players_edit","Modifier les fiches (dispos, notes, kick, départ)"],
  ["postes_edit","Modifier les critères de review"],
  ["compos_edit","Modifier les compos et les builds"],
  ["builds_edit","Créer, modifier les builds"],
  ["import_weeks","Recalculer les semaines de présences"],
];
const isOwner = () => S.me?.role==="owner";
const can = p => isOwner() || !!S.perms?.has(p);
async function loadPerms(){
  const [a,b]=await Promise.all([sb.rpc("my_perms"), sb.rpc("my_role_names")]);
  S.perms=new Set(a.data||[]); S.myRoles=b.data||[];
}
const roleChip = (name, extra="") => { const r=S.groles.find(x=>x.name===name); return `<span class="rchip" style="--c:${esc(r?.color||"#888")}">${esc(name)}${extra}</span>`; };

/* ---------- Mon compte (tout le monde) ---------- */
function renderMe(){
  const me=S.me, perms=PERMS.filter(([k])=>can(k));
  let h=`<div class="staffgrid">
    <div class="card"><h3>Mon compte</h3>
      <div class="srow"><span class="hint">Pseudo</span><b>${esc(me.pseudo||"–")}</b></div>
      <div class="srow"><span class="hint">Personnage</span><b>${esc(me.player||"–")}</b>${me.player&&me.player_verified?'<span class="tag ok">membre ANY FIGHT vérifié</span>':""}</div>
      <div class="srow"><span class="hint">Rôle</span><span class="tag ok">${esc(ROLE[me.role]||me.role)}</span></div>
      <details><summary>Ce que je peux faire sur le site</summary><ul class="permlist">${perms.map(([,l])=>`<li>${esc(l)}</li>`).join("")}</ul></details>
      <span class="inline"><button type="button" class="btn" data-act="logout">Se déconnecter</button></span>
    </div>`;
  h+=`<div class="card"><h3>Mon pseudo</h3>
    <form class="inline" id="myPseudo"><input type="text" id="aPseudo" value="${esc(me.pseudo||'')}" minlength="3" maxlength="20" required aria-label="Mon pseudo"><button type="submit" class="primary">Changer</button></form>
    <span class="hint" id="pseudoHint" style="display:block;margin-top:6px">3 à 20 caractères : lettres, chiffres, _ . ou -</span></div>`;
  h+=helpSettingsCard();
  return h+`</div>`;
}
// « Recalculer » : semaines en direct recalculées depuis les batailles (toutes, ou une seule)
document.addEventListener("click", async e=>{
  const b=e.target.closest?.("[data-rebuildweek]"); if (!b) return;
  if (!can("import_weeks")){ toast("Il faut le droit de recalculer les semaines."); return; }
  b.disabled=true; const one=b.dataset.rebuildweek!=="all";
  const {data,error}=await sb.rpc("rebuild_weeks", one?{p_start:b.dataset.rebuildweek}:{});
  b.disabled=false;
  if (error){ toast(error.message); return; }
  await loadWeeks(); render();
  toast(`${(data||[]).length} semaine${(data||[]).length>1?"s":""} recalculée${(data||[]).length>1?"s":""} : ${(data||[]).map(x=>`${fmtD(x.week)} (${x.battles} batailles)`).join(", ")}.`, "ok");
});
