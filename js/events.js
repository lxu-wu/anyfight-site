// ANY FIGHT — Événements (clics, saisies, formulaires)
// Scripts classiques chargés dans l'ordre par index.html : ils partagent la même portée globale.

/* ============ événements ============ */
// Ouvrir une page dans un nouvel onglet (Ctrl/Cmd/Maj + clic, ou clic molette) : les boutons qui changent de page ont une adresse
function navUrl(el){
  const d=el?.dataset; if (!d) return null;
  if (d.tab) return d.tab==="mapage" ? "#/mapage" : "#/"+d.tab;
  if (d.sec){ const x=navSections().find(y=>y.key===d.sec); return x ? "#/"+x.tabs[0][0] : null; }
  if (d.open) return playerHash(d.open, d.optab);
  if (d.pptab && S.pp) return playerHash(S.pp.name, d.pptab);
  if (d.compo && !d.cact) return "#/compos/"+encodeURIComponent(d.compo);
  if (d.bbig) return "#/build/"+d.bbig;
  return null;
}
const NAV_SEL = "[data-tab],[data-sec],[data-open],[data-pptab],button[data-compo],[data-bbig]";
function openNewTab(e){
  const el=e.target.closest?.(NAV_SEL), url=el && navUrl(el); if (!url) return false;
  e.preventDefault(); e.stopImmediatePropagation();
  window.open(location.origin+location.pathname+url, "_blank", "noopener"); return true;
}
document.addEventListener("click", e=>{ if (e.ctrlKey || e.metaKey || e.shiftKey) openNewTab(e); }, true);
document.addEventListener("auxclick", e=>{ if (e.button===1) openNewTab(e); }, true);
// pas de défilement automatique au clic molette sur ces boutons
// carte de compo cliquable : Entrée l'ouvre aussi au clavier
document.addEventListener("keydown", e=>{ if (e.key==="Enter" && e.target.classList?.contains("pc-open")) openBuildBig(e.target.dataset.bbig, e.target.dataset.bpair); });
document.addEventListener("mousedown", e=>{ if (e.button===1 && e.target.closest?.(NAV_SEL)) e.preventDefault(); }, true);
document.addEventListener("input", e=>{ if (e.target.closest?.(".modal")) saveModalDraft(); });
document.addEventListener("change", e=>{ if (e.target.closest?.(".modal")) saveModalDraft(); });
document.addEventListener("click", e=>{ if (e.target.closest?.(".modal")) setTimeout(saveModalDraft, 0); });
// mémorise l'ouverture des sections repliables (l'événement « toggle » ne remonte pas : écoute en capture)
document.addEventListener("toggle", e=>{ const d=e.target; if (d?.tagName==="DETAILS" && d.dataset.keep) S.openDet.set(d.dataset.keep, d.open); }, true);
document.addEventListener("click", async e=>{
  const t=e.target.closest("button,[data-closebg],input[type=checkbox],.pc-open"); if (!t) return;   // .pc-open : carte de compo cliquable (build en grand)
  const ds=t.dataset;
  if (ds.act==="logout"){ await sb.auth.signOut(); return; }
  if (ds.act==="reload"){ location.reload(); return; }
  if (helpClick(ds)) return;
  if (await sanctionClick(t, ds)) return;
  if (ds.bview){ S.modal={type:"buildview", poste:ds.bview}; render(); return; }
  if (ds.ppsub){ S.pp.sub=ds.ppsub; S.ppDirty=false; render(); return; }
  // fiche du joueur : résumé <-> formulaire
  if (ds.sheetedit){ S.sheetEdit=S.drawer; render(); return; }
  if (ds.sheetcancel){ S.sheetEdit=null; S.ppDirty=false; render(); return; }
  if (ds.recruitedit){ S.recruitEdit=S.drawer; render(); return; }
  if (ds.recruitcancel){ S.recruitEdit=null; S.ppDirty=false; render(); return; }
  if (ds.pndel){ if (t.dataset.confirm!=="1"){ t.dataset.confirm="1"; t.textContent="confirmer"; return; } const {error}=await sb.from("player_notes").delete().eq("id",+ds.pndel); if (error){ toast(error.message); return; } await loadPlayerNotes(); render(); return; }
  if (ds.revnew!==undefined && !can("reviews_write")){ toast("Tu n'as pas le droit d'écrire des reviews."); return; }
  if (ds.revnew!==undefined){ S.modal={type:"review", player:ds.revnew||"", poste:ds.revposte||""}; render(); return; }
  if (ds.revdel){ reviewDelete(t); return; }
  if (ds.revedit){ S.modal={type:"review", edit:+ds.revedit}; render(); return; }
  if (ds.spval){ const i=document.getElementById("spValue"); if (i){ i.value=ds.spval; if (ds.spmax){ const m=document.getElementById("spMax"); if (m) m.value=ds.spmax; } i.focus(); } return; }
  if (await shotClick(t, ds)) return;
  if (await buildClick(t, ds)) return;
  if (ds.watchon || ds.watchignore || ds.begdone){ await followClick(ds); return; }
  if (ds.bbig){ openBuildBig(ds.bbig, ds.bpair); return; }
  if ((S.tab==="compos" || S.tab==="lcompos") && (ds.compo || ds.cact)){ await compoClick(t, ds); return; }
  if (ds.act==="pexport"){ S.modal={type:"pexport", fmt:"md"}; render(); return; }
  if (ds.act==="export"){ S.modal={type:"export", scope:S.sel.size?"sel":"view", fmt:"md"}; render(); return; }
  if (ds.act==="export-copy" || ds.act==="export-download"){ exportClick(ds.act); return; }
  if (ds.dtab){ drawerTab(ds.dtab); return; }
  if (ds.sec || ds.tab) closePlayer();
  if (ds.revseg){ S.revSeg=ds.revseg; render(); return; }
  if (await vodQueueClick(ds, t)) return;
  if (await ppClick(t, ds)) return;
  if (await criteriaClick(t, ds)) return;
  if (ds.sec){ const x=navSections().find(y=>y.key===ds.sec); if (x){ S.tab = x.tabs.some(t=>t[0]===S.navLast?.[x.key]) ? S.navLast[x.key] : x.tabs[0][0]; S.sel.clear(); render(); } return; }
  if (ds.tab){ S.tab=ds.tab; S.modal=null; S.sel.clear(); render(); return; }
  if (ds.week){ const ids=weekIds(), i=ids.indexOf(S.week)+(+ds.week); if (ids[i]){ S.week=ids[i]; S.sel.clear(); render(); } return; }
  if (ds.filter){ S.filter=ds.filter; S.sel.clear(); render(); return; }
  if (ds.rfilter!==undefined){ const r=ds.rfilter; S.rfilter = !r ? [] : (S.rfilter.includes(r) ? S.rfilter.filter(x=>x!==r) : [...S.rfilter, r]); render(); return; }
  if (ds.pfilter){ S.pfilter=ds.pfilter; render(); return; }
  if (ds.perfrole!==undefined){ S.perf.role=ds.perfrole; render(); return; }
  if (ds.perfsort){ const P=S.perf; if (P.sort===ds.perfsort) P.dir=-P.dir; else { P.sort=ds.perfsort; P.dir=1; } render(); return; }
  if ((ds.dec || ds.bulk) && !can("decisions_write") && ds.bulk!=="__clear"){ toast("Tu n'as pas le droit de poser des décisions."); return; }
  if (ds.dec){ if (!decisionClick(ds.name, ds.dec)) setDecision(ds.name, ds.dec); return; }
  if (await sheetClick(t, ds)) return;
  if (ds.open){ openPlayer(ds.open, ds.optab); render(); return; }
  if (ds.close || (ds.closebg && e.target===t)){
    if (ds.close && t.closest(".modal form") && t.textContent.trim().toLowerCase()==="annuler") clearModalDraft();
    closeTop(); return;
  }
  if (ds.sel!==undefined && t.type==="checkbox"){ t.checked?S.sel.add(ds.sel):S.sel.delete(ds.sel); render(); return; }
  if (t.id==="selAll"){ document.querySelectorAll("[data-sel]").forEach(b=>t.checked?S.sel.add(b.dataset.sel):S.sel.delete(b.dataset.sel)); render(); return; }
  if (ds.bulk){
    if (ds.bulk==="__clear"){ S.sel.clear(); render(); return; }
    const w=S.weeks.get(S.week), ok=[...S.sel].filter(n=>["todo","contact","contacte","traite"].includes(catOf(n,w,S.week)));
    const skipped=S.sel.size-ok.length; S.sel.clear();
    if (ok.length) saveDecisions(S.week, ok.map(n=>({player:n, decision:ds.bulk}))); else render();
    if (skipped) toast(`${skipped} joueur${skipped>1?"s":""} ignoré${skipped>1?"s":""} : pas de décision à prendre (seuil atteint, exempté ou hors guilde).`);
    return;
  }
  if (ds.bulkst!==undefined){ const names=[...S.sel]; S.sel.clear(); savePlayers(names,{status:ds.bulkst}); return; }
  if (ds.setrole){
    if (ds.confirmNeeded && ds.confirm!=="1"){ ds.confirm="1"; t.textContent="Confirmer"; return; }
    t.disabled=true;
    const {error}=await sb.rpc("set_role",{target:ds.setrole, new_role:ds.to});
    if (error){ toast(error.message); t.disabled=false; return; }
    await loadProfiles(); render();
    const p=S.profiles.get(ds.setrole);
    toast(`${p?.pseudo||"Compte"} : ${ROLE[ds.to]}.`,"ok");
    return;
  }
});
// Fermer : une fenêtre ouverte depuis une fiche ramène à la fiche
function closeTop(){ if (S.modal) S.modal=null; else if (!S.pp) S.drawer=null; render(); }
document.addEventListener("keydown", e=>{ if (e.key==="Escape" && (S.drawer||S.modal)) closeTop(); });
document.addEventListener("input", e=>{
  if (e.target.id==="q"){ S.q=e.target.value; render(); }
  if (e.target.id==="pq"){ S.pq=e.target.value; render(); }
  if (e.target.id==="aPseudo") checkPseudoLive(e.target);
  if (e.target.id==="revq"){ S.revq=e.target.value; render(); }
  if (e.target.id==="rvPlayer" && S.modal?.type==="review"){ const b=document.getElementById("rvSent"); if (b) b.innerHTML=rvSentBlock(e.target.value.trim()); }
  if (e.target.id==="rvPoste" && S.modal?.type==="review"){ const box=document.getElementById("rvCrit"); if (box) box.innerHTML=critBlock(vodPosteOf(e.target.value.trim()) || e.target.value.trim()); }
  if (e.target.closest?.("#ppBody form")) S.ppDirty=true;   // saisie en cours sur la page joueur
  if (e.target.id==="perfq"){ S.perfq=e.target.value; render(); }
  if (e.target.id==="bq"){ S.bq=e.target.value; render(); }
  if (e.target.id==="dq"){ S.dq=e.target.value; render(); }
  if (e.target.classList?.contains("bpick")) buildPick(e.target);
  if (e.target.dataset?.bspells!==undefined && S.modal?.type==="build") S.modal.draft.slots[e.target.dataset.bspells].spells=e.target.value;
  if (e.target.dataset?.bnote!==undefined && S.modal?.type==="build") S.modal.draft.slots[e.target.dataset.bnote].note=e.target.value;
  if (e.target.classList?.contains("pos-spec")){
    const row=e.target.closest(".posrow"), p=posteOf(e.target.value.trim());
    if (p && p.category!=="autre"){ const sel=row?.querySelector(".pos-role"); if (sel) sel.value=PCAT[p.category].label; }
    const old=row?.querySelector(".pos-choice"); if (old) old.outerHTML=choiceSelect(e.target.value.trim(), old.value);
    const n=document.querySelectorAll("#fPos .posrow").length, hint=document.getElementById("posHint");
    if (hint) hint.textContent = n>3 ? "Plus de 3 postes : le joueur risque de s'éparpiller." : "";
  }
  if (e.target.id==="addName" && S.modal?.type==="add"){ S.modal.verified=null; const go=document.getElementById("addGo"); if (go){ delete go.dataset.confirm; go.textContent="Créer la fiche"; } }
});
document.addEventListener("change", async e=>{
  if (e.target.dataset.note) setNote(e.target.dataset.note, e.target.value.trim());
  if (e.target.id==="exScope" || e.target.id==="exFmt") refreshExport();
  if (e.target.id==="pxFmt" || e.target.id==="pxDetails") refreshPlayersExport();
  if (e.target.dataset.lvlset!==undefined){ setLevelDirect(e.target); return; }
  if (S.tab==="compos" && (e.target.closest(".parties") || e.target.id==="cname")){ compoChange(e.target); return; }
  if (e.target.id==="rfilter"){ S.rfilter=[...e.target.selectedOptions].map(o=>o.value).filter(Boolean); render(); }
  if (e.target.id==="psort"){ S.psort=e.target.value; render(); }
  if (e.target.id==="prole"){ S.rfilter=e.target.value?[e.target.value]:[]; render(); }
  if (e.target.id==="perfWeeks"){ S.perf.weeks=+e.target.value; render(); }
  if (e.target.id==="perfMin"){ S.perf.minN=+e.target.value; render(); }
  if (e.target.id==="perfOnly"){ S.perf.only=e.target.checked; render(); }
  if (e.target.id==="perfMembers"){ S.perf.members=e.target.checked; render(); }
  if (e.target.id==="spFile" && e.target.files.length){ specAddImages([...e.target.files]); e.target.value=""; }
  if (e.target.id==="playWeeks"){ PLAY_WEEKS=+e.target.value||4; PERF_CACHE=null; RC=null; if (!isSelfView(S.pp?.name)) await ensureHeavyWeeks(PLAY_WEEKS); render(); return; }
  if (e.target.id==="wProofFile"){ warnSetProof(e.target.files[0]); return; }
  if (e.target.id==="bCompoFilter"){ S.bcompo=e.target.value; render(); return; }
  if (e.target.id==="bCompo"){ const c=S.compos.find(x=>x.id===e.target.value), l=document.getElementById("bCompoLbl"); if (l && c) l.value=c.name; }
  if (e.target.id==="weekSel"){ S.week=e.target.value; S.sel.clear(); render(); }
});
document.addEventListener("submit", async e=>{
  e.preventDefault();
  const f=e.target;
  if (await sheetSubmit(f)) return;
  if (f.id==="specForm"){ await specSubmit(); return; }
  if (f.id==="reviewForm"){ await reviewSubmit(); return; }
  if (f.id==="buildForm"){ await buildSubmit(); return; }
  if (f.id==="vodForm"){ await vodSubmit(); return; }
  if (f.classList.contains("critadd")){ await criteriaAdd(f); return; }
  if (f.closest("#ppBody")) S.ppDirty=false;
  if (f.id==="specEditForm"){ await specEditSubmit(); return; }
  if (f.id==="warnForm"){ S.ppDirty=false; await warnSubmit(f); return; }
  if (f.id==="justifForm"){ await justifSubmit(f); return; }
  if (f.id==="noteForm"){ await noteSubmit(f); return; }
  if (f.id==="pseudoForm" || f.id==="myPseudo"){
    const pseudo=document.getElementById("aPseudo").value.trim(), btn=f.querySelector("button[type=submit]");
    if (!PSEUDO_RE.test(pseudo)){ const msg="Pseudo invalide : 3 à 20 caractères, lettres, chiffres, _ . ou -"; if (f.id==="pseudoForm"){ S.authMsg={kind:"err",text:msg}; updateAuthMsg(); } else toast(msg); return; }
    btn.disabled=true;
    const {error}=await sb.rpc("set_my_pseudo",{p:pseudo});
    btn.disabled=false;
    if (error){ if (f.id==="pseudoForm"){ S.authMsg={kind:"err",text:error.message}; updateAuthMsg(); } else toast(error.message); return; }
    S.me={...S.me, pseudo}; S.profiles.set(S.me.id, S.me); S.authMsg=null;
    if (f.id==="pseudoForm"){ await gate(); }
    render(); toast("Pseudo enregistré.","ok");
    return;
  }
});

// Tous les scripts sont chargés : page joueur ouverte par son adresse, puis connexion
readHash(); LAST_PAGE=null;   // premier affichage : l'adresse est remplacée, pas ajoutée
startAuth();
