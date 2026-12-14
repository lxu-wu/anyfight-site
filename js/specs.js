// ANY FIGHT — Spé des joueurs et captures du tableau de destinée
// Scripts classiques chargés dans l'ordre par index.html : ils partagent la même portée globale.

/* ============ spé des joueurs (tableau de destinée) ============ */
let SPEC_OK = 800, SPEC_MIN = 500;   // objectif et minimum toléré (app_config spec_ok / spec_min)
const SPEC_MAX = 1200;                  // maximum d'une branche = 120 × nombre d'éléments (8 → 960, 9 → 1080, 10 → 1200)
const specFmt = sp => sp ? `${sp.value}/${sp.max||"?"}` : "?";
// Branches du tableau de destinée : armes (famille de l'arme) et armures
const BRANCHES = {
  holystaff:"Bâton béni", naturestaff:"Bâton naturel", firestaff:"Bâton de feu", froststaff:"Bâton de givre",
  arcanestaff:"Bâton ésotérique", cursestaff:"Bâton damné", shapeshifter:"Bâton de métamorphe", quarterstaff:"Long bâton",
  bow:"Arc", crossbow:"Arbalète", dagger:"Dague", spear:"Lance", axe:"Hache", sword:"Épée", hammer:"Marteau", mace:"Masse", knuckles:"Gantelets",
  armor_plate:"Torse en plaque", armor_leather:"Torse en cuir", armor_cloth:"Torse en tissu",
  head_plate:"Casque en plaque", head_leather:"Capuche en cuir", head_cloth:"Chapeau en tissu",
  shoes_plate:"Bottes en plaque", shoes_leather:"Chaussures en cuir", shoes_cloth:"Sandales en tissu",
};
const WEAPON_BRANCHES = Object.keys(BRANCHES).filter(k=>!/^(armor|head|shoes)_/.test(k));
const CHEST_BRANCH = { plaque:"armor_plate", cuir:"armor_leather", tissu:"armor_cloth" };
// Famille (branche) d'une arme à partir de son identifiant du jeu
const WEAPON_FAMILY = [
  [/HOLYSTAFF|DIVINESTAFF/,"holystaff"], [/NATURESTAFF|WILDSTAFF/,"naturestaff"], [/FIRESTAFF|INFERNOSTAFF|FIRE_RINGPAIR/,"firestaff"],
  [/FROSTSTAFF|GLACIALSTAFF|ICEGAUNTLETS|ICECRYSTAL/,"froststaff"], [/ARCANESTAFF|ENIGMATIC|ARCANE_RINGPAIR/,"arcanestaff"],
  [/CURSEDSTAFF|DEMONICSTAFF|SKULLORB/,"cursestaff"], [/SHAPESHIFTER/,"shapeshifter"],
  [/QUARTERSTAFF|IRONCLADEDSTAFF|DOUBLEBLADEDSTAFF|COMBATSTAFF|TWINSCYTHE|ROCKSTAFF/,"quarterstaff"],
  [/CROSSBOW|REPEATINGCROSSBOW|CROSSBOW_CANNON/,"crossbow"], [/BOW/,"bow"],
  [/DAGGER|CLAWPAIR|RAPIER|IRONGAUNTLETS|DUALSICKLE|KATAR/,"dagger"], [/SPEAR|GLAIVE|HARPOON|TRIDENT/,"spear"],
  [/AXE|HALBERD|SCYTHE/,"axe"], [/SWORD|CLAYMORE|SCIMITAR|CLEAVER/,"sword"], [/KNUCKLES/,"knuckles"],
  [/HAMMER|RAM_KEEPER/,"hammer"], [/MACE|FLAIL/,"mace"],
];
const weaponFamily = id => (WEAPON_FAMILY.find(([re])=>re.test(id))||[])[1] || null;
// Branches exigées par un poste : la famille de ses armes (d'après la correspondance) et son torse
function posteSpecNeeds(poste){
  // battlemount : pas de spé (le joueur monte la bête ; son arme éventuelle ne compte pas)
  if ((posteOf(poste)?.category || posteOf(basePoste(poste))?.category)==="bm") return { weapon:[], swap:[], chest:null, chestRequired:false };
  const p=posteOf(poste), base=basePoste(poste);
  const fams=new Set(); for (const [w,ps] of S.wmap) if (samePoste(base, ps)) { const f=weaponFamily(w); if (f) fams.add(f); }
  // aucune arme associée au poste : familles des armes de ses builds (« GA swap eso 1H » -> bâton ésotérique)
  if (!fams.size) for (const b of posteBuilds(poste)) for (const w of (b.slots?.weapon?.items||[])){ const f=weaponFamily(w); if (f) fams.add(f); }
  // torse : celui du stuff de l'arme dans les compos (sa matière donne la branche ; un torse royal n'a pas de spé),
  // exigé pour les tanks, conseillé pour les autres
  // (chestBuild : le build d'où vient le torse, affiché pour qu'on sache d'où sort la déduction)
  const chestBuild = posteBuilds(poste).find(b=>b.slots?.chest?.items?.[0]) || null;
  const cid = chestBuild?.slots?.chest?.items?.[0] || "", cm = /ARMOR_(PLATE|LEATHER|CLOTH)/.exec(cid);
  const chest = cm && !/_ROYAL/.test(cid) ? {PLATE:"armor_plate", LEATHER:"armor_leather", CLOTH:"armor_cloth"}[cm[1]] : null;
  return { weapon:[...fams], swap: swapFamilies(poste, [...fams]), chest, chestRequired: !!chest && p?.category==="tank", chestBuild: chest ? chestBuild : null };
}
// Poste à deux armes (swap) : les familles des deux armes, dans l'ordre du build ; [] sinon.
// Le build est retrouvé par son nom, sa variante, ou les mêmes mots dans un autre ordre (« Icicle swap 1h arcane » = « 1h arcane swap icicle »).
const posteWords = s => (s||"").toLowerCase().split(/[^a-z0-9]+/).filter(Boolean).sort().join(" ");
// Builds d'un poste : par son nom, sa variante, ou les mêmes mots dans un autre ordre
function posteBuilds(poste){
  const bl=typeof buildsFor==="function" ? buildsFor(poste) : [];
  if (bl.length) return bl;
  const w=posteWords(poste); return (S.builds||[]).filter(b=>posteWords(b.poste)===w);
}
// niveau (x/120) de l'objet joué sur ce poste, déclaré avec la spé de la branche
const ilvlOf = (n, poste, b) => b ? (S.specsBy.get(n)||[]).find(x=>x.branch===b && x.item_level!=null && x.poste && basePoste(x.poste).toLowerCase()===basePoste(poste).toLowerCase()) || null : null;
// Nom de l'objet du poste (d'après son build) : « Bâton damné », « Armure de démon »…
function reqItemName(poste, kind){
  const b=posteBuilds(poste)[0], ids=b?.slots?.[kind==="chest"?"chest":"weapon"]?.items||[], id=kind==="swap" ? ids[1] : ids[0];
  return id && typeof itemOf==="function" ? itemOf(id)?.name_fr || null : null;
}
// Exemple de bonne et de mauvaise capture du tableau de destinée
function shotExample(){
  return `<details class="shotex-d"><summary>Voir un exemple de bonne capture</summary><div class="shotex">
    <figure class="ok"><img src="icons/spe-ok.webp" width="220" height="155" alt="Bonne capture : le total au centre et chaque objet avec son niveau"><figcaption>✓ <b>Comme ça</b> : le total au centre <b>et</b> chaque objet de la branche avec son niveau (105/120…)</figcaption></figure>
    <figure class="ko"><img src="icons/spe-ko.webp" width="153" height="143" alt="Mauvaise capture : le blason seul"><figcaption>✗ <b>Pas comme ça</b> : le blason seul, sans le détail des objets (zoome davantage dans le tableau de destinée)</figcaption></figure>
  </div></details>`;
}
function swapFamilies(poste, fams){
  for (const b of posteBuilds(poste)){
    const fs=[...new Set((b.slots?.weapon?.items||[]).map(weaponFamily).filter(Boolean))];
    if (fs.length>1) return fs.slice(0,2);
  }
  return /\bsw(ap)?\b/i.test(poste) && fams.length===2 ? fams : [];
}
// Dernière valeur déclarée d'une branche pour un joueur (et la précédente, pour la progression)
function specOf(n, branch){
  const rows=(S.specsBy.get(n)||[]).filter(r=>r.branch===branch);
  return rows.length ? {value:rows[0].value, max:rows[0].max_value||null, date:rows[0].declared_at, prev:rows[1]?.value ?? null, rows,
    ilvls: [...new Map(rows.filter(r=>r.item_level!=null).reverse().map(r=>[(r.poste||"").toLowerCase(), r])).values()]} : null;
}
const specTone = (v, max) => v==null ? "none" : v>=SPEC_OK ? "ok" : v>=SPEC_MIN ? "tol" : "low";
const specRatio = sp => sp ? sp.value : -1;
function specPill(v, label, title, max){
  const t=specTone(v, max);
  return `<span class="spill ${t}" title="${esc(title||"")}">${label?esc(label)+" ":""}${v==null?"?":v}</span>`;
}
// Pastilles de spé d'un joueur pour un poste (arme, et torse si le poste en demande un)
function specPillsFor(n, poste){
  const need=posteSpecNeeds(poste), out=[];
  if (need.weapon.length){
    const best=need.weapon.map(b=>specOf(n,b)).filter(Boolean).sort((a,b)=>specRatio(b)-specRatio(a))[0];
    out.push(specPill(best?.value ?? null, "⚔", `Spé arme (${need.weapon.map(b=>BRANCHES[b]).join(" / ")}) : ${best?specFmt(best)+" au "+fmtD(best.date):"non déclarée"}`, best?.max));
  }
  if (need.chest){
    const sp=specOf(n, need.chest);
    out.push(specPill(sp?.value ?? null, "🛡", `${BRANCHES[need.chest]} (${need.chestRequired?"exigé":"conseillé"}) : ${sp?specFmt(sp)+" au "+fmtD(sp.date):"non déclarée"}`, sp?.max).replace('class="spill', need.chestRequired?'class="spill':'class="spill soft'));
  }
  return out.join("");
}

/* ---------- fiche joueur : panneau du destin ---------- */
// Une carte par branche : total, barre vers l'objectif, niveau des objets joués ; d'abord celles de ses postes, puis les autres.
// La saisie à la main (staff) est repliée en bas.
function drawerSpecs(n){
  const decl=(meta(n).positions||[]).map(p=>p.spec).filter(Boolean);
  const needs=new Map();   // branche -> [{poste, what}]
  const need=(b, x)=>(needs.get(b)||needs.set(b,[]).get(b)).push(x);
  for (const ps of decl){ const nd=posteSpecNeeds(ps); for (const b of nd.weapon) need(b, {poste:ps, what:"arme"}); if (nd.chest) need(nd.chest, {poste:ps, what: nd.chestRequired ? "torse" : "torse conseillé", build: nd.chestBuild}); }
  const declared=new Set((S.specsBy.get(n)||[]).map(r=>r.branch));
  const byVal=(a,b)=>(specOf(n,b)?.value??-1)-(specOf(n,a)?.value??-1) || (BRANCHES[a]||a).localeCompare(BRANCHES[b]||b);
  const forPostes=[...needs.keys()].sort(byVal), others=[...declared].filter(b=>!needs.has(b)).sort((a,b)=>(WEAPON_BRANCHES.includes(b)-WEAPON_BRANCHES.includes(a)) || byVal(a,b));
  // carte cliquable : sa propre page -> le formulaire ouvert sur cette branche ; staff -> la saisie à la main pré-remplie
  const editable = (n===S.me?.player && hasMyPage()) || can("players_edit");
  const ed = b => editable ? ` data-specedit="${esc(b)}" tabindex="0" title="Cliquer pour mettre à jour cette spé"` : "";
  const card=b=>{
    const sp=specOf(n,b), nd=needs.get(b)||[];
    // d'où vient un torse attendu : le build de l'arme (cliquable pour le voir en grand)
    const src=x=>x.build ? ` <span class="hint">· d'après le build <button type="button" class="linkbtn" data-bbig="${x.build.id}" title="Voir ce build en grand">${esc(x.build.poste)}${x.build.label?` « ${esc(x.build.label)} »`:""}</button></span>` : "";
    const pour=nd.length ? `<div class="spc-for">${nd.map(x=>`pour ${esc(x.poste)}${x.what!=="arme"?` <span class="hint">(${esc(x.what)})</span>`:""}${src(x)}`).join("<br>")}</div>` : "";
    if (!sp) return `<div class="spcard none${editable?" edit":""}"${ed(b)}><div class="spc-h"><b>${esc(BRANCHES[b]||b)}</b><span class="hint">pas déclarée</span></div>${pour}</div>`;
    const t=specTone(sp.value, sp.max), pct=Math.min(100, Math.round(100*sp.value/(sp.max||SPEC_MAX)));
    const evo = sp.prev!=null && sp.prev!==sp.value ? ` · <span class="${sp.value>sp.prev?"ok-t":"warn-t"}">${sp.value>sp.prev?"+":""}${sp.value-sp.prev}</span>` : "";
    const hist=sp.rows.map(r=>`${r.value}${r.max_value?"/"+r.max_value:""} (${fmtD(r.declared_at)})`).join(", ");
    return `<div class="spcard ${t}${editable?" edit":""}"${ed(b)} data-hist="${esc(hist)}">
      <div class="spc-h"><b>${esc(BRANCHES[b]||b)}</b><span class="spc-v">${sp.value}<small>/${sp.max||"?"}</small></span></div>
      <div class="spc-bar"><i style="width:${pct}%"></i></div>
      ${sp.ilvls?.length?`<div class="spc-items">${sp.ilvls.slice().sort((x,y)=>(nd.some(z=>sameTxt(z.poste,y.poste)))-(nd.some(z=>sameTxt(z.poste,x.poste)))).map(r=>`<span>${esc(r.poste||"objet")} <b>${r.item_level}</b>/120</span>`).join("")}</div>`:""}
      ${pour}
      <div class="spc-d hint">déclarée le ${esc(fmtD(sp.date))}${evo}</div></div>`;
  };
  let h=`<p class="hint spgoal">Objectif <b>${SPEC_OK}</b> · minimum toléré <b>${SPEC_MIN}</b> si personne d'autre ne peut tenir le poste.</p>`;
  if (!forPostes.length && !others.length) h+=`<p class="hint">Aucune spé déclarée.</p>`;
  // séparées en armes puis torses ; dans chaque section, celles de ses postes d'abord, les autres en plus discret
  const addCard = editable ? `<button type="button" class="spcard add" data-specedit="">＋ Ajouter une spé<span class="hint">arme ou torse</span></button>` : "";
  const isW = b => WEAPON_BRANCHES.includes(b);
  const sec = (title, w, extra) => {
    const fp=forPostes.filter(b=>isW(b)===w), ot=others.filter(b=>isW(b)===w);
    if (!fp.length && !ot.length && !extra) return "";
    return `<h4 class="sph">${title}</h4><div class="spcards">${fp.map(card).join("")}${ot.map(b=>card(b).replace('class="spcard ', 'class="spcard other ')).join("")}${extra}</div>`;
  };
  h+=sec("⚔️ Armes", true, addCard)+sec("🛡️ Torses", false, "");
  if (shotsOf(n).length) h+=`<h4 class="sph">Captures</h4>${drawerShots(n)}`;
  return h;
}
async function specSubmit(){
  const n=S.drawer, branch=document.getElementById("spBranch").value, value=+document.getElementById("spValue").value, max=+document.getElementById("spMax").value||null, date=document.getElementById("spDate").value||today();
  if (!branch){ toast("Choisis la branche."); return; }
  if (!(value>=0 && value<=(max||SPEC_MAX)) || document.getElementById("spValue").value===""){ toast(`Total entre 0 et ${max||SPEC_MAX}.`); return; }
  const {error}=await sb.from("player_specs").insert({player:n, branch, value, max_value:max, declared_at:date});
  if (error){ toast("Spé non enregistrée : "+error.message); return; }
  await loadSpecs(); document.getElementById("spValue").value=""; document.getElementById("spRead").innerHTML="";
  const box=document.getElementById("dSpecs"); if (box) box.innerHTML=drawerSpecs(n);
  toast(`${BRANCHES[branch]} : ${value}/${max} enregistré pour ${n}.`,"ok");
}

/* ---------- captures du tableau de destinée (preuves de spé) ---------- */
const SHOT_BUCKET = "spec-shots";
async function loadShots(){
  const {data,error}=await sb.from("player_spec_shots").select("*").order("taken_at",{ascending:false}).order("id",{ascending:false}).limit(3000);
  if (error){ console.warn("captures de spé indisponibles :", error.message); S.shotsBy=new Map(); return; }   // base pas encore mise à jour : le reste de l'appli fonctionne
  const m=new Map(); for (const r of data) (m.get(r.player)||m.set(r.player,[]).get(r.player)).push(r);
  S.shotsBy=m;
}
const shotsOf = n => S.shotsBy.get(n)||[];
// Liens d'affichage temporaires (dossier privé) : 1 h, gardés en cache
const SHOT_URLS = new Map();
const cachedShotUrl = p => { const c=SHOT_URLS.get(p); return c && c.exp>Date.now()+60e3 ? c.url : ""; };
async function fillShotImgs(){
  const imgs=[...document.querySelectorAll("img[data-shotpath]")].filter(i=>!i.getAttribute("src"));
  if (!imgs.length) return;
  const miss=[...new Set(imgs.map(i=>i.dataset.shotpath))].filter(p=>!cachedShotUrl(p));
  if (miss.length){
    const {data,error}=await sb.storage.from(SHOT_BUCKET).createSignedUrls(miss, 3600);
    if (error){ console.warn(error.message); return; }
    for (const r of data||[]) if (r.signedUrl) SHOT_URLS.set(r.path, {url:r.signedUrl, exp:Date.now()+3600e3});
  }
  for (const i of imgs){ const u=cachedShotUrl(i.dataset.shotpath); if (u) i.src=u; }
}
function drawerShots(n){
  const list=shotsOf(n);
  if (!list.length) return "";
  setTimeout(fillShotImgs, 0);
  return `<div class="shots">${list.map(s=>`<button type="button" class="shot" data-shotopen="${s.id}" title="Capture du ${esc(fmtD(s.taken_at))}, ajoutée par ${esc(shortBy(s.created_by))}">
      <img data-shotpath="${esc(s.path)}" src="${esc(cachedShotUrl(s.path))}" alt="Capture du ${esc(fmtD(s.taken_at))}" loading="lazy"><span>${s.branch?`<b>${esc(BRANCHES[s.branch]||s.branch)}</b> · `:""}${esc(fmtD(s.taken_at))}</span></button>`).join("")}</div>`;
}
// Image envoyée en webp, 3000 px au plus et moins de 3 Mo (limite du dossier)
async function shotPrepare(file){
  const img=await createImageBitmap(file);
  // stockage limité (1 Go gratuit) : 1800 px et ~500 Ko suffisent pour relire une capture ; la lecture auto des chiffres se fait sur l'original
  let sc=Math.min(1, 1800/Math.max(img.width,img.height)), q=0.82;
  for (let k=0;k<12;k++){
    const c=document.createElement("canvas"); c.width=Math.round(img.width*sc); c.height=Math.round(img.height*sc);
    c.getContext("2d").drawImage(img,0,0,c.width,c.height);
    const b=await new Promise(ok=>c.toBlob(ok,"image/webp",q));
    if (b && b.size<=5.5e5) return b;
    if (q>0.71) q-=0.1; else sc*=0.8;
  }
  throw new Error("image trop lourde");
}
// Lecture d'une capture : total de branche au centre (« 681/1200 » ; maximum = 120 × nombre d'éléments de la branche :
// 8 → 960, 9 → 1080, 10 → 1200) et spé de chaque élément (« 101/120 ») ; le total du centre est la somme des éléments.
// Plusieurs passes : texte blanc isolé du décor du jeu (deux seuils), puis niveaux de gris. Grande capture découpée en morceaux.
// Lecteur réglé pour les chiffres (chiffres et « / » seulement, texte épars)
let specTess=null;
async function specWorker(){
  if (!specTess){ await ocrWorker(); specTess=await Tesseract.createWorker("eng"); await specTess.setParameters({ tessedit_char_whitelist:"0123456789/", tessedit_pageseg_mode:"11" }); }
  return specTess;
}
const SPEC_PASSES = [ {scale:3, white:170, sat:60}, {scale:3, white:150, sat:70}, {scale:2} ];
async function specOcrValues(blob){
  const img=await createImageBitmap(blob), big=img.width*img.height>1.6e6, T=700, O=90, tiles=[];
  if (big){ for (let y=0;y<img.height;y+=T-O) for (let x=0;x<img.width;x+=T-O) tiles.push([x,y,Math.min(T,img.width-x),Math.min(T,img.height-y)]); }
  else tiles.push([0,0,img.width,img.height]);
  const worker=await specWorker(), seen=new Map(), passItems=[];
  {
    for (const pass of SPEC_PASSES){
      const items=[];
      for (const [x,y,w,h] of tiles){
        if (w<40 || h<40) continue;
        const sc=big ? Math.max(3,pass.scale) : pass.scale, c=document.createElement("canvas"); c.width=w*sc; c.height=h*sc;
        const ctx=c.getContext("2d"); ctx.imageSmoothingQuality="high"; ctx.drawImage(img,x,y,w,h,0,0,c.width,c.height);
        const d=ctx.getImageData(0,0,c.width,c.height), px=d.data;
        if (pass.white){
          // texte clair et peu coloré -> noir, tout le reste (décor, icônes) -> blanc
          for (let i=0;i<px.length;i+=4){ const mx=Math.max(px[i],px[i+1],px[i+2]), mn=Math.min(px[i],px[i+1],px[i+2]); px[i]=px[i+1]=px[i+2]=(mn>pass.white && mx-mn<pass.sat)?0:255; }
        } else {
          let sum=0;
          for (let i=0;i<px.length;i+=4){ const g=0.299*px[i]+0.587*px[i+1]+0.114*px[i+2]; px[i]=px[i+1]=px[i+2]=g; sum+=g; }
          if (sum/(px.length/4)<128) for (let i=0;i<px.length;i+=4){ px[i]=px[i+1]=px[i+2]=255-px[i]; }
        }
        ctx.putImageData(d,0,0);
        const {data}=await worker.recognize(c);
        const add=(v, max)=>{
          if (v>max) return;
          if (max===120){ items.push(v); return; }
          if (max%120===0 && max>=240 && max<=SPEC_MAX){ const k=v+"/"+max; seen.set(k, {v, max, n:(seen.get(k)?.n||0)+1}); }
        };
        for (const tok of data.text.replace(/\s*\/\s*/g,"/").split(/\s+/)){
          const m=tok.match(/^(\d{1,4})\/(\d{3,4})$/);
          if (m){ add(+m[1], +m[2]); continue; }
          // barre avalée par l'OCR : « 101120 » = 101/120, « 6911080 » = 691/1080
          const g=tok.match(/^(\d{1,4})(120|240|360|480|600|720|840|960|1080|1200)$/);
          if (g && tok.length>=4) add(+g[1], +g[2]);
        }
      }
      passItems.push(items);
    }
  }
  // totaux : les plus souvent lus d'abord ; éléments : la passe qui en a lu le plus
  const totals=[...seen.values()].sort((a,b)=>b.n-a.n || b.v-a.v);
  const items=passItems.sort((a,b)=>b.length-a.length)[0] || [];
  return {totals, items};
}
const shotSlug = n => n.replace(/[^A-Za-z0-9_-]/g,"_");
// Une ou plusieurs captures : enregistrées dans la fiche, puis lues pour proposer les totaux
async function specAddImages(files){
  const n=S.drawer; files=files.filter(f=>f && f.type?.startsWith("image/"));
  if (!n || !files.length) return;
  const status=t=>{ const o=document.getElementById("spRead"); if (o) o.innerHTML=`<p class="hint">${t}</p>`; };
  const date=document.getElementById("spDate")?.value || today();
  const read=[], sums=[]; let saved=0;
  for (const [i,f] of files.entries()){
    const tag = files.length>1 ? `Capture ${i+1}/${files.length} : ` : "";
    try {
      status(tag+"envoi…");
      const blob=await shotPrepare(f);
      const path=`${shotSlug(n)}/${Date.now()}-${Math.random().toString(36).slice(2,8)}.webp`;
      const {error:e1}=await sb.storage.from(SHOT_BUCKET).upload(path, blob, {contentType:"image/webp"});
      if (e1) throw e1;
      const {error:e2}=await sb.from("player_spec_shots").insert({player:n, path, taken_at:date});
      if (e2){ await sb.storage.from(SHOT_BUCKET).remove([path]); throw e2; }
      saved++;
      status(tag+"lecture des totaux…");
      try {
        const r=await specOcrValues(f), sum=r.items.reduce((a,b)=>a+b,0);
        // contrôle : le total du centre est la somme des armes de la branche
        read.push(...r.totals.map(t=>({...t, checked: r.items.length>=8 && sum===t.v})));
        // centre illisible mais armes lues : leur somme donne le total de la branche
        if (!r.totals.length && r.items.length>=8) sums.push({v:r.items.reduce((a,b)=>a+b,0), n:r.items.length});
      } catch(e){ console.warn(e); }
    } catch(e){ toast("Capture non enregistrée : "+(e.message||e)); }
  }
  await loadShots();
  if (S.drawer!==n) return;
  const box=document.getElementById("dSpecs"); if (box) box.innerHTML=drawerSpecs(n);
  const out=document.getElementById("spRead");
  if (out){
    const uniq=[...new Map(read.map(t=>[t.v+"/"+t.max, t])).values()].sort((a,b)=>b.v-a.v);
    out.innerHTML = uniq.length
      ? `<p class="hint">Totaux de branche lus : clique pour le reporter, puis choisis la branche.</p><div class="chips">${uniq.map(t=>`<button type="button" class="mini" data-spval="${t.v}" data-spmax="${t.max}"${t.checked?` title="Égal à la somme des armes lues sur la capture"`:""}>${t.v}/${t.max}${t.checked?' <span class="ok-t">✓</span>':""}</button>`).join("")}</div>${uniq.some(t=>t.checked)?`<p class="hint"><span class="ok-t">✓</span> = vérifié : égal à la somme des armes de la branche.</p>`:""}`
      : sums.length ? `<p class="hint">Total du centre illisible ; somme des éléments lus (vérifie qu'aucun élément de la branche ne manque : le maximum vaut 120 par élément) :</p><div class="chips">${sums.map(s=>`<button type="button" class="mini" data-spval="${s.v}" data-spmax="${Math.min(SPEC_MAX, s.n*120)}">${s.v}/${Math.min(SPEC_MAX, s.n*120)} <span class="hint">(${s.n} éléments lus)</span></button>`).join("")}</div>`
      : saved ? `<p class="msg">Aucun total lisible automatiquement (capture trop dézoomée). Ouvre la capture en grand ci-dessus, zoome sur le centre de chaque branche et saisis les totaux.</p>` : "";
  }
  if (saved) toast(`${saved} capture${saved>1?"s":""} ajoutée${saved>1?"s":""} à la fiche de ${n}.`, "ok");
}

// Visionneuse : image en grand, zoom, capture précédente / suivante
function shotBody(){
  const M=S.modal, list=shotsOf(M.name), i=list.findIndex(s=>s.id===M.id), s=list[i];
  if (!s) return `<h2>Capture introuvable</h2><div class="inline"><button type="button" class="btn" data-close="1">Fermer</button></div>`;
  const can = isStaff() || s.created_by===S.user?.id, z=M.zoom||"fit";
  return `<div class="shothead">
      <div><h2>${esc(M.name)} · capture du ${esc(fmtD(s.taken_at))}</h2><span class="hint">ajoutée par ${esc(shortBy(s.created_by))}${list.length>1?` · ${i+1} / ${list.length}`:""}</span></div>
      <div class="inline">
        <div class="chipset">${[["fit","Ajuster"],["1","100 %"],["2","×2"],["3","×3"]].map(([k,l])=>`<button type="button" data-shotzoom="${k}" aria-pressed="${z===k}">${l}</button>`).join("")}</div>
        ${list.length>1?`<button type="button" class="btn" data-shotnav="-1" aria-label="Capture précédente">←</button><button type="button" class="btn" data-shotnav="1" aria-label="Capture suivante">→</button>`:""}
        ${can?`<button type="button" class="btn danger-btn" data-shotdel="${s.id}">Supprimer</button>`:""}
        <button type="button" class="btn" data-close="1">Fermer</button>
      </div>
    </div>
    <div class="shotwrap" id="shotWrap"><img id="shotImg" data-shotpath="${esc(s.path)}" src="${esc(cachedShotUrl(s.path))}" alt="Capture du tableau de destinée de ${esc(M.name)}"></div>
    <p class="hint">Clic sur l'image : zoom ×2 à cet endroit (re-clic pour revenir). Le total d'une branche est le chiffre au centre de son cercle.</p>`;
}
function applyShotZoom(at){
  const img=document.getElementById("shotImg"), wrap=document.getElementById("shotWrap"); if (!img || !wrap) return;
  const z=S.modal?.zoom||"fit";
  if (z==="fit"){ img.style.width=""; img.style.maxWidth="100%"; img.style.maxHeight="100%"; wrap.classList.remove("zoomed"); return; }
  if (!img.naturalWidth) return;
  img.style.maxWidth="none"; img.style.maxHeight="none"; img.style.width=(img.naturalWidth*+z)+"px"; wrap.classList.add("zoomed");
  if (at){ wrap.scrollLeft=at[0]*img.offsetWidth-wrap.clientWidth/2; wrap.scrollTop=at[1]*img.offsetHeight-wrap.clientHeight/2; }
}
function shotAfterRender(){
  const img=document.getElementById("shotImg"); if (!img) return;
  img.addEventListener("load", ()=>applyShotZoom());
  img.addEventListener("click", e=>{
    const r=img.getBoundingClientRect(), at=[(e.clientX-r.left)/r.width, (e.clientY-r.top)/r.height];
    S.modal.zoom = (S.modal.zoom||"fit")==="fit" ? "2" : "fit";
    document.querySelectorAll("[data-shotzoom]").forEach(b=>b.setAttribute("aria-pressed", b.dataset.shotzoom===S.modal.zoom));
    applyShotZoom(at);
  });
  fillShotImgs().then(()=>applyShotZoom());
}
async function shotClick(t, ds){
  if (ds.shotopen){ S.modal={type:"shot", name:S.drawer, id:+ds.shotopen, zoom:"fit"}; render(); return true; }
  if (S.modal?.type!=="shot") return false;
  if (ds.shotzoom){ S.modal.zoom=ds.shotzoom; document.querySelectorAll("[data-shotzoom]").forEach(b=>b.setAttribute("aria-pressed", b.dataset.shotzoom===ds.shotzoom)); applyShotZoom(); return true; }
  if (ds.shotnav){ const list=shotsOf(S.modal.name), i=list.findIndex(s=>s.id===S.modal.id); S.modal.id=list[(i+(+ds.shotnav)+list.length)%list.length].id; render(); return true; }
  if (ds.shotdel){
    if (ds.confirm!=="1"){ ds.confirm="1"; t.textContent="Confirmer la suppression"; return true; }
    const s=shotsOf(S.modal.name).find(x=>x.id===+ds.shotdel); if (!s) return true;
    const {error}=await sb.from("player_spec_shots").delete().eq("id", s.id);
    if (error){ toast(error.message); return true; }
    await sb.storage.from(SHOT_BUCKET).remove([s.path]);
    await loadShots();
    const rest=shotsOf(S.modal.name);
    if (rest.length) S.modal.id=rest[0].id; else S.modal=null;
    render(); toast("Capture supprimée.","ok");
    return true;
  }
  return false;
}

// Clic sur une carte du panneau du destin : fenêtre de cette spé (capture, total, niveau des objets joués)
document.addEventListener("click", e=>{
  const c=e.target.closest?.("[data-specedit]"); if (!c || e.target.closest("button:not([data-specedit]),a,input,select")) return;
  const n=S.pp?.name || S.drawer; if (!n) return;
  SE_FILE=null; S.modal={type:"specedit", name:n, branch:c.dataset.specedit||"", draftKey:c.dataset.specedit||""}; render();
  setTimeout(()=>document.getElementById(c.dataset.specedit ? "seZone" : "seBranch")?.focus(), 30);
});
document.addEventListener("keydown", e=>{ if (e.key==="Enter" && e.target.dataset?.specedit!=null && !e.target.matches("button")) e.target.click(); });

/* ---------- fenêtre d'une spé ---------- */
let SE_FILE=null;   // capture collée ou choisie dans la fenêtre
// postes du joueur qui utilisent cette branche (arme, swap ou torse) : on y demande le niveau de l'objet joué (x/120)
function seItems(n, b){
  const out=[];
  for (const ps of (meta(n).positions||[]).map(p=>p.spec).filter(Boolean)){
    const nd=posteSpecNeeds(ps);
    if (nd.swap.length>1){ nd.swap.forEach((f,i)=>{ if (f===b) out.push({poste:ps, kind:i?"swap":"weapon"}); }); }
    else if (nd.weapon.includes(b)) out.push({poste:ps, kind:"weapon"});
    if (nd.chest===b) out.push({poste:ps, kind:"chest"});
  }
  return out;
}
// toutes les armes d'une branche (catalogue des postes), pour noter le niveau d'une arme hors de ses postes
function branchWeapons(b){
  const seen=new Set(), out=[];
  for (const p of S.postes||[]) if (weaponFamily(p.id)===b){ const k=p.name.toLowerCase(); if (!seen.has(k)){ seen.add(k); out.push(p.name); } }
  return out.sort((a,c)=>a.localeCompare(c,"fr"));
}
// niveaux déjà notés sur d'autres armes de la branche (pas celles de ses postes)
function seExtras(n, b){
  const own=new Set(seItems(n,b).map(x=>basePoste(x.poste).toLowerCase()));
  return (specOf(n,b)?.ilvls||[]).filter(r=>r.poste && !own.has(basePoste(r.poste).toLowerCase()));
}
const seExtraRow = (name, lvl) => `<label class="se-x"><input class="se-xn" list="dl-sebw" value="${esc(name||"")}" placeholder="Choisis une arme…" autocomplete="off"> <input type="number" class="se-xl" min="0" max="120" value="${lvl??""}" placeholder="?"> <span class="hint">/120</span></label>`;
function specEditBody(){
  const M=S.modal, n=M.name, b=M.branch, sp=b?specOf(n,b):null, mine=n===S.me?.player;
  const shot=b ? shotsOf(n).filter(x=>x.branch===b).sort((x,y)=>String(y.taken_at).localeCompare(String(x.taken_at)))[0] : null;
  const items=b ? seItems(n,b) : [];
  const opt=k=>`<option value="${k}"${k===b?" selected":""}>${esc(BRANCHES[k])}</option>`;
  return `<h2>${b?esc(BRANCHES[b]||b):"Ajouter une spé"}${mine?"":` <span class="hint">· ${esc(n)}</span>`}</h2>
    ${sp?`<p class="hint">Actuellement <b>${sp.value}/${sp.max||"?"}</b>, déclarée le ${esc(fmtD(sp.date))}${shot?` · <button type="button" class="linkbtn" data-shotopen="${shot.id}">voir la capture</button>`:" · sans capture"}</p>`:""}
    <form class="form seform" id="specEditForm">
      ${b&&!M.picked?"":`<label>Branche<select id="seBranch" required><option value="">Choisis…</option><optgroup label="Armes">${WEAPON_BRANCHES.map(opt).join("")}</optgroup><optgroup label="Torses">${["armor_plate","armor_leather","armor_cloth"].map(opt).join("")}</optgroup></select></label>`}
      <div class="se-shot">
        <div class="rq-paste se-zone${SE_FILE?" has":""}" id="seZone" tabindex="0" title="Clique ici puis Ctrl+V">${SE_FILE?`<img src="${URL.createObjectURL(SE_FILE)}" alt="">✓ Capture`:"📋 Clique ici puis Ctrl+V pour coller ta capture"}</div>
        <label class="btn rq-file">Fichier…<input type="file" accept="image/*" id="seFile" hidden></label>
      </div>
      ${shotExample()}
      <div class="inline se-total"><label>Total <input type="number" id="seVal" min="0" max="1200" value="" placeholder="${sp?sp.value:"ex. 840"}"></label>
        <label>sur <select id="seMax">${[1200,1080,960,840,720].map(v=>`<option value="${v}"${v===(sp?.max||960)?" selected":""}>${v}</option>`).join("")}</select></label>
        <span class="hint" id="seMsg"></span></div>
      ${b?(()=>{ const bw=branchWeapons(b), ex=seExtras(n,b);
        return `<fieldset class="se-items"><legend>Niveau de l'objet joué <span class="hint">(sous son icône dans la branche, sur 120)</span></legend>
        ${items.map((x,i)=>{ const il=ilvlOf(n, x.poste, b); return `<label>${esc(reqItemName(x.poste, x.kind)||x.poste)} <span class="hint">· ${esc(x.poste)}</span> <input type="number" class="se-il" data-i="${i}" min="0" max="120" value="${il?.item_level??""}" placeholder="?"> <span class="hint">/120</span></label>`; }).join("")}
        ${bw.length?`<div id="seExtras">${ex.map(r=>seExtraRow(r.poste, r.item_level)).join("")}</div>
          <datalist id="dl-sebw">${bw.map(w=>`<option value="${esc(w)}">`).join("")}</datalist>
          <button type="button" class="linkbtn" data-seaddw="1">＋ autre arme de cette branche</button>`:(items.length?"":`<p class="hint">Pas d'objet à préciser pour cette branche.</p>`)}</fieldset>`; })():""}
      <div id="seErr"></div>
      <div class="inline"><button type="submit" class="primary">Enregistrer</button><button type="button" class="btn" data-close="1">Annuler</button></div>
    </form>`;
}
async function seSetFile(f){
  if (!f || S.modal?.type!=="specedit") return;
  SE_FILE=f; const z=document.getElementById("seZone"); if (z){ z.classList.add("has"); z.innerHTML=`<img src="${URL.createObjectURL(f)}" alt="">✓ Capture`; }
  const msg=document.getElementById("seMsg"); if (msg) msg.textContent="Lecture du total…";
  try { const r=await specOcrValues(f), t=r.totals[0];
    if (t){ document.getElementById("seVal").value=t.v; document.getElementById("seMax").value=String(t.max); msg.textContent=`Lu : ${t.v}/${t.max}. Vérifie.`; }
    else msg.textContent="Total illisible : saisis-le.";
  } catch { if (msg) msg.textContent="Saisis le total."; }
}
document.addEventListener("paste", e=>{
  if (S.modal?.type!=="specedit") return;
  const img=[...(e.clipboardData?.items||[])].find(i=>i.kind==="file" && i.type.startsWith("image/")); if (!img) return;
  e.preventDefault(); const f=img.getAsFile(); seSetFile(new File([f], `capture-${Date.now()}.png`, {type:f.type||"image/png"}));
});
document.addEventListener("change", e=>{ if (e.target.id==="seFile" && e.target.files[0]) seSetFile(e.target.files[0]); });
async function specEditSubmit(){
  const M=S.modal, n=M.name, b=M.branch || document.getElementById("seBranch")?.value, err=t=>{ document.getElementById("seErr").innerHTML=`<p class="msg err">${esc(t)}</p>`; };
  if (!b) return err("Choisis la branche.");
  const raw=document.getElementById("seVal").value, max=+document.getElementById("seMax").value, cur=specOf(n,b);
  const value = raw==="" ? cur?.value : +raw;
  const items=seItems(n,b), ils=[...document.querySelectorAll(".se-il")].map(i=>({...items[+i.dataset.i], raw:i.value}));
  // autres armes de la branche : nom pris dans la liste (casse corrigée), niveau saisi à la main
  const bw=branchWeapons(b), unknown=[];
  for (const r of document.querySelectorAll(".se-x")){
    const t=r.querySelector(".se-xn").value.trim(), lv=r.querySelector(".se-xl").value; if (!t && lv==="") continue;
    const w=bw.find(x=>x.toLowerCase()===t.toLowerCase()); if (!w){ unknown.push(t||"(arme vide)"); continue; }
    if (lv!=="") ils.push({poste:w, kind:"weapon", raw:lv});
  }
  if (unknown.length) return err(`Arme inconnue dans cette branche : ${unknown.join(", ")}. Choisis-la dans la liste.`);
  const changedIl=ils.filter(x=>x.raw!=="" && +x.raw!==ilvlOf(n, x.poste, b)?.item_level);
  if (value==null) return err("Indique le total de la branche.");
  if (!(value>=0 && value<=max)) return err(`Total entre 0 et ${max}.`);
  if (changedIl.some(x=>!(+x.raw>=0 && +x.raw<=120))) return err("Niveau des objets entre 0 et 120.");
  const newTotal = raw!=="" && (!cur || +raw!==cur.value || max!==cur.max);
  // le joueur prouve sa spé par une capture ; le staff peut saisir sans
  if (newTotal && !SE_FILE && n===S.me?.player && !can("players_edit")) return err("Colle la capture de la branche (preuve du total).");
  if (!newTotal && !SE_FILE && !changedIl.length) { clearModalDraft(); S.modal=null; render(); return; }
  const btn=document.querySelector("#specEditForm button[type=submit]"); btn.disabled=true;
  try {
    if (SE_FILE){
      const blob=await shotPrepare(SE_FILE), path=`${shotSlug(n)}/${Date.now()}-${Math.random().toString(36).slice(2,8)}.webp`;
      const {error:e1}=await sb.storage.from(SHOT_BUCKET).upload(path, blob, {contentType:"image/webp"}); if (e1) throw e1;
      const {error:e2}=await sb.from("player_spec_shots").insert({player:n, path, taken_at:today(), branch:b}); if (e2){ await sb.storage.from(SHOT_BUCKET).remove([path]); throw e2; }
    }
    const rows = changedIl.length ? changedIl.map(x=>({player:n, branch:b, value, max_value:max, declared_at:today(), poste:x.poste, item_level:+x.raw}))
      : [{player:n, branch:b, value, max_value:max, declared_at:today()}];
    const {error}=await sb.from("player_specs").insert(rows); if (error) throw error;
  } catch(e){ btn.disabled=false; return err("Non enregistré : "+(e.message||e)); }
  SE_FILE=null; clearModalDraft(); S.modal=null;
  await Promise.all([loadSpecs(), loadShots()]); render();
  toast(`${BRANCHES[b]} : ${value}/${max} enregistré.`,"ok");
}

// « Ajouter une spé » : la branche choisie ouvre la spé déjà déclarée (total, niveaux) au lieu d'en refaire une
document.addEventListener("change", e=>{
  if (e.target.id!=="seBranch" || S.modal?.type!=="specedit") return;
  S.modal={...S.modal, branch:e.target.value, picked:true}; render();
  saveModalDraft();
});
document.addEventListener("click", e=>{
  if (!e.target.closest?.("[data-seaddw]")) return;
  const box=document.getElementById("seExtras"); if (!box) return;
  box.insertAdjacentHTML("beforeend", seExtraRow("", null)); box.lastElementChild.querySelector("input").focus();
});
