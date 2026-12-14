// ANY FIGHT — Fenêtres de décision : avertissement (fiche joueur et bilan) et « Justifié / AFK » avec sa période
// Scripts classiques chargés dans l'ordre par index.html : ils partagent la même portée globale.

const weekWord = wid => { const w=S.weeks.get(wid); return w ? `semaine du ${fmtD(w.start)}` : ""; };

/* ---------- avertissement ---------- */
// M = {type:"warn", name, week?} : depuis la fiche (avertissement libre) ou le bilan (décision « Avertissement » de la semaine)
function warnModalBody(){
  const M=S.modal, n=M.name, wid=M.week||null, w=wid?S.weeks.get(wid):null, d=wid?decisionOf(wid,n):null;
  const date = w ? (w.end || addDays(w.start, 6)) : today();
  const call = w ? `Présences de la semaine du ${fmtD(w.start).replace(/\s/g," ")}` : "";
  return `<h2>Avertissement · ${esc(n)}</h2>
    ${w?`<p class="hint">Bilan de la ${esc(weekWord(wid))} : ${w.players[n]?.att||0} présence(s) sur ${thresholdFor(meta(n), w)} attendues.</p>`:""}
    <form class="form warnform" id="warnForm" data-name="${esc(n)}"${wid?` data-week="${esc(wid)}"`:""}>
      <div class="three">
        <label>Type<select id="wKind">${Object.entries(WKIND).map(([k,l])=>`<option value="${k}">${esc(l)}</option>`).join("")}</select></label>
        <label>Date<input type="date" id="wDate" value="${esc(date)}" required></label>
        <label>Call <span class="hint">(facultatif)</span><input id="wCall" maxlength="80" value="${esc(call)}" placeholder="Ex. Mass mardi 21h"></label>
      </div>
      <label>Motif<input id="wReason" maxlength="300" value="${esc(d?.note||"")}" placeholder="Ex. absent sans prévenir, T6 au lieu de T8…"></label>
      <div class="inline"><span class="rq-paste" tabindex="0" id="wProofZone" title="Clique ici puis Ctrl+V">📋 Coller une preuve (Ctrl+V)</span>
        <label class="btn rq-file">Fichier…<input type="file" accept="image/*" id="wProofFile" hidden></label></div>
      <p class="hint">Au 3e avertissement en cours, une amende de 5 M est créée automatiquement et le compteur repart à zéro.</p>
      <div class="inline"><button type="submit" class="primary">Ajouter l'avertissement</button><button type="button" class="btn" data-close="1">Annuler</button></div>
    </form>`;
}
async function warnSubmit(f){
  const n=f.dataset.name, wid=f.dataset.week||null, kind=document.getElementById("wKind").value, happened_on=document.getElementById("wDate").value||today();
  const call_name=document.getElementById("wCall").value.trim(), reason=document.getElementById("wReason").value.trim();
  const btn=f.querySelector("button[type=submit]"); btn.disabled=true;
  let proof_path=null;
  try {
    if (WARN_PROOF){ const blob=await shotPrepare(WARN_PROOF); proof_path=`${shotSlug(n)}/${Date.now()}-${Math.random().toString(36).slice(2,8)}.webp`;
      const {error}=await sb.storage.from("proofs").upload(proof_path, blob, {contentType:"image/webp"}); if (error) throw error; }
    const before=finesOf(n).length;
    if (wid){
      // décision du bilan : l'avertissement de la semaine est créé par la base, puis complété ici
      const {error}=await sb.from("decisions").upsert({week_id:wid, player:n, decision:"warn", note:reason},{onConflict:"week_id,player"}); if (error) throw error;
      const {error:e2}=await sb.from("warnings").update({kind, happened_on, call_name, reason, ...(proof_path?{proof_path}:{})}).eq("source","bilan").eq("week_id",wid).eq("player",n);
      if (e2) throw e2;
      await loadDecisions();
    } else {
      const {error}=await sb.from("warnings").insert({player:n, kind, happened_on, call_name, reason, proof_path}); if (error) throw error;
    }
    WARN_PROOF=null; clearModalDraft(); S.modal=null; await Promise.all([loadWarnings(), loadFines()]);
    render();
    toast(finesOf(n).length>before ? `3e avertissement : amende de 5 M créée pour ${n}.` : `Avertissement ajouté pour ${n}.`, "ok");
  } catch(e){ toast("Avertissement non enregistré : "+(e.message||e)); btn.disabled=false; }
}

/* ---------- Justifié / AFK ---------- */
function justifBody(){
  const M=S.modal, n=M.name, wid=M.week, w=S.weeks.get(wid), d=decisionOf(wid,n), m=meta(n);
  return `<h2>Justifié / AFK · ${esc(n)}</h2>
    <p class="hint">Bilan de la ${esc(weekWord(wid))} : ${w?.players[n]?.att||0} présence(s) sur ${w?thresholdFor(m, w):"?"} attendues.</p>
    <form class="form" id="justifForm" data-name="${esc(n)}" data-week="${esc(wid)}">
      <label>Note du staff<textarea id="jNote" maxlength="500" placeholder="Ce qu'il a dit, ce qui est décidé…">${esc(d?.note||"")}</textarea></label>
      <fieldset class="jper"><legend>Période justifiée / AFK <span class="hint">(facultatif)</span></legend>
        <div class="two"><label>Du<input type="date" id="jFrom" value="${esc(m.status==="afk"&&m.afk_from?m.afk_from:(w?.start||today()))}"></label>
          <label>Au<input type="date" id="jTo" value="${esc(m.status==="afk"&&m.until?m.until:"")}"></label></div>
        <p class="hint">Avec une date de fin, le joueur passe « AFK déclaré » sur cette période : les semaines concernées ne lui sont plus comptées au bilan.${m.status && m.status!=="afk"?` Son statut actuel (${esc(STATUS[m.status]?.label||m.status)}) sera remplacé.`:""}</p></fieldset>
      <div class="inline"><button type="submit" class="primary">Enregistrer : justifié</button><button type="button" class="btn" data-close="1">Annuler</button></div>
    </form>`;
}
async function justifSubmit(f){
  const n=f.dataset.name, wid=f.dataset.week, note=document.getElementById("jNote").value.trim();
  const from=document.getElementById("jFrom").value||null, to=document.getElementById("jTo").value||null;
  if (to && from && to<from){ toast("La fin de la période est avant son début."); return; }
  const btn=f.querySelector("button[type=submit]"); btn.disabled=true;
  await saveDecisions(wid, [{player:n, decision:"justifie", note}]);
  if (to){ const ok=await savePlayers([n], {status:"afk", until:to, afk_from:from}); if (!ok){ btn.disabled=false; return; } }
  clearModalDraft(); S.modal=null; render(); toast(to ? `${n} : justifié, AFK du ${fmtD(from||today())} au ${fmtD(to)}.` : `${n} : justifié.`, "ok");
}
// Clic sur une décision du bilan : « Justifié / AFK » et « Avertissement » ouvrent leur fenêtre (re-cliquer retire la décision)
function decisionClick(n, k){
  const cur=decisionOf(S.week, n)?.d;
  if (cur!==k && (k==="justifie" || k==="warn")){ S.modal={type: k==="warn" ? "warn" : "justif", name:n, week:S.week}; render(); return true; }
  return false;
}
document.addEventListener("click", e=>{
  const t=e.target.closest?.("[data-warnnew]"); if (!t) return;
  S.modal={type:"warn", name:t.dataset.warnnew}; render();
});
