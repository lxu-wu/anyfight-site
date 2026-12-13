// ANY FIGHT — Exports du bilan et de la liste des joueurs
// Scripts classiques chargés dans l'ordre par index.html : ils partagent la même portée globale.

/* ============ export pour le staff ============ */
// Joueurs de la semaine affichée, catégorie et recherche comprises (comme la liste à l'écran)
function viewNames(){
  const wid=S.week, w=S.weeks.get(wid);
  let names=[...new Set([...w.roster, ...Object.keys(w.players)])];
  if (S.filter!=="all") names=names.filter(n=>catOf(n,w,wid)===S.filter);
  const q=S.q.trim().toLowerCase(); if (q) names=names.filter(n=>n.toLowerCase().includes(q));
  return names;
}
// Joueurs exportés : la vue affichée (+ les conseils en attente quand on exporte « À traiter »), ou la sélection
function exportNames(scope){
  const wid=S.week, w=S.weeks.get(wid);
  if (scope==="sel") return [...S.sel].filter(n=>inWeek(n, w) || w.players[n]);
  const names=viewNames();
  if (S.filter==="todo"){
    for (const n of [...new Set([...w.roster, ...Object.keys(w.players)])])
      if (["contact","contacte"].includes(catOf(n,w,wid)) && !names.includes(n)) names.push(n);
  }
  return names;
}
const EXPORT_TITLE = { todo:"À statuer", contact:"À contacter", contacte:"Contactés, en attente de décision", traite:"Décisions de la semaine", exempt:"Joueurs exemptés", ok:"Tableau d'honneur", hors:"Hors guilde", all:"Bilan complet", sel:"Sélection" };
const CAT_ORDER = ["todo","contact","contacte","traite","exempt","ok","hors"];

function exportText(scope, fmt){
  const md=fmt==="md", wid=S.week, w=S.weeks.get(wid);
  const B=s=>md?`**${s}**`:s, I=s=>md?`*${s}*`:s;
  const SQ = md ? {ok:"🟩",low:"🟧",zero:"🟥",ex:"🟪",out:"⬜"} : {ok:"#",low:"+",zero:"0",ex:"E",out:"."};
  const line = md ? "━━━━━━━━━━━━━━━━━━━━━━━━━━" : "==========================";
  const att=n=>w.players[n]?.att||0;
  const hist=n=>weekIds().filter(id=>id<=wid).slice(-8).map(id=>{
    const x=S.weeks.get(id), member=inWeek(n, x), a=x.players[n]?.att||0, m=meta(n);
    if (!member && !a) return SQ.out;
    if (a>=thresholdFor(m,x)) return SQ.ok;
    if (member && isExempt(m,x)) return SQ.ex;
    return a ? SQ.low : SQ.zero;
  }).join(md?"":" ");
  const section=(icon,title,help,count)=>["", line, `${md?icon+" ":""}${B(`${title.toUpperCase()} (${count})`)}`, ...(help?[I(help)]:[]), line];
  const infoLine=n=>{
    const m=meta(n), pos=m.positions?.[0], info=[];
    if (pos) info.push(`Poste : ${posLabel(pos)}`);
    return info.length ? ["   "+info.join(" · ")] : [];
  };
  const bullet=md?"▸ ":"- ";

  // --- une section par type de liste ---
  const debate=names=>{              // à statuer : conseil en attente, récidivistes, premier manque
    const out=[], sorted=names.slice().sort((a,b)=>att(a)-att(b)||a.localeCompare(b));
    const conseil=sorted.filter(n=>catOf(n,w,wid)==="contact"), contacted=sorted.filter(n=>catOf(n,w,wid)==="contacte"), rest=sorted.filter(n=>!conseil.includes(n) && !contacted.includes(n));
    const groups=[["📞","À contacter","un staff doit les contacter, puis décider : 2e chance ou kick",conseil],
      ["✉️","Contactés","en attente de décision : 2e chance, kick, avertissement ou justifié",contacted],
      ["⚠️","Récidivistes","déjà avertis, sous le seuil sans justification connue",rest.filter(n=>strikes(n,wid).length)],
      ["📋","Premier manque","jamais averti",rest.filter(n=>!strikes(n,wid).length)]];
    for (const [ic,t,h,list] of groups){
      if (!list.length) continue;
      out.push(...section(ic,t,h,list.length));
      for (const n of list){
        const m=meta(n), st=strikes(n,wid), d=decisionOf(wid,n), flags=[];
        if (!att(n)) flags.push("aucune présence");
        const prev=prevWeekOf(wid); if (prev && !inWeek(n, prev) && inWeek(n, w)) flags.push("nouveau cette semaine");
        if (isTrialRole(n)) flags.push("trial");
        out.push("", `${bullet}${B(n)} — ${att(n)}/${thresholdFor(m,w)} présences${flags.length?` (${flags.join(", ")})`:""}`, `   Historique : ${hist(n)}`);
        if (st.length) out.push(`   Avertissements : ${st.length} (${st.map(s=>`sem. du ${fmtD(s.week)}${s.note?` : ${s.note}`:""}`).join(" ; ")})`);
        out.push(...infoLine(n));
        if (m.status) out.push(`   Statut : ${statusTagText(m)}`);
        if (d?.note) out.push(`   Note de la semaine : ${d.note}`);
        if (staffNote(n)) out.push(`   Note : ${staffNote(n)}`);
      }
    }
    return out;
  };
  const decided=names=>{             // décisions prises, regroupées par décision
    const out=[];
    for (const k of ["justifie","excuse","warn","conseil","contacte","second","kick"]){
      const list=names.filter(n=>decisionOf(wid,n)?.d===k).sort((a,b)=>a.localeCompare(b));
      if (!list.length) continue;
      const ic={justifie:"✅",excuse:"💤",warn:"⚠️",conseil:"📞",contacte:"✉️",second:"🔁",kick:"⛔"}[k];
      out.push(...section(ic, DEC[k].label, "", list.length));
      for (const n of list){ const d=decisionOf(wid,n); out.push(`${bullet}${B(n)} — ${att(n)}/${thresholdFor(meta(n),w)}${d.note?` · ${d.note}`:""}`); }
    }
    return out;
  };
  const exempted=names=>{            // exemptés, par statut
    const out=[], by={};
    for (const n of names){ const k=meta(n).status||""; (by[k] ||= []).push(n); }
    out.push(...section("🟪","Exemptés","exemptés du seuil par un statut permanent",names.length));
    for (const [k,list] of Object.entries(by)){
      out.push("", B(STATUS[k]?.label||"Autre"));
      for (const n of list.sort((a,b)=>a.localeCompare(b))){ const m=meta(n); out.push(`${bullet}${n} — ${att(n)} présence${att(n)>1?"s":""}${m.status==="afk"&&m.until?` · jusqu'au ${fmtD(m.until)}`:""}${m.note?` · ${m.note}`:""}`); }
    }
    return out;
  };
  const honor=names=>{               // classement des assidus
    const out=[], sorted=names.slice().sort((a,b)=>att(b)-att(a)||a.localeCompare(b));
    out.push(...section("🏆","Tableau d'honneur",`seuil de ${w.threshold} présences atteint`,sorted.length));
    const medal=i=>md?(["🥇","🥈","🥉"][i]||`${i+1}.`):`${i+1}.`;
    let rank=0, prevAtt=null;
    sorted.forEach((n,i)=>{
      const p=w.players[n]||{}; if (att(n)!==prevAtt){ rank=i; prevAtt=att(n); }
      const stats=[`${p.k??0} K / ${p.d??0} M`]; if (p.ip) stats.push(`IP ${p.ip}`);
      const pos=meta(n).positions?.[0];
      out.push(`${medal(rank)} ${B(n)} — ${att(n)} présences · ${stats.join(" · ")}${pos?` · ${posLabel(pos)}`:""}`);
    });
    return out;
  };
  const outside=names=>{             // hors guilde
    const out=[...section("🚪","Hors guilde","présents dans les combats, plus dans la liste des membres",names.length)];
    for (const n of names.sort((a,b)=>att(b)-att(a))){ const s=memberState(n), m=meta(n); out.push(`${bullet}${n} — ${att(n)} présence${att(n)>1?"s":""} · ${MSTATE[s].label}${m.left_note?` (${m.left_note})`:""}`); }
    return out;
  };
  const RENDER={todo:debate, contact:debate, contacte:debate, traite:decided, exempt:exempted, ok:honor, hors:outside};

  // --- assemblage ---
  const names=exportNames(scope);
  const byCat={}; for (const n of names){ let c=bilanCat(n,w,wid); if (["contact","contacte"].includes(c) && scope!=="sel" && S.filter==="todo") c="todo"; (byCat[c] ||= []).push(n); }
  const title = scope==="sel" ? EXPORT_TITLE.sel : EXPORT_TITLE[S.filter];
  const out=[`${md?"🛡️ ":""}${B(`ANY FIGHT — ${title}`)}`,
    `Semaine du ${fmtD(w.start)} au ${fmtD(w.end)} ${w.start.slice(0,4)} · seuil ${w.threshold} présences (combats ≥ ${w.minPlayers} joueurs)`,
    `${names.length} joueur${names.length>1?"s":""} · généré le ${new Date().toLocaleDateString("fr-FR")} par ${S.me?.pseudo||""}${S.q.trim()&&scope!=="sel"?` · recherche « ${S.q.trim()} »`:""}`];
  if (S.filter==="all" && scope!=="sel"){
    out.push("", CAT_ORDER.filter(c=>byCat[c]?.length).map(c=>`${CAT[c]} : ${byCat[c].length}`).join(" · "));
  }
  for (const c of CAT_ORDER) if (byCat[c]?.length) out.push(...RENDER[c](byCat[c]));
  if (!names.length) out.push("", "Aucun joueur dans cette liste.");
  if (byCat.todo?.length) out.push("", line, md
    ? "Historique : 🟩 seuil atteint · 🟧 sous le seuil · 🟥 aucune présence · 🟪 exempté · ⬜ hors guilde (plus ancien → plus récent)"
    : "Historique : # seuil atteint · + sous le seuil · 0 aucune présence · E exempté · . hors guilde (plus ancien -> plus récent)");
  return out.join("\n");
}
function statusTagText(m){
  let t=STATUS[m.status||""].label;
  if (m.status==="afk" && m.until) t+=` jusqu'au ${fmtD(m.until)}`;
  if (m.status==="seuil") t=`seuil perso ${m.threshold}`;
  return t;
}
function exportBody(){
  const M=S.modal, nSel=S.sel.size, nView=exportNames("view").length;
  const q=S.q.trim();
  return `<h2>Exporter pour le staff</h2>
    <p class="hint">Exporte la liste affichée dans le Bilan, mise en forme selon la catégorie : débat pour « À traiter », décisions pour « Traités », classement pour « Au-dessus du seuil »…</p>
    <form class="form" id="exportForm">
      <div class="two">
        <label>Joueurs<select id="exScope">
          <option value="view"${M.scope==="view"?" selected":""}>Liste affichée : ${esc(CAT[S.filter])}${q?` · « ${esc(q)} »`:""} (${nView})</option>
          <option value="sel"${M.scope==="sel"?" selected":""}${nSel?"":" disabled"}>Sélection cochée (${nSel})</option>
        </select></label>
        <label>Format<select id="exFmt">
          <option value="md"${M.fmt==="md"?" selected":""}>Markdown (gras, emojis)</option>
          <option value="plain"${M.fmt==="plain"?" selected":""}>Texte brut</option>
        </select></label>
      </div>
      <textarea id="exText" class="export" readonly>${esc(exportText(M.scope, M.fmt))}</textarea>
      <p class="hint" id="exHint"></p>
      <div class="inline">
        <button type="button" class="primary" data-act="export-copy">Copier</button>
        <button type="button" class="btn" data-act="export-download">Télécharger en .txt</button>
        <button type="button" class="btn" data-close="1">Fermer</button>
      </div>
    </form>`;
}
function refreshExport(){
  S.modal.scope=document.getElementById("exScope").value; S.modal.fmt=document.getElementById("exFmt").value;
  const txt=exportText(S.modal.scope, S.modal.fmt), ta=document.getElementById("exText");
  ta.value=txt;
  const hint=document.getElementById("exHint");
  hint.textContent = `${txt.length} caractères.`;
}
async function exportClick(act){
  const txt=document.getElementById("exText").value;
  if (act==="export-copy"){
    try { await navigator.clipboard.writeText(txt); toast("Texte copié.","ok"); }
    catch { const ta=document.getElementById("exText"); ta.focus(); ta.select(); toast("Copie automatique refusée : le texte est sélectionné, fais Ctrl+C."); }
  } else {
    let fname;
    if (S.modal.type==="pexport"){
      const bits=["joueurs", S.pfilter, ...S.rfilter.map(r=>r.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"-")), "par-"+(S.psort||"alertes")];
      fname=`anyfight-${bits.join("-")}-${today()}.txt`;
    } else {
      const w=S.weeks.get(S.week), slug=S.modal.scope==="sel"?"selection":({todo:"a-statuer",traite:"decisions",exempt:"exemptes",ok:"tableau-honneur",hors:"hors-guilde",all:"complet"}[S.filter]);
      fname=`anyfight-${slug}-${w.start}.txt`;
    }
    const blob=new Blob([txt],{type:"text/plain;charset=utf-8"}), url=URL.createObjectURL(blob);
    const a=document.createElement("a"); a.href=url; a.download=fname;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(url), 1000);
  }
}

/* ============ export de l'onglet Joueurs (liste affichée, dans l'ordre du tri) ============ */
const PSORT_LABEL = { alertes:"avertissements", role:"rôle", presence:"présences", arrivee:"arrivée", nom:"nom" };
function playersExportText(fmt, withDetails){
  const md=fmt==="md", {list, F}=joueursView();
  const B=s=>md?`**${s}**`:s;
  const ids=doneWeekIds(), lastId=ids[ids.length-1], lw=lastId && S.weeks.get(lastId);
  const nAvg=Math.min(4, ids.length);                      // la moyenne porte sur les semaines réellement importées
  const line = md ? "━━━━━━━━━━━━━━━━━━━━" : "====================";
  const lastAtt=n=>lw ? (lw.players[n]?.att||0) : 0;
  const avgTxt=r=>r.avg==null?"–":r.avg.toFixed(1);
  const warn=r=>r.st.length ? ` · ${md?"⚠️":"avert. "}${r.st.length}` : "";
  // état seulement pour un joueur qui sort du lot (ex. kick à faire dans une liste de membres)
  const stateCount=new Map(); for (const r of list) stateCount.set(r.state,(stateCount.get(r.state)||0)+1);
  const mainState=[...stateCount.entries()].sort((a,b)=>b[1]-a[1])[0]?.[0];
  const odd=r=>r.state!==mainState ? ` (${MSTATE[r.state].label.toLowerCase()})` : "";
  // valeurs uniquement : les libellés sont donnés une fois dans l'en-tête
  const cols = S.psort==="arrivee" ? "date d'arrivée"
             : S.psort==="alertes" ? `avertissements · présences sem. du ${lw?fmtD(lw.start):"–"}`
             : `présences sem. du ${lw?fmtD(lw.start):"–"} · moyenne ${nAvg} sem.`;
  const lead=r=>{
    if (S.psort==="arrivee") return r.m.joined_at ? fmtD(r.m.joined_at) : "?";
    if (S.psort==="alertes") return `${r.st.length} · ${lastAtt(r.n)}`;
    return `${lastAtt(r.n)} · ${avgTxt(r)}${warn(r)}`;
  };
  const detail=r=>{
    if (!withDetails) return [];
    const m=r.m, info=[];
    if (m.positions?.length) info.push(m.positions.map(posLabel).join(" / "));
    if (m.recruited_by) info.push(`recruté par ${m.recruited_by}`);
    if (staffNote(r.n)) info.push(staffNote(r.n));
    return info.length ? ["   "+info.join(" · ")] : [];
  };
  const filt=[S.rfilter.length ? S.rfilter.join(" + ") : F[S.pfilter][0]];
  if (S.rfilter.length && S.pfilter!=="membres") filt.push(F[S.pfilter][0]);
  if (S.pq.trim()) filt.push(`« ${S.pq.trim()} »`);
  const out=[`${md?"🛡️ ":""}${B("ANY FIGHT")} — ${filt.join(" · ")} · ${list.length} joueur${list.length>1?"s":""} · tri : ${PSORT_LABEL[S.psort]||"avertissements"}`,
    `Colonnes : ${cols}`];
  if (!list.length){ out.push("Aucun joueur dans cette liste."); return out.join("\n"); }
  // Joueurs consécutifs aux valeurs identiques (et sans détail) : une seule ligne
  const writeGroup=(rows, rankOf)=>{
    // key = chiffres seuls ; à chiffres égaux, les joueurs sans mention (avertissement, état, détail) d'abord
    let cells=rows.map(r=>({r, key:lead(r).replace(/ · (⚠️|avert\. )\d+$/,""), lead:lead(r)+odd(r), det:detail(r)}));
    const plain=c=>!c.det.length && c.lead===c.key;
    const sorted=[]; for (let i=0;i<cells.length;){ let j=i; while (j<cells.length && cells[j].key===cells[i].key) j++; const run=cells.slice(i,j); sorted.push(...run.filter(plain), ...run.filter(c=>!plain(c))); i=j; }
    cells=sorted;
    for (let i=0;i<cells.length;){
      let j=i+1;
      if (!cells[i].det.length) while (j<cells.length && !cells[j].det.length && cells[j].lead===cells[i].lead) j++;
      if (j-i>=2){
        const a=rankOf(i), b=rankOf(j-1);
        out.push(`${a===b?a:`${a.replace(/\.$/,"")}–${b}`} ${cells.slice(i,j).map(c=>c.r.n).join(", ")} — ${cells[i].lead}`);
      } else {
        const c=cells[i]; out.push(`${rankOf(i)} ${B(c.r.n)} — ${c.lead}`, ...c.det); j=i+1;
      }
      i=j;
    }
  };
  if (S.psort==="role"){
    const topOf=n=>S.groles.find(x=>!x.is_auto && hasRole(n,x.name) && !S.rfilter.includes(x.name))?.name || "Sans autre rôle";
    const blocks=[];
    for (const r of list){ const top=topOf(r.n); if (!blocks.length || blocks[blocks.length-1].top!==top) blocks.push({top, rows:[]}); blocks[blocks.length-1].rows.push(r); }
    for (const bl of blocks){ out.push(B(`${bl.top} (${bl.rows.length})`)); writeGroup(bl.rows, ()=>md?"▸":"-"); }
  } else {
    out.push(line);
    writeGroup(list, i=>S.psort==="presence" && md && i<3 ? ["🥇","🥈","🥉"][i] : `${i+1}.`);
  }
  return out.join("\n");
}
function playersExportBody(){
  const M=S.modal, {list}=joueursView();
  return `<h2>Exporter la liste des joueurs</h2>
    <p class="hint">Exporte exactement la liste affichée : ${list.length} joueur${list.length>1?"s":""}, avec les filtres et le tri en cours (${esc(PSORT_LABEL[S.psort]||"avertissements")}).</p>
    <form class="form" id="exportForm">
      <div class="two">
        <label>Format<select id="pxFmt">
          <option value="md"${M.fmt==="md"?" selected":""}>Markdown (gras, emojis)</option>
          <option value="plain"${M.fmt==="plain"?" selected":""}>Texte brut</option>
        </select></label>
        <label class="check" style="align-self:end"><input type="checkbox" id="pxDetails"${M.details?" checked":""}> Détails (postes, dispos, recruteur, notes)</label>
      </div>
      <textarea id="exText" class="export" readonly>${esc(playersExportText(M.fmt, M.details))}</textarea>
      <p class="hint" id="exHint"></p>
      <div class="inline">
        <button type="button" class="primary" data-act="export-copy">Copier</button>
        <button type="button" class="btn" data-act="export-download">Télécharger en .txt</button>
        <button type="button" class="btn" data-close="1">Fermer</button>
      </div>
    </form>`;
}
function refreshPlayersExport(){
  S.modal.fmt=document.getElementById("pxFmt").value; S.modal.details=document.getElementById("pxDetails").checked;
  const txt=playersExportText(S.modal.fmt, S.modal.details); document.getElementById("exText").value=txt;
  document.getElementById("exHint").textContent = `${txt.length} caractères.`;
}
