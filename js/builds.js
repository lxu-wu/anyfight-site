// ANY FIGHT — Catalogue d'équipement, builds (arme + nom, tags de compo), sorts du jeu, stuff porté
// Scripts classiques chargés dans l'ordre par index.html : ils partagent la même portée globale.

/* ============ équipement du jeu ============ */
const BSLOTS = [["weapon","Arme"],["offhand","Main gauche"],["head","Tête"],["chest","Torse"],["shoes","Bottes"],["cape","Cape"],["bag","Sac"],["mount","Monture"],["potion","Potion"],["food","Nourriture"]];
const BSLOT_LABEL = Object.fromEntries(BSLOTS);
const ITEM_KIND = { "1h":"une main", "2h":"deux mains", plate:"plaque", leather:"cuir", cloth:"tissu", battle:"monture de bataille" };
// icônes servies par le site (icons/, liste dans js/icons.js) ; à défaut, le service de rendu d'Albion
const remoteIcon = (icon, size=64) => `https://render.albiononline.com/v1/item/${encodeURIComponent(icon)}.png?size=${size}`;
const itemIcon = (it, size=64) => typeof LOCAL_ICONS!=="undefined" && LOCAL_ICONS.has(it.icon) ? `icons/${encodeURIComponent(it.icon)}.png` : remoteIcon(it.icon, size);
// Catalogue des objets : gardé dans le navigateur (il ne change qu'aux mises à jour du jeu), revérifié derrière à chaque ouverture
let ITEMS_P=null;
const ITEMS_KEY="af-items-v1";
const itemsSig = rows => rows.length+":"+JSON.stringify(rows).length;
function loadItems(){ return ITEMS_P ||= loadItemsNow(); }
async function loadItemsNow(){
  let cached=null; try { cached=JSON.parse(localStorage.getItem(ITEMS_KEY)||"null"); } catch {}
  if (cached?.rows?.length){ setItems(cached.rows); refreshItems(cached.sig); return; }
  const {data,error}=await sb.from("items").select("*");
  if (error){ console.warn("catalogue d'équipement indisponible :", error.message); S.items=new Map(); S.itemLabels=new Map(); return; }
  const sig=itemsSig(data); setItems(data); try { localStorage.setItem(ITEMS_KEY, JSON.stringify({sig, rows:data})); } catch {}
}
async function refreshItems(sig){
  const {data,error}=await sb.from("items").select("*"); if (error || !data?.length) return;
  const s=itemsSig(data); if (s===sig) return;
  setItems(data); try { localStorage.setItem(ITEMS_KEY, JSON.stringify({sig:s, rows:data})); } catch {}
  if (typeof catalogFromItems==="function") catalogFromItems(); render();
}
function setItems(data){
  S.items=new Map(data.map(r=>[r.id,r]));
  const lab=new Map();
  for (const r of data){
    let l = r.name_fr + ((r.slot==="potion"||r.slot==="food") ? ` (T${r.tiers[0]})` : r.kind==="battle" ? " (bataille)" : "");
    const k=r.slot+"|"+l.toLowerCase(); if (lab.has(k)) l+=` · ${r.id}`;
    lab.set(r.slot+"|"+l.toLowerCase(), r.id); r.label=l;
  }
  S.itemLabels=lab;
}
const itemOf = id => S.items.get(id);
const itemTitle = it => it ? `${it.name_fr}${it.kind?` · ${ITEM_KIND[it.kind]||it.kind}`:""}${it.name_en?` · ${it.name_en}`:""}` : "";
// ench > 0 : image de l'objet enchanté (nourriture, potion : T8_…@2), servie par le site (icons/)
const enchIcon = (it, n, size) => typeof LOCAL_ICONS!=="undefined" && LOCAL_ICONS.has(`${it.icon}@${n}`) ? `icons/${it.icon}@${n}.png` : remoteIcon(`${it.icon}@${n}`, Math.max(64, size*2));
const itemImg = (id, size=56, cls="", ench=0) => { const it=itemOf(id); return it ? `<img class="iimg ${cls}" src="${+ench>0 ? enchIcon(it, +ench, size) : itemIcon(it, size)}" alt="" title="${esc(itemTitle(it))}" loading="lazy" width="${size}" height="${size}" data-onerr="retry">` : ""; };
// Le serveur d'images du jeu est lent la première fois qu'une image est demandée : un nouvel essai avant d'abandonner
function itemImgRetry(img){
  const local=img.getAttribute("src").match(/^icons\/(.+)\.png$/); if (local){ img.src=remoteIcon(decodeURIComponent(local[1])); return; }
  if (img.dataset.retry){ img.style.visibility="hidden"; return; } img.dataset.retry="1"; setTimeout(()=>{ img.src=img.src+"&retry=1"; }, 2500); }

/* ============ sorts du jeu (js/spells.js, tiré des fichiers du jeu) ============ */
const SPELL_GROUPS = { q:"Q", w:"W", e:"E", a:"Actif", p:"Passif" };
// sorts du jeu (js/spells.js, 200 Ko) : chargés seulement quand un sort doit s'afficher, puis l'écran se redessine
let SPELLS_P=null;
function needSpells(){
  if (typeof SPELLS!=="undefined" || SPELLS_P) return;
  SPELLS_P=new Promise(ok=>{ const s=document.createElement("script"); s.src="js/spells.js"; s.onload=()=>{ ok(); RC=null; render(); if (typeof IPICK!=="undefined" && IPICK) ipickDraw(); }; s.onerror=()=>{ SPELLS_P=null; ok(); }; document.head.append(s); });
}
const spellsOfItem = id => { if (typeof ITEM_SPELLS==="undefined"){ needSpells(); return {}; } return ITEM_SPELLS[id] || {}; };
const spellName = id => { if (typeof SPELLS==="undefined"){ needSpells(); return id; } return SPELLS[id]?.[0] || id; };
// icônes servies par le site (icons/spells, liste dans js/spellicons.js) ; à défaut, le service de rendu d'Albion
const spellSrc = (id, size) => typeof LOCAL_SPELLS!=="undefined" && LOCAL_SPELLS.has(id) ? `icons/spells/${encodeURIComponent(id)}.png` : `https://render.albiononline.com/v1/spell/${encodeURIComponent(id)}.png?size=${size*2}`;
const spellImg = (id, size=22) => id && (typeof SPELLS!=="undefined" || (needSpells(), false)) && SPELLS[id] ? `<img class="spimg" src="${spellSrc(id, size)}" width="${size}" height="${size}" alt="" title="${esc(SPELLS[id][0]+(SPELLS[id][2]?" — "+SPELLS[id][2]:""))}" data-onerr="retry">` : "";
// sorts choisis d'un emplacement, dans l'ordre Q W E / actif, passif (ancien format : texte libre)
const chosenSpells = sl => sl?.spells && typeof sl.spells==="object" ? ["q","w","e","a","p"].map(k=>sl.spells[k]).filter(Boolean) : [];
// sorts de la rechange (swap), rangés à part
const chosenSwapSpells = sl => sl?.swapSpells && typeof sl.swapSpells==="object" ? ["q","w","e","a","p"].map(k=>sl.swapSpells[k]).filter(Boolean) : [];

/* ============ builds ============ */
// Un build = une arme (poste) + un nom (libellé, ex. « BR cuir »), une catégorie, son stuff. Plusieurs builds par arme.
// Tous au même niveau : une place de compo pointe vers un build précis (slot.build). La compo est un tag :
// automatique (compos qui l'utilisent) et/ou mis à la main (b.tags), pour filtrer les builds.
const sameTxt = (a, b) => String(a||"").trim().toLowerCase()===String(b||"").trim().toLowerCase();
function normBuild(r){
  const w=posteOf(r.poste), slots=r.slots && typeof r.slots==="object" ? JSON.parse(JSON.stringify(r.slots)) : {};
  if (w && w.kind!=="battle") slots.weapon={...(slots.weapon||{}), items:[w.id, ...((slots.weapon?.items||[]).filter(x=>x!==w.id))].slice(0,2)};
  if (w?.kind==="battle") slots.mount={items:[w.id]};
  const label = r.name==="Standard" ? "" : (r.name||"");
  return {...r, poste:w?.name||r.poste, label, name: label||"Standard", category: r.category || w?.category || "autre", slots, tags: Array.isArray(r.tags) ? r.tags.map(String) : []};
}
async function loadBuilds(){
  if (typeof CATALOG_P!=="undefined" && CATALOG_P) await CATALOG_P.catch(()=>{});
  const {data,error}=await sb.from("builds").select("*").order("position").order("id");
  if (error){ console.warn("builds indisponibles :", error.message); S.builds=[]; return; }
  S.builds=data.map(normBuild);
}
// ancien système (place sans build choisi, base pas encore migrée) : même arme + même libellé, celui de la compo d'abord
function buildFor(compoId, poste, label){
  const list=(S.builds||[]).filter(b=>sameTxt(b.poste, poste) && sameTxt(b.label, label));
  return list.find(b=>compoId && b.compo_id===compoId) || list.find(b=>!b.compo_id) || null;
}
// index des builds par identifiant (refait quand la liste est rechargée)
let BYID={arr:null, map:null};
function buildById(id){
  if (id==null) return null;
  if (BYID.arr!==S.builds){ BYID={arr:S.builds, map:new Map((S.builds||[]).map(b=>[b.id, b]))}; }
  return BYID.map.get(+id) || null;
}
// build d'une place de compo : celui choisi pour la place
function slotBuild(s, compoId){
  if (!s?.poste) return null;
  if (s.build!==undefined) return buildById(s.build);
  return buildFor(compoId||null, s.poste, s.label);
}
// compos qui utilisent chaque build (id du build -> compos), recalculé seulement quand une compo ou les builds changent
let USES={key:null, map:null};
function buildUses(){
  const key=[S.builds, ...(S.compos||[]).map(c=>c.parties)];
  if (USES.key && USES.key.length===key.length && USES.key.every((x,i)=>x===key[i])) return USES.map;
  const map=new Map();
  for (const c of S.compos||[]) for (const p of c.parties||[]) for (const s of (p.slots||[]).flatMap(slotVars)){ const b=slotBuild(s, c.id); if (b) (map.get(b.id)||map.set(b.id,new Set()).get(b.id)).add(c.id); }
  USES={key, map}; return map;
}
// compos d'un build : automatiques (une place l'utilise) + à la main (tags)
function buildTags(b){
  const auto=[...(buildUses().get(b.id)||[])];
  return {auto, manual:(b.tags||[]).filter(t=>!auto.includes(t)), all:[...new Set([...auto, ...(b.tags||[])])]};
}
const compoName = id => (S.compos||[]).find(c=>c.id===id)?.name || null;
const buildsFor = poste => (S.builds||[]).filter(b=>sameTxt(b.poste, poste) || sameTxt(basePoste(b.poste), basePoste(poste)));
const canEditBuilds = () => can("builds_edit") || can("compos_edit");
const buildTitle = b => b.label || b.poste;
// nom affiché d'une place de compo : nom actuel de son build (renommé depuis ?), sinon celui copié à la création, sinon l'arme
// nom d'une place de call : nom du build, sinon l'arme ; deux options (pas encore fixée par le caller) : « Galatine / Croc »
const actSlotName = s => { const one=v=>{ const b=v.build!=null ? buildById(v.build) : null; return (b ? b.label : v.label) || v.poste; }; return activeVars(s).map(one).join(" / ") || s?.poste || "–"; };

/* ---------- carte d'un build (compo et onglet Builds) ---------- */
const GEAR = [["weapon","Arme"],["head","Tête"],["chest","Torse"],["shoes","Bottes"],["offhand","Main gauche"],["cape","Cape"],["food","Nourriture"],["potion","Potion"]];
const NO_SWAP = new Set(["food","potion"]);
// cape : son passif est fixé par le jeu, rien à choisir
const NO_SPELL_CHOICE = new Set(["cape","food","potion"]);
// nourriture et potions : un objet par tier (T8_…), l'enchantement (.0 à .3) se choisit à part -> « 8.2 »
const ENCH_SLOTS = new Set(["food","potion"]);
const tierOf = id => +(String(id||"").match(/^T(\d)_/)||[])[1] || itemOf(id)?.tiers?.[0] || 0;
const levelOf = (k, sl, id) => ENCH_SLOTS.has(k) && id && tierOf(id) ? `${tierOf(id)}.${+sl?.ench||0}` : "";
const encBadge = (k, sl, id) => { const l=levelOf(k, sl, id); return l ? `<span class="genc">${l}</span>` : ""; };
// swap à une main sur une arme à deux mains : la main gauche ne sert qu'au swap (offhand.items = ["", objet])
const swapOneHand = b => { const s=(b?.slots?.weapon?.items||[])[1], it=s && itemOf(s); return it && it.kind!=="2h" ? s : null; };
// ref : "b:<id>" (build de l'onglet Builds) ou "p:<partie-place>" (place de la compo ouverte)
function gearCol(ref, b, poste, k, l, edit){
  const w=posteOf(poste), sl=b?.slots?.[k]||{}, id = k==="weapon" ? w?.id : sl.items?.[0], swap = k==="weapon" ? (b?.slots?.weapon?.items||[])[1] : sl.items?.[1];
  if (k==="offhand" && w?.kind==="2h"){
    const osw=sl.items?.[1], it=osw && itemOf(osw);
    if (!swapOneHand(b) && !it) return `<div class="gcol"><span class="gcell off" title="Arme à deux mains : pas de main gauche"></span></div>`;
    return `<div class="gcol"><span class="gcell off" title="Arme à deux mains : main gauche seulement pour le swap à une main">${!edit&&it?`<span class="gsw">${itemImg(osw,20)}</span>`:""}</span>
      ${edit ? (it ? `<button type="button" class="gsw" data-bg="${ref}|offhand|1" title="Main gauche du swap : ${esc(it.label||it.name_fr||"")} · cliquer pour la changer ou la retirer">${itemImg(osw,20)}</button>`
        : `<button type="button" class="gadd" data-bg="${ref}|offhand|1" title="Main gauche du swap">+</button>`) : ""}</div>`;
  }
  const sp=chosenSpells(sl), lv=levelOf(k, sl, id), tip=[`${l}${id?` : ${itemOf(id)?.label||""}${lv?` ${lv}`:""}`:""}`, ...sp.map(spellName), swap?`rechange : ${itemOf(swap)?.label||""}${chosenSwapSpells(sl).length?` (${chosenSwapSpells(sl).map(spellName).join(", ")})`:""}`:""].filter(Boolean).join("\n");
  // l'objet et sa rechange dans le coin en bas à droite ; les sorts sont au survol et dans la vue en grand
  const inner = `${id && itemOf(id) ? itemImg(id, 40, "", ENCH_SLOTS.has(k)?sl.ench:0)+encBadge(k, sl, id) : `<span class="gempty">${esc(l)}</span>`}
    ${!edit && swap && itemOf(swap)?`<span class="gsw">${itemImg(swap,20)}</span>`:""}`;
  return `<div class="gcol">
    ${edit?`<button type="button" class="gcell${id?"":" empty"}" data-bg="${ref}|${k}|0" title="${esc(tip)}">${inner}</button>`:`<span class="gcell${id?"":" empty"}" title="${esc(tip)}">${inner}</span>`}
    ${edit && swap && itemOf(swap) ? `<button type="button" class="gsw" data-bg="${ref}|${k}|1" title="Rechange : ${esc(itemOf(swap).label||itemOf(swap).name_fr||"")} · cliquer pour changer ou retirer le swap">${itemImg(swap,20)}</button>`
      : edit && !NO_SWAP.has(k) && id ? `<button type="button" class="gadd" data-bg="${ref}|${k}|1" title="Ajouter une rechange (${esc(l)})">+</button>` : ""}
  </div>`;
}
function gearRow(ref, b, poste, edit){
  const w=posteOf(poste);
  if (w?.kind==="battle") return `<div class="pc-gear">${gearColMount(w)}</div>`;
  return `<div class="pc-gear">${GEAR.map(([k,l])=>gearCol(ref, b, poste, k, l, edit)).join("")}</div>`;
}
const gearColMount = w => `<div class="gcol"><span class="gcell" title="${esc(w.name)}">${itemImg(w.id, 40)}</span></div>`;
const catSelect = (attr, cur) => `<select class="pc-cat" ${attr} aria-label="Catégorie">${PCAT_ORDER.map(k=>`<option value="${k}"${k===cur?" selected":""}>${PCAT[k].label}</option>`).join("")}</select>`;

/* ---------- vue en grand d'un build (pour les joueurs) ---------- */
// grille comme l'inventaire du jeu : sac, tête, cape / arme, torse, main gauche / potion, bottes, nourriture
const BIG_GRID = [["bag","Sac"],["head","Tête"],["cape","Cape"],["weapon","Arme"],["chest","Torse"],["offhand","Main gauche"],["potion","Potion"],["shoes","Bottes"],["food","Nourriture"]];
function bigCell(b, k, l){
  const w=posteOf(b.poste), sl=b.slots?.[k]||{}, id=k==="weapon" ? w?.id : sl.items?.[0], swap=k==="weapon" ? (b.slots?.weapon?.items||[])[1] : sl.items?.[1];
  if (k==="offhand" && w?.kind==="2h") return swap && itemOf(swap) ? `<div class="bigcell off" title="Main gauche du swap : ${esc(itemOf(swap).label||"")}">×<span class="bigsw">${itemImg(swap,38)}</span></div>` : `<div class="bigcell off" title="Arme à deux mains : pas de main gauche">×</div>`;
  if (!id || !itemOf(id)) return `<div class="bigcell empty"><span>${esc(l)}</span></div>`;
  const sp=chosenSpells(sl);
  return `<div class="bigcell" title="${esc(itemOf(id).label)}">${itemImg(id, 84, "", ENCH_SLOTS.has(k)?sl.ench:0)}${encBadge(k, sl, id)}
    ${sp.length?`<span class="bigsp">${sp.map(x=>spellImg(x,26)).join("")}</span>`:""}
    ${swap&&itemOf(swap)?`<span class="bigsw">${itemImg(swap,38)}</span>`:""}</div>`;
}
function bigList(b){
  const w=posteOf(b.poste);
  return GEAR.concat([["bag","Sac"]]).map(([k,l])=>{
    const sl=b.slots?.[k]||{}, id=k==="weapon" ? w?.id : sl.items?.[0], swap=k==="weapon" ? (b.slots?.weapon?.items||[])[1] : sl.items?.[1];
    if (!id && swap && itemOf(swap)) return `<div class="bigrow">${itemImg(swap, 44)}<div><b>${esc(itemOf(swap).name_fr)}</b> <span class="hint">main gauche du swap</span></div></div>`;
    if (!id || !itemOf(id)) return "";
    const sp=chosenSpells(sl);
    const lv=levelOf(k, sl, id); void l;
    return `<div class="bigrow">${itemImg(id, 44, "", ENCH_SLOTS.has(k)?sl.ench:0)}<div><b>${esc(itemOf(id).name_fr)}</b>${lv?` <span class="tag">${lv}</span>`:""}
      ${sp.length?`<div class="bigspl">${sp.map(x=>`<span>${spellImg(x,22)}${esc(spellName(x))}</span>`).join("")}</div>`:""}
      ${swap&&itemOf(swap)?`<div class="hint">rechange : ${itemImg(swap,20)} ${esc(itemOf(swap).name_fr)}</div>${chosenSwapSpells(sl).length?`<div class="bigspl swapspl">${chosenSwapSpells(sl).map(x=>`<span>${spellImg(x,22)}${esc(spellName(x))}</span>`).join("")}</div>`:""}`:""}</div></div>`;
  }).join("");
}
function buildBigBody(){
  const M=S.modal, b=(S.builds||[]).find(x=>x.id===M.id);
  // place à deux options : un onglet par build
  const pair=(M.pair||[]).map(buildById).filter(Boolean);
  const tabs=pair.length>1 ? `<nav class="pptabs bigtabs" role="tablist" aria-label="Builds possibles pour cette place">${pair.map(x=>`<button type="button" role="tab" data-bbig="${x.id}" data-bpair="${pair.map(y=>y.id).join(",")}" aria-selected="${x.id===M.id}">${posteIcon(x.poste, 22)} ${esc(x.label||x.poste)}</button>`).join('<span class="hint">ou</span>')}</nav><p class="hint">Place à deux builds : le caller choisit lequel tu joues.</p>` : "";
  if (!b) return `<h2>Build introuvable</h2><p class="hint">Il a peut-être été supprimé.</p><div class="inline"><button type="button" class="btn" data-close="1">Fermer</button></div>`;
  const w=posteOf(b.poste), tg=buildTags(b).all.map(compoName).filter(Boolean);
  return `<div class="bighead">${posteIcon(b.poste, 48)}<div><h2 title="Arme">${esc(w?.name||b.poste)}${b.label?` <span class="pc-build big" title="Nom du build">🛠 ${esc(b.label)}</span>`:""}</h2>
      <span class="hint"><span class="pchip" style="--c:${PCAT[b.category]?.color||PCAT.autre.color}">${esc(PCAT[b.category]?.label||"")}</span> ${tg.length?`Compo${tg.length>1?"s":""} : ${tg.map(esc).join(", ")}`:"Aucune compo"}${w?.en?` · ${esc(w.en)}`:""}</span></div>
      <button type="button" class="btn" data-close="1" aria-label="Fermer">✕</button></div>
    ${tabs}
    <div class="biglayout">${w?.kind==="battle" ? `<div class="biggrid one"><div class="bigcell">${itemImg(w.id, 84)}</div></div>` : `<div class="biggrid">${BIG_GRID.map(([k,l])=>bigCell(b,k,l)).join("")}</div>`}
      <div class="biglist">${bigList(b) || '<p class="hint">Stuff pas encore rempli.</p>'}</div></div>
    ${b.notes?`<p class="bnotes">${esc(b.notes)}</p>`:""}
    <div class="inline bigfoot"><button type="button" class="btn" data-bcopy="${b.id}">🔗 Copier le lien du build</button></div>`;
}
const openBuildBig = (id, pair) => { const p=String(pair||"").split(",").map(Number).filter(Boolean); S.modal={type:"buildbig", id:+id, ...(p.length>1?{pair:p}:{})}; render(); };

/* ---------- onglet Builds ---------- */
function buildCardTab(b, ro){
  const can_=!ro && canEditBuilds(), edit=can_ && S.bEditId===b.id, ref=`b:${b.id}`, tg=buildTags(b);
  return `<div class="pcard bcardx${edit?" edit":""}" style="--c:${PCAT[b.category]?.color||PCAT.autre.color}">
    <div class="pc-top">
      <button type="button" class="pc-w" data-bbig="${b.id}" title="Voir le build en grand">${posteIcon(b.poste, 40)}</button>
      <div class="pc-name">
        ${b.label && !edit ? `<span class="pc-build pc-btitle" title="Build · arme : ${esc(posteOf(b.poste)?.name||b.poste)}">🛠 ${esc(b.label)}</span>` : `<b title="Arme">${esc(posteOf(b.poste)?.name||b.poste)}</b>`}
        ${edit?`<input class="pc-lab" data-blab="${b.id}" value="${esc(b.label)}" placeholder="nom du build (ex. BR cuir)" maxlength="30" aria-label="Nom du build">`:""}
        ${edit?catSelect(`data-bcatset="${ref}"`, b.category):`<span class="pc-cat-ro">${esc(PCAT[b.category]?.label||"")}</span>`}
      </div>
      ${can_?`<span class="pc-act"><button type="button" class="mini" data-bbig="${b.id}">Voir en grand</button>${edit?`<button type="button" class="mini primary" data-bedit="">Terminer</button>`:`<button type="button" class="mini" data-bedit="${b.id}">Modifier</button>`}${moreMenu([`<button type="button" data-bdup="${b.id}">Dupliquer</button>`, `<button type="button" class="danger-link" data-bdel="${b.id}">Supprimer</button>`])}</span>`:""}
    </div>
    <div class="btags">${buildTagsHtml(b, tg, edit)}</div>
    ${gearRow(ref, b, b.poste, edit)}
    ${edit?`<input class="pc-note" data-bnoteset="${ref}" value="${esc(b.notes||"")}" placeholder="Note (ex. prends invis, bottes swap…)" maxlength="200" aria-label="Note du build">`:(b.notes?`<p class="pc-note-ro">${esc(b.notes)}</p>`:"")}
    ${!can("players_view")?"":`<div class="bplayers"><button type="button" class="btn bplbtn" data-bplayers="${b.id}" aria-expanded="${!!S.bshow?.[b.id]}">👥 ${S.bshow?.[b.id]?"Masquer":"Voir"} les joueurs avec cette arme et leur stuff</button>${S.bshow?.[b.id]?buildPlayers(b):""}</div>`}
  </div>`;
}
// tags de compo d'un build : automatiques (utilisé dans la compo) et à la main (retirables, ajout par menu)
function buildTagsHtml(b, tg, edit){
  const chip=(id, manual)=>`<span class="tag btag${manual?" man":""}" title="${manual?"Ajouté à la main":"Une place de cette compo utilise ce build"}">${esc(compoName(id)||"compo supprimée")}${edit&&manual?` <button type="button" class="linkbtn" data-btagdel="${b.id}|${esc(id)}" aria-label="Retirer">✕</button>`:""}</span>`;
  const free=(S.compos||[]).filter(c=>!c.archived && !tg.all.includes(c.id));
  return `${tg.auto.map(id=>chip(id,false)).join("")}${tg.manual.map(id=>chip(id,true)).join("")}${!tg.all.length?`<span class="hint">Aucune compo</span>`:""}
    ${edit&&free.length?`<select class="pc-cat btagadd" data-btagadd="${b.id}" aria-label="Ajouter une compo"><option value="">＋ compo…</option>${free.map(c=>`<option value="${esc(c.id)}">${esc(c.name)}</option>`).join("")}</select>`:""}`;
}
// filtre de recherche commun (onglet Builds, menu de la compo) : arme (anglais / français), libellé, catégorie
const buildFold = b => fold(`${b.poste} ${posteOf(b.poste)?.en||""} ${b.label} ${PCAT[b.category]?.label||""}`);
function renderBuilds(ro){
  if (!S.items.size) return `<div class="card"><p>Catalogue d'équipement absent.</p><p class="hint">Le catalogue se charge depuis la table items.</p></div>`;
  const q=fold(S.bq||"").trim(), cat=S.bcat||"", fc=S.bcompo||"";
  const inCompo=b=>{ const all=buildTags(b).all; return fc==="none" ? !all.length : all.includes(fc); };
  const list=(S.builds||[]).filter(b=>(!cat || b.category===cat) && (!q || buildFold(b).includes(q)) && (!fc || inCompo(b)))
    .sort((a,b)=>PCAT_ORDER.indexOf(a.category)-PCAT_ORDER.indexOf(b.category) || a.poste.localeCompare(b.poste) || a.label.localeCompare(b.label));
  let h=`<div class="toolbar">
      <input class="search" id="bq" type="search" placeholder="Chercher une arme, un libellé, un poste…" value="${esc(S.bq||"")}" aria-label="Chercher un build">
      <div class="chipset">${[["","Tous"],...PCAT_ORDER.map(c=>[c,PCAT[c].label])].map(([k,l])=>`<button type="button" data-bcat="${k}" aria-pressed="${cat===k}">${esc(l)}</button>`).join("")}</div>
      <label class="sortsel">Compo <select id="bCompoFilter"><option value="">Toutes</option><option value="none"${fc==="none"?" selected":""}>Sans compo</option>${(S.compos||[]).filter(c=>!c.archived).map(c=>`<option value="${esc(c.id)}"${fc===c.id?" selected":""}>${esc(c.name)}</option>`).join("")}</select></label>
      ${!ro && canEditBuilds()?`<span class="tb-end"><button type="button" class="primary" data-bnew="1">Nouveau build</button></span>`:""}
    </div>`;
  h+= list.length ? `<div class="bgrid">${list.map(b=>buildCardTab(b, ro)).join("")}</div>`
    : `<p class="hint">${(S.builds||[]).length?"Aucun build ne correspond.":"Aucun build pour l'instant."}${!ro && canEditBuilds()?" « Nouveau build » : choisis l'arme, puis remplis le stuff.":""}</p>`;
  return h;
}
// Fiche d'un poste en bulle (page joueur) et carte « Ta place » : lecture seule
function buildCard(b){ return buildCardTab({...b}); }
function buildSlotView(b, k){
  const s=b.slots?.[k]||{}, ids=(s.items||[]).filter(id=>itemOf(id));
  if (!ids.length) return "";
  const main=itemOf(ids[0]), sp=chosenSpells(s);
  return `<div class="bslot">
    <div class="bmain">${itemImg(ids[0],56,"",ENCH_SLOTS.has(k)?s.ench:0)}<b>${esc(main.label||main.name_fr)}</b>${levelOf(k, s, ids[0])?` <span class="tag">${levelOf(k, s, ids[0])}</span>`:""}</div>
    ${sp.length?`<div class="bspl">${sp.map(x=>`<span class="bsp1">${spellImg(x,20)}<span>${esc(spellName(x))}</span></span>`).join("")}</div>`:(typeof s.spells==="string"&&s.spells?`<div class="bsp">${esc(s.spells)}</div>`:"")}
    ${ids.length>1?`<div class="balts"><span class="hint">rechange</span> ${ids.slice(1).map(id=>`<span class="balt">${itemImg(id,32)}<span>${esc(itemOf(id).label)}</span></span>`).join("")}</div>`:""}
  </div>`;
}
// anciens noms, gardés pour les appels restants (l'ancienne fenêtre de saisie n'existe plus)
function buildBody(){ return ""; } async function buildSubmit(){} function buildPick(){}

/* ---------- enregistrement ---------- */
async function saveBuild(b){
  const row={poste:b.poste, name:b.label||"", category:b.category, tags:b.tags||[], slots:b.slots, notes:b.notes||"", ip_min:b.ip_min??null};
  if (b.id){ const {error}=await sb.from("builds").update(row).eq("id", b.id); if (error){ toast("Build non enregistré : "+error.message); await loadBuilds(); render(); return null; } return b.id; }
  const {data,error}=await sb.from("builds").insert({...row, position:(S.builds||[]).length}).select("id").single();
  if (error){ toast("Build non créé : "+(/tags/.test(error.message)?"la base n'est pas encore à jour (SQL à lancer).":error.message)); return null; }
  return data.id;
}
// Modifier le build d'une place de compo : le build de la place, partout où il est utilisé (plus de question).
// Place sans build : un build est créé pour cette arme et la place pointe dessus.
async function editBuildOf(ref, fn){
  if (ref.startsWith("b:")){
    const b=S.builds.find(x=>x.id===+ref.slice(2)); if (!b) return;
    const nb=JSON.parse(JSON.stringify(b)); fn(nb); Object.assign(b, normBuild({...nb, name:nb.label||""})); render(); await saveBuild(b); return;
  }
  const c=currentCompo(), {pi, si, slot:s}=slotAt(c, ref.slice(2)); if (!c || !s) return;
  const b=slotBuild(s, c.id);
  if (b) return editBuildOf(`b:${b.id}`, fn);
  const nb={poste:s.poste, label:"", category:s.cat || posteOf(s.poste)?.category || "autre", slots:{}, notes:"", tags:[]};
  fn(nb);
  const id=await saveBuild(normBuild({...nb, name:nb.label||""})); if (!id) return;
  await loadBuilds();
  const parties=cloneParties(c); slotIn(parties, pi, si, ref.endsWith("-a")).build=id; await saveCompo(c,{parties});
  if (IPICK) ipickDraw();
  toast(`Build ${s.poste} créé pour cette place : donne-lui un nom.`, "ok");
}
// Place de compo : choisir un autre build de l'arme, en créer un, ou dupliquer le sien (variante)
async function setSlotBuild(pk, v){
  const c=currentCompo(), {pi, si, slot:s}=slotAt(c, pk); if (!c || !s) return;
  let id = v==="" ? null : +v;
  if (v==="new" || v==="dup"){
    const cur=slotBuild(s, c.id);
    const base = v==="dup" && cur ? {...JSON.parse(JSON.stringify(cur)), id:null, label:(cur.label||cur.poste)+" (copie)"} : {poste:s.poste, label:"", category:s.cat || posteOf(s.poste)?.category || "autre", slots:{}, notes:"", tags:[]};
    id=await saveBuild(normBuild({...base, name:base.label||""})); if (!id) { render(); return; }
    await loadBuilds();
  }
  const parties=cloneParties(c); slotIn(parties, pi, si, String(pk).endsWith("-a")).build=id; await saveCompo(c,{parties});
  if (v==="new" || v==="dup"){ toast(v==="dup" ? "Copie créée pour cette place : renomme-la et modifie son stuff." : "Nouveau build : donne-lui un nom et remplis le stuff.", "ok"); document.querySelector(`[data-blab="${id}"]`)?.focus(); }
}

/* ---------- fenêtre de choix d'un objet et de ses sorts ---------- */
let IPICK=null;   // {ref, slot, idx, fam, q, focus}
const ARMOR_KIND = [["plate","Plaque"],["leather","Cuir"],["cloth","Tissu"]];
const famOf = p => p.kind==="battle" ? "bm" : (weaponFamily(p.id)||"autre");
const FAM_LABEL = f => f==="bm" ? "Battlemount" : f==="autre" ? "Autres" : (BRANCHES[f]||f);
const posteFold = p => fold(p.name+" "+(p.en||""));
// build et emplacement visés par la fenêtre
function ipickTarget(){
  const P=IPICK; if (!P) return {};
  if (P.ref==="new") return {poste:null, b:null};
  if (P.ref.startsWith("b:")){ const b=S.builds.find(x=>x.id===+P.ref.slice(2)); return {poste:b?.poste, b}; }
  const c=currentCompo(), {slot:s}=slotAt(c, P.ref.slice(2)); return {poste:s?.poste, b:s?slotBuild(s, c.id):null, place:s};
}
function ipickList(){
  const P=IPICK, q=fold(P.q).trim();
  if (P.slot==="weapon" && P.idx===0) return S.postes.filter(p=>(q ? posteFold(p).includes(q) : (!P.fam || famOf(p)===P.fam))).map(p=>({id:p.id, name:p.name, sub:p.en, icon:posteIcon(p.name, 48), badge:p.kind==="2h"?"2H":""}));
  return [...S.items.values()].filter(it=>it.slot===P.slot && !/_BP$/.test(it.id) && (!ENCH_SLOTS.has(P.slot) || tierOf(it.id)>=6) && (q ? fold(it.name_fr+" "+(it.name_en||"")).includes(q) : (!P.fam || (P.slot==="weapon" ? weaponFamily(it.id)===P.fam : it.kind===P.fam))))
    .sort((a,b)=>(a.tiers?.[0]||0)-(b.tiers?.[0]||0) || a.label.localeCompare(b.label))
    .map(it=>({id:it.id, name:it.name_fr, sub:it.name_en||"", icon:itemImg(it.id, 48), badge:it.kind==="2h"?"2H":(it.slot==="potion"||it.slot==="food")?`T${it.tiers?.[0]||""}`:""}));
}
function ipickFams(){
  const P=IPICK;
  if (P.slot==="weapon") return [...new Set(S.postes.filter(p=>P.idx===0||p.kind!=="battle").map(famOf))].sort((a,b)=>(a==="bm")-(b==="bm") || FAM_LABEL(a).localeCompare(FAM_LABEL(b))).map(f=>[f, FAM_LABEL(f)]);
  if (["head","chest","shoes"].includes(P.slot)) return ARMOR_KIND;
  return [];
}
// sorts de l'objet en place : un choix par groupe (Q, W, E / actif, passif)
function ipickEnch(){
  const P=IPICK, {b}=ipickTarget(); if (P.idx!==0 || !ENCH_SLOTS.has(P.slot)) return "";
  const sl=b?.slots?.[P.slot], id=sl?.items?.[0], it=itemOf(id); if (!it || !(it.max_ench>0)) return "";
  const t=tierOf(id), cur=+sl.ench||0;
  return `<div class="ipick-cur">${itemImg(id, 48, "", cur)}<div><b>${esc(it.name_fr)}</b><span class="hint">${esc(it.name_en||"")}</span></div></div>
    <div class="spg"><span class="spg-h" title="Tier.enchantement">Niveau</span><div class="spg-l enchl">${Array.from({length:it.max_ench+1},(_,n)=>`<button type="button" class="spbtn ench" data-encset="${n}" aria-pressed="${cur===n}">${itemImg(id, 40, "", n)}<b>${t}.${n}</b></button>`).join("")}</div></div>`;
}
function ipickSpells(){
  if (ENCH_SLOTS.has(IPICK?.slot)) return "";
  const P=IPICK, {poste, b}=ipickTarget(); if (NO_SPELL_CHOICE.has(P.slot)) return "";
  const sl=b?.slots?.[P.slot];
  const id = P.idx===1 ? sl?.items?.[1] : P.slot==="weapon" ? posteOf(poste||"")?.id : sl?.items?.[0];
  const groups=spellsOfItem(id); if (!id || !Object.keys(groups).length) return "";
  const cur=(P.idx===1 ? sl?.swapSpells : sl?.spells) || {};
  return `<div class="ipick-cur">${itemImg(id, 48)}<div><b>${esc(itemOf(id)?.name_fr||"")}</b><span class="hint">${esc(itemOf(id)?.name_en||"")}</span></div></div>
    <div class="spgroups">${["q","w","e","a","p"].filter(g=>groups[g]).map(g=>`<div class="spg"><span class="spg-h">${SPELL_GROUPS[g]}</span><div class="spg-l">${groups[g].map(x=>`<button type="button" class="spbtn" data-spset="${g}|${esc(x)}" aria-pressed="${cur[g]===x}" title="${esc(SPELLS[x][0]+(SPELLS[x][2]?" — "+SPELLS[x][2]:""))}">${spellImg(x,34)}<span>${esc(SPELLS[x][0])}</span></button>`).join("")}</div></div>`).join("")}</div>`;
}
function ipickDraw(){
  let el=document.getElementById("ipick");
  if (!IPICK){ el?.remove(); return; }
  if (!el){ el=document.createElement("div"); el.id="ipick"; el.className="ipick-bg"; document.body.appendChild(el); }
  // nourriture / potion choisie : seulement le choix du niveau ; un clic sur un niveau valide et ferme
  if (IPICK.step==="ench"){
    const ench=ipickEnch(), what=IPICK.slot==="food"?"la nourriture":"la potion";
    if (ench){
      el.innerHTML=`<div class="ipick ipick-ench" role="dialog" aria-modal="true" aria-label="Niveau">
        <div class="ipick-h"><h3>${IPICK.slot==="food"?"Nourriture":"Potion"} · niveau</h3><button type="button" class="btn" data-ipick="close" aria-label="Fermer">✕</button></div>
        ${ench}
        <button type="button" class="linkbtn" data-ipickstep="list">Changer ${what}</button></div>`;
      return;
    }
    IPICK.step="list";
  }
  const P=IPICK, fams=ipickFams(), list=ipickList(), spells=ipickSpells();
  const title = P.ref==="new" ? "Nouveau build : choisis l'arme" : `${P.idx?"Rechange · ":""}${(GEAR.find(([k])=>k===P.slot)||[])[1]||P.slot}`;
  const qEl=document.getElementById("ipickq"), had=qEl===document.activeElement, s0=qEl?.selectionStart, top=el.querySelector(".ipick-grid")?.scrollTop;
  el.innerHTML=`<div class="ipick" role="dialog" aria-modal="true" aria-label="${esc(title)}">
    <div class="ipick-h"><h3>${esc(title)}</h3><span class="inline">${P.idx===1 && ipickHasSwap() ? `<button type="button" class="btn danger-btn" data-ipickset="">Retirer le swap</button>` : ""}${spells?`<button type="button" class="primary" data-ipick="close">Valider</button>`:`<button type="button" class="btn" data-ipick="close" aria-label="Fermer">✕</button>`}</span></div>
    ${spells}
    ${spells?`<p class="hint ipick-sep">${P.slot==="weapon"?"Changer d'arme :":"Changer d'objet :"}</p>`:""}
    ${fams.length?`<div class="chipset ipick-fams"><button type="button" data-ipickfam="" aria-pressed="${!P.fam}">Tout</button>${fams.map(([k,l])=>`<button type="button" data-ipickfam="${k}" aria-pressed="${P.fam===k}">${esc(l)}</button>`).join("")}</div>`:""}
    <input type="search" id="ipickq" placeholder="Chercher dans tout le catalogue (français ou anglais)…" value="${esc(P.q)}" autocomplete="off">
    <div class="ipick-grid">${list.length?list.map(x=>`<button type="button" class="ipick-it" data-ipickset="${esc(x.id)}" title="${esc(x.sub||"")}">${x.icon}${x.badge?`<i>${esc(x.badge)}</i>`:""}<span>${esc(x.name)}</span></button>`).join(""):`<p class="hint">Rien ne correspond.</p>`}</div>
  </div>`;
  if (top) el.querySelector(".ipick-grid").scrollTop=top;
  const q=document.getElementById("ipickq"); if (had || P.focus){ q.focus(); if (s0!=null) q.setSelectionRange(s0,s0); P.focus=false; }
}
// rechange déjà choisie pour cet emplacement ?
function ipickHasSwap(){
  const P=IPICK, {b}=ipickTarget(); if (!b) return false;
  const items=b.slots?.[P.slot]?.items||[];
  return P.slot==="weapon" ? items.length>1 : !!items[1];
}
async function ipickSet(id){
  const P=IPICK; if (!P) return;
  // nouveau build : l'arme choisie crée le build (rattaché à la compo filtrée, s'il y en a une)
  if (P.ref==="new"){
    const p=S.postes.find(x=>x.id===id); IPICK=null; ipickDraw(); if (!p) return;
    const fc=S.bcompo && S.bcompo!=="none" ? S.bcompo : null;
    const nid=await saveBuild(normBuild({poste:p.name, name:"", category:p.category, tags:fc?[fc]:[], slots:{}, notes:""}));
    if (nid){ await loadBuilds(); S.bEditId=nid; render(); toast(`Build ${p.name} créé : donne-lui un nom et remplis le stuff.`,"ok"); }
    return;
  }
  // arme d'une place de compo : la place change d'arme (et appelle le build de cette arme)
  if (P.slot==="weapon" && P.idx===0){
    const p=S.postes.find(x=>x.id===id); if (!p) return;
    if (P.ref.startsWith("p:")){ const c=currentCompo(), {pi,si,alt}=slotAt(c,P.ref.slice(2)), parties=cloneParties(c); slotIn(parties, pi, si, alt).poste=p.name; await saveCompo(c,{parties}); }
    else await editBuildOf(P.ref, b=>{ b.poste=p.name; b.slots.weapon={items:[p.id]}; });
    ipickDraw(); return;
  }
  const slot=P.slot, idx=P.idx;
  await editBuildOf(P.ref, b=>{
    b.slots ||= {}; const cur=b.slots[slot]||{}, items=[...(cur.items||[])];
    if (slot==="weapon"){ const main=items[0] || posteOf(b.poste)?.id; b.slots.weapon={...cur, items: id ? [main, id] : [main]}; if ((cur.items||[])[1]!==id) delete b.slots.weapon.swapSpells;
      // arme à deux mains : la main gauche du swap n'a plus lieu d'être si le swap disparaît ou passe à deux mains
      if (posteOf(b.poste)?.kind==="2h" && !swapOneHand(b) && b.slots.offhand?.items?.[1]) delete b.slots.offhand;
      return; }
    if (slot==="offhand" && idx===1 && posteOf(b.poste)?.kind==="2h"){ if (id) b.slots.offhand={...cur, items:["", id]}; else delete b.slots.offhand; return; }
    if (idx===0){ if (id){ items[0]=id; b.slots[slot]={items:items.filter(Boolean), ...(cur.items?.[0]===id && cur.spells ? {spells:cur.spells} : {}), ...(cur.items?.[0]===id && cur.ench ? {ench:cur.ench} : {})}; } else delete b.slots[slot]; }
    else { if (!items[0] && id){ b.slots[slot]={...cur, items:[id]}; } else { b.slots[slot]={...cur, items: id ? [items[0], id] : [items[0]]}; if (items[1]!==id) delete b.slots[slot].swapSpells; } }
  });
  if (slot==="weapon" && idx===1 && id){
    const b=ipickTarget().b;
    if (posteOf(b?.poste)?.kind==="2h" && swapOneHand(b) && !b.slots?.offhand?.items?.[1]){
      IPICK={ref:P.ref, slot:"offhand", idx:1, fam:"", q:"", focus:true}; ipickDraw(); toast("Swap à une main : choisis sa main gauche.","ok"); return;
    }
  }
  // objet principal choisi : la fenêtre reste ouverte sur ses sorts, s'il en a
  const more = ENCH_SLOTS.has(slot) ? idx===0 && itemOf(id)?.max_ench>0 : !NO_SPELL_CHOICE.has(slot) && Object.keys(spellsOfItem(id)).length;
  if (id && more){ IPICK.q=""; if (ENCH_SLOTS.has(slot)) IPICK.step="ench"; ipickDraw(); } else { IPICK=null; ipickDraw(); }
}
async function ipickEnchSet(n){
  const P=IPICK; if (!P) return;
  await editBuildOf(P.ref, b=>{ const sl=b.slots?.[P.slot]; if (!sl) return; if (+n) sl.ench=+n; else delete sl.ench; });
  IPICK=null; ipickDraw();   // le niveau choisi valide tout
}
async function ipickSpell(g, sid){
  const P=IPICK; if (!P) return;
  await editBuildOf(P.ref, b=>{ b.slots ||= {}; const sl=b.slots[P.slot] ||= {items: P.slot==="weapon" ? [posteOf(b.poste)?.id] : []};
    const key = P.idx===1 ? "swapSpells" : "spells";   // sorts de la rechange, ou de l'objet principal
    const sp=typeof sl[key]==="object" && sl[key] ? {...sl[key]} : {}; if (sp[g]===sid) delete sp[g]; else sp[g]=sid; sl[key]=sp; });
  ipickDraw();
}
document.addEventListener("click", e=>{
  const t=e.target.closest?.("[data-ipick],[data-ipickfam],[data-ipickset],[data-spset],[data-encset],[data-ipickstep]");
  if (!t){ if (IPICK && e.target.id==="ipick"){ IPICK=null; ipickDraw(); } return; }
  if (t.dataset.ipick==="close"){ IPICK=null; ipickDraw(); return; }
  if (t.dataset.ipickfam!=null){ IPICK.fam=t.dataset.ipickfam; IPICK.q=""; ipickDraw(); return; }
  if (t.dataset.spset!=null){ const [g,sid]=t.dataset.spset.split("|"); ipickSpell(g, sid); return; }
  if (t.dataset.encset!=null){ ipickEnchSet(t.dataset.encset); return; }
  if (t.dataset.ipickstep!=null){ IPICK.step=t.dataset.ipickstep; IPICK.focus=true; ipickDraw(); return; }
  if (t.dataset.ipickset!=null) ipickSet(t.dataset.ipickset);
});
document.addEventListener("input", e=>{ if (e.target.id==="ipickq" && IPICK){ IPICK.q=e.target.value; ipickDraw(); } });
document.addEventListener("keydown", e=>{ if (e.key==="Escape" && IPICK){ IPICK=null; ipickDraw(); e.stopPropagation(); } }, true);

/* ---------- actions de l'onglet Builds ---------- */
async function buildClick(t, ds){
  if (ds.bbig){ openBuildBig(ds.bbig, ds.bpair); return true; }
  if (ds.bcopy){ const url=`${location.origin}${location.pathname}#/build/${ds.bcopy}`; try { await navigator.clipboard.writeText(url); toast("Lien du build copié.","ok"); } catch { prompt("Lien du build :", url); } return true; }
  if (ds.bgswapdel){ const [ref, slot]=ds.bgswapdel.split("|"); IPICK={ref, slot, idx:1, fam:"", q:""}; await ipickSet(""); IPICK=null; ipickDraw(); toast("Swap retiré.","ok"); return true; }
  if (ds.bg){ const [ref, slot, idx]=ds.bg.split("|"); IPICK={ref, slot, idx:+idx, fam:"", q:"", focus:true};
    if (ENCH_SLOTS.has(slot) && +idx===0 && itemOf(ipickTarget().b?.slots?.[slot]?.items?.[0])?.max_ench>0) IPICK.step="ench";
    ipickDraw(); return true; }
  if (ds.gocompo){ S.tab="compos"; S.compo=ds.gocompo; if (ds.goedit) S.compoEdit=true; render(); return true; }
  if (ds.bplayers){ S.bshow ||= {}; S.bshow[ds.bplayers]=!S.bshow[ds.bplayers]; render(); return true; }
  if (ds.bcat!==undefined){ S.bcat=ds.bcat; render(); return true; }
  if (ds.bgo){ S.tab="builds"; S.bq=ds.bgo; S.drawer=null; S.modal=null; render(); return true; }
  if (ds.bnew){ IPICK={ref:"new", slot:"weapon", idx:0, fam:"", q:"", focus:true}; ipickDraw(); return true; }
  if (ds.bedit!==undefined){ S.bEditId = ds.bedit ? +ds.bedit : null; render(); return true; }
  if (ds.bdup){
    const b=S.builds.find(x=>x.id===+ds.bdup); if (!b) return true;
    const id=await saveBuild(normBuild({...JSON.parse(JSON.stringify(b)), id:null, name:(b.label||b.poste)+" (copie)"}));
    if (id){ await loadBuilds(); S.bEditId=id; render(); toast("Build dupliqué.","ok"); } return true;
  }
  if (ds.btagdel){ const [id, tag]=ds.btagdel.split("|"); await editBuildOf(`b:${id}`, b=>{ b.tags=(b.tags||[]).filter(x=>x!==tag); }); return true; }
  if (ds.bdel){
    if (t.dataset.confirm!=="1"){ t.dataset.confirm="1"; t.textContent="Confirmer la suppression"; return true; }
    const {error}=await sb.from("builds").delete().eq("id", +ds.bdel);
    if (error){ toast(error.message); return true; }
    await loadBuilds(); render(); toast("Build supprimé.","ok"); return true;
  }
  return false;
}
document.addEventListener("change", async e=>{
  const ds=e.target.dataset||{};
  if (ds.bcatset){ await editBuildOf(ds.bcatset, b=>{ b.category=e.target.value; }); return; }
  if (ds.bnoteset){ const v=e.target.value.trim().slice(0,200); await editBuildOf(ds.bnoteset, b=>{ b.notes=v; }); return; }
  if (ds.blab){ const v=e.target.value.replace(/\s+/g," ").trim().slice(0,30); await editBuildOf(`b:${ds.blab}`, b=>{ b.label=v; }); return; }
  if (ds.btagadd){ const v=e.target.value; if (v) await editBuildOf(`b:${ds.btagadd}`, b=>{ b.tags=[...new Set([...(b.tags||[]), v])]; }); return; }
  if (ds.bsel){ await setSlotBuild(ds.bsel, e.target.value); return; }
});
// Fiche joueur : builds de ses postes (objets principaux)
function drawerBuilds(n){
  const pos=(meta(n).positions||[]).map(p=>p.spec).filter(Boolean);
  const rows=pos.map(p=>({p, list:buildsFor(p)})).filter(x=>x.list.length);
  if (!pos.length) return `<p class="hint">Aucun poste dans sa fiche.</p>`;
  if (!rows.length) return `<p class="hint">Pas encore de build pour ses postes (onglet Builds).</p>`;
  return rows.map(({p,list})=>`<div class="dbuild"><button type="button" class="name small" data-bgo="${esc(list[0].poste)}">${esc(p)}</button> <span class="hint">${list.map(b=>esc(b.label||"(sans nom)")+(b.ip_min?` · IP ${b.ip_min}`:"")).join(" / ")}</span>
      ${compareView(bestCompare(n, p))}</div>`).join("");
}

/* ---------- stuff réellement porté (killboard) comparé aux builds ---------- */
// Clés des tenues enregistrées à l'import (weeks.players[n].g) pour chaque emplacement
const GEAR_KEY = { weapon:"w", offhand:"o", head:"h", chest:"a", shoes:"s", cape:"c", bag:"b", mount:"m", potion:"p", food:"f" };
// Vide sur le killboard = consommé ou non visible : ni conforme ni faux
const GEAR_UNKNOWN_IF_EMPTY = new Set(["bag","potion","food"]);
// Potions et nourriture : même consommable quel que soit le tier
const gearSame = (k, a, b) => (k==="potion"||k==="food") ? a.replace(/^T\d_/,"")===b.replace(/^T\d_/,"") : a===b;
function loadoutsOf(n){ needGear(PLAY_WEEKS); const out=[]; for (const id of weekIds().slice(-PLAY_WEEKS)) for (const l of S.weeks.get(id).players[n]?.g||[]) out.push(l); return out; }
// Tenues jouées sur un poste : arme d'un des builds, ou arme rattachée à ce poste (onglet Postes)
function loadoutsForPoste(n, poste, builds){
  const ws=new Set(builds.flatMap(b=>b.slots.weapon?.items||[]));
  return loadoutsOf(n).filter(l=>ws.has(l.w) || (S.wmap.get(l.w) && samePoste(S.wmap.get(l.w), poste)));
}
function compareBuild(b, los){
  const res={build:b, total:los.reduce((a,l)=>a+l.n,0), slots:{}, score:null, lowIp:0};
  let sum=0, cnt=0;
  for (const [k] of BSLOTS){
    const want=(b.slots[k]?.items||[]); if (!want.length) continue;
    let ok=0, seen=0; const worn=new Map();
    for (const l of los){
      const v=l[GEAR_KEY[k]];
      if (!v && GEAR_UNKNOWN_IF_EMPTY.has(k)) continue;
      seen+=l.n;
      if (v && want.some(w=>gearSame(k, w, v))) ok+=l.n; else worn.set(v||"", (worn.get(v||"")||0)+l.n);
    }
    if (!seen){ res.slots[k]={seen:0}; continue; }
    res.slots[k]={ok, seen, r:ok/seen, worn:[...worn.entries()].sort((a,c)=>c[1]-a[1])};
    sum+=ok/seen; cnt++;
  }
  res.score = cnt ? sum/cnt : null;
  if (b.ip_min) res.lowIp = los.filter(l=>l.ip && l.ip<b.ip_min).reduce((a,l)=>a+l.n,0);
  return res;
}
// Meilleure correspondance parmi les builds du poste (un joueur peut suivre le build swap)
function bestCompare(n, poste){
  const builds=buildsFor(poste); if (!builds.length) return null;
  const los=loadoutsForPoste(n, poste, builds);
  if (!los.length) return {none:true};
  return builds.map(b=>compareBuild(b, los)).sort((a,c)=>(c.score??-1)-(a.score??-1))[0];
}
const cmpTone = r => r==null ? "none" : r>=0.8 ? "ok" : r>=0.4 ? "tol" : "low";
const gearName = id => id ? (itemOf(id)?.label || id) : "rien";
function compareView(res, withBuildName=true){
  if (!res) return "";
  if (res.none) return `<p class="hint">Aucun combat joué sur ce poste sur ${lastWeeksTxt()} (ou stuff absent du killboard).</p>`;
  const slots=BSLOTS.filter(([k])=>res.slots[k]).map(([k,l])=>{
    const s=res.slots[k], want=res.build.slots[k].items[0];
    if (!s.seen) return `<span class="cslot none" title="${esc(l)} : jamais visible sur le killboard (consommé ou vide)">${itemImg(want,34)}<span class="cl">${esc(l)}</span></span>`;
    const top=s.worn[0], title=`${l} : conforme dans ${s.ok}/${s.seen} combat${s.seen>1?"s":""}${s.worn.length?` · porté à la place : ${s.worn.slice(0,3).map(([id,c])=>`${gearName(id)} (${c})`).join(", ")}`:""}`;
    return `<span class="cslot ${cmpTone(s.r)}" title="${esc(title)}">${itemImg(want,34)}${s.r<0.8 && top ? `<span class="carrow">→</span>${top[0]?itemImg(top[0],34):'<span class="cempty">∅</span>'}`:""}<span class="cl">${esc(l)}</span></span>`;
  }).join("");
  const pct=res.score==null ? "–" : Math.round(res.score*100)+" %";
  return `<div class="cmp">
    <div><span class="cscore ${cmpTone(res.score)}">${pct}</span> <span class="hint">conforme${withBuildName?` au build « ${esc(res.build.name)} »`:""} sur ${res.total} combat${res.total>1?"s":""} (${PLAY_WEEKS} sem.)</span>
    ${res.lowIp?` <span class="tag warn" title="IP moyenne sous le minimum du build">IP sous ${res.build.ip_min} : ${res.lowIp}/${res.total}</span>`:""}</div>
    <div class="cslots">${slots}</div>
  </div>`;
}
// Onglet Builds : joueurs vus sur ce poste et leur conformité à ce build
function buildPlayers(b){
  const names=new Set(); for (const id of weekIds().slice(-PLAY_WEEKS)) for (const [n,p] of Object.entries(S.weeks.get(id).players)) if (p.g) names.add(n);
  const rows=[];
  for (const n of names){
    if (!GUILD_STATES.includes(memberState(n))) continue;
    const los=loadoutsForPoste(n, b.poste, [b]); if (!los.length) continue;
    rows.push({n, res:compareBuild(b, los)});
  }
  if (!rows.length) return `<p class="hint">Aucun membre vu avec l'arme de ce poste sur ${lastWeeksTxt()}.</p>`;
  rows.sort((a,c)=>(a.res.score??2)-(c.res.score??2) || c.res.total-a.res.total);
  return `<div class="scroll"><table class="ptable cmpt"><thead><tr><th>Joueur</th><th class="r">Combats</th><th class="r">Conforme</th><th>Écarts (porté à la place)</th></tr></thead><tbody>${rows.map(({n,res})=>{
      const gaps=BSLOTS.filter(([k])=>res.slots[k]?.seen && res.slots[k].r<0.8).map(([k,l])=>`<span class="cgap" title="${esc(l)} : conforme ${res.slots[k].ok}/${res.slots[k].seen}">${esc(l)} : ${esc(gearName(res.slots[k].worn[0]?.[0]))}</span>`).join("");
      return `<tr><td><button type="button" class="name" data-open="${esc(n)}">${esc(n)}</button></td><td class="r num">${res.total}</td>
        <td class="r"><span class="cscore ${cmpTone(res.score)}">${res.score==null?"–":Math.round(res.score*100)+" %"}</span></td>
        <td>${gaps||'<span class="hint">aucun</span>'}${res.lowIp?` <span class="tag warn">IP &lt; ${b.ip_min} (${res.lowIp})</span>`:""}</td></tr>`; }).join("")}</tbody></table></div>`;
}

// Images en erreur (data-onerr) : écouteur unique, la CSP interdit les onerror="…" dans le HTML
document.addEventListener("error", e=>{ const t=e.target; if (!(t instanceof HTMLImageElement) || !t.dataset.onerr) return;
  if (t.dataset.onerr==="remove") t.remove(); else itemImgRetry(t); }, true);
