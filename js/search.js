// ANY FIGHT — Recherche rapide (Ctrl+K, ou « / ») : aller directement à un joueur, une compo, un build ou une page.
// Chacun ne voit que ce à quoi il a accès. Scripts classiques chargés dans l'ordre par index.html : portée globale partagée.

const normTxt = s => String(s||"").normalize("NFD").replace(/\p{M}/gu,"").toLowerCase();
let CMDK = null;   // {q, sel, items}

function cmdkItems(){
  const out=[], add=(kind, label, sub, go)=>out.push({kind, label, sub, go, key:normTxt(label)});
  const leave=()=>{ closePlayer(); S.modal=null; };
  // pages du site
  for (const s of navSections()) for (const [k,l] of s.tabs) add("Page", l, s.label, ()=>{ leave(); S.tab=k; });
  add("Page", "Mon compte", "Profil", ()=>{ leave(); S.tab="moi"; });
  if (hasMyPage()) add("Page", "Ma page", "Profil", ()=>openPlayer(S.me.player));
  // joueurs (staff) : membres et anciens avec une fiche
  if (can("players_view")) for (const n of allNames()){ const st=memberState(n); if (isMemberState(st) || meta(n).exists) add("Joueur", n, isMemberState(st) ? (meta(n).positions?.[0]?.spec || "membre") : MSTATE[st]?.label || "", ()=>openPlayer(n)); }
  const tabs=new Set(navSections().flatMap(s=>s.tabs.map(t=>t[0])));
  const ctab=tabs.has("compos") ? "compos" : tabs.has("lcompos") ? "lcompos" : null;
  if (ctab) for (const c of S.compos||[]) add("Compo", c.name, "Compos", ()=>{ leave(); S.tab=ctab; S.compo=c.id; });
  if (tabs.has("builds")) for (const p of [...new Set((S.builds||[]).map(b=>b.poste))].sort()) add("Build", p, "Builds", ()=>{ leave(); S.tab="builds"; S.bposte=p; });
  return out;
}
// Tri : début du nom, puis début d'un mot, puis contenu ; à égalité, l'ordre d'origine (pages d'abord)
function cmdkFilter(items, q){
  const t=normTxt(q).trim(); if (!t) return items.filter(x=>x.kind==="Page").slice(0, 12);
  const rank=x=>x.key.startsWith(t) ? 0 : x.key.split(/[\s\-_/·]+/).some(w=>w.startsWith(t)) ? 1 : x.key.includes(t) ? 2 : normTxt(x.sub).includes(t) ? 3 : 9;
  return items.map((x,i)=>[rank(x), i, x]).filter(r=>r[0]<9).sort((a,b)=>a[0]-b[0] || a[1]-b[1]).slice(0, 30).map(r=>r[2]);
}
function cmdkOpen(){
  if (S.view!=="app" || CMDK) return;
  CMDK={q:"", sel:0, items:cmdkItems()};
  const el=document.createElement("div"); el.id="cmdk"; el.className="cmdk";
  el.innerHTML=`<div class="cmdk-box" role="dialog" aria-label="Recherche rapide">
      <input id="cmdkq" type="search" autocomplete="off" placeholder="Joueur, compo, build, page…" aria-label="Rechercher">
      <ul id="cmdkl" role="listbox"></ul>
      <div class="cmdk-foot hint">↑ ↓ pour choisir · Entrée pour ouvrir · Échap pour fermer</div></div>`;
  document.body.appendChild(el); cmdkPaint(); document.getElementById("cmdkq").focus();
}
function cmdkClose(){ CMDK=null; document.getElementById("cmdk")?.remove(); }
function cmdkPaint(){
  const l=document.getElementById("cmdkl"); if (!l || !CMDK) return;
  const list=cmdkFilter(CMDK.items, CMDK.q); CMDK.list=list; CMDK.sel=Math.min(CMDK.sel, Math.max(0, list.length-1));
  l.innerHTML = list.length ? list.map((x,i)=>`<li role="option" data-cmdki="${i}" aria-selected="${i===CMDK.sel}"><span class="cmdk-k">${esc(x.kind)}</span><b>${esc(x.label)}</b><span class="hint">${esc(x.sub||"")}</span></li>`).join("")
    : '<li class="cmdk-none hint">Rien trouvé.</li>';
  l.querySelector('[aria-selected="true"]')?.scrollIntoView({block:"nearest"});
}
function cmdkGo(i){ const x=CMDK?.list?.[i]; if (!x) return; cmdkClose(); x.go(); render(); window.scrollTo(0,0); }

document.addEventListener("keydown", e=>{
  const typing=/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable;
  if ((e.ctrlKey||e.metaKey) && e.key.toLowerCase()==="k"){ e.preventDefault(); CMDK ? cmdkClose() : cmdkOpen(); return; }
  if (!CMDK){ if (e.key==="/" && !typing && !e.ctrlKey && !e.metaKey){ e.preventDefault(); cmdkOpen(); } return; }
  if (e.key==="Escape"){ e.preventDefault(); e.stopImmediatePropagation(); cmdkClose(); }
  else if (e.key==="ArrowDown"){ e.preventDefault(); CMDK.sel=Math.min(CMDK.sel+1, (CMDK.list?.length||1)-1); cmdkPaint(); }
  else if (e.key==="ArrowUp"){ e.preventDefault(); CMDK.sel=Math.max(CMDK.sel-1, 0); cmdkPaint(); }
  else if (e.key==="Enter"){ e.preventDefault(); cmdkGo(CMDK.sel); }
}, true);
document.addEventListener("input", e=>{ if (e.target.id==="cmdkq" && CMDK){ CMDK.q=e.target.value; CMDK.sel=0; cmdkPaint(); } });
document.addEventListener("click", e=>{
  if (e.target.closest("[data-cmdk]")){ cmdkOpen(); return; }
  if (!CMDK) return;
  const li=e.target.closest("[data-cmdki]"); if (li){ cmdkGo(+li.dataset.cmdki); return; }
  if (e.target.id==="cmdk") cmdkClose();
});
