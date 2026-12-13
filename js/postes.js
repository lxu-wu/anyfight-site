// ANY FIGHT — Postes (= armes du jeu), armes jouées en combat
// Scripts classiques chargés dans l'ordre par index.html : ils partagent la même portée globale.

/* ============ postes = armes du jeu ============ */
// Catégories des postes, couleurs des feuilles de compo de la guilde
const PCAT = {
  caller:{label:"Caller", color:"#E8935A"}, tank:{label:"Tank", color:"#5B9BD5"}, support:{label:"Support", color:"#E5C04F"},
  dps:{label:"DPS", color:"#E06A6A"}, heal:{label:"Heal", color:"#62B862"}, bm:{label:"Battlemount", color:"#9AA0A6"}, autre:{label:"Autre", color:"#8A8F98"},
};
const PCAT_ORDER = ["caller","tank","support","dps","heal","bm","autre"];
const catOfLabel = label => Object.keys(PCAT).find(k=>PCAT[k].label===label) || "autre";
// Poste = arme du jeu, nom français (ex. « Sanctificateur ») ; le nom anglais (« Hallowfall ») est accepté aussi
// tolérant : sans tenir compte des espaces, tirets, apostrophes ni accents (« Long Bow » = Longbow = Arc long)
const squash = s => String(s||"").normalize("NFD").replace(/[̀-ͯ]/g,"").toLowerCase().replace(/[^a-z0-9]/g,"");
let LOOSE={src:null, map:null};
const posteOf = name => {
  if (!name) return null;
  const k=String(name).trim().toLowerCase(), hit=S.postesBy?.get(k); if (hit || !S.postesBy) return hit || null;
  if (LOOSE.src!==S.postesBy){ LOOSE={src:S.postesBy, map:new Map()}; for (const [key, p] of S.postesBy) if (!LOOSE.map.has(squash(key))) LOOSE.map.set(squash(key), p); }
  return LOOSE.map.get(squash(k)) || null;
};
// Catégorie proposée pour une arme sans catégorie habituelle (famille d'arme)
function guessCat(id){
  if (/HOLYSTAFF|NATURESTAFF|WILDSTAFF/.test(id)) return "heal";
  if (/_MACE|ROCKMACE|_HAMMER|POLEHAMMER|_RAM_|QUARTERSTAFF|IRONCLADEDSTAFF|COMBATSTAFF|ROCKSTAFF/.test(id)) return "tank";
  if (/ARCANE|ENIGMATIC/.test(id)) return "support";
  return "dps";
}
// Catalogue : toutes les armes du jeu (objets « weapon »), avec leur catégorie habituelle pour la guilde
let CATALOG_P=null;
function loadCatalog(){ return CATALOG_P=loadCatalogNow(); }
async function loadCatalogNow(){
  const [, wm] = await Promise.all([loadItems(), sb.from("weapon_meta").select("weapon,category")]);
  S.weaponCat=new Map((wm.data||[]).map(r=>[r.weapon, r.category]));
  catalogFromItems();
}
// postes : les armes, et les montures de bataille (Battlemount), d'après le catalogue des objets
function catalogFromItems(){
  const cat=S.weaponCat||new Map();
  S.postes=[...(S.items||new Map()).values()].filter(i=>i.slot==="weapon" || (i.slot==="mount" && i.kind==="battle")).map(i=>({id:i.id, name:i.name_fr||i.name_en, en:i.name_en||"", fr:i.name_fr, icon:i.icon, kind:i.kind, category:cat.get(i.id)||(i.slot==="mount"?"bm":guessCat(i.id)), known:cat.has(i.id), parent:null}))
    .sort((a,b)=>a.name.localeCompare(b.name));
  S.postesBy=new Map(); for (const p of S.postes){ S.postesBy.set(p.name.toLowerCase(), p); if (p.en) S.postesBy.set(p.en.toLowerCase(), p); S.postesBy.set(p.id.toLowerCase(), p); }
  S.catalog=S.postes.map(p=>p.name);
  // arme jouée -> poste : c'est la même chose
  S.wmap=new Map(S.postes.map(p=>[p.id, p.name])); S.wignore=new Set();
  if (typeof renderDatalists==="function") renderDatalists();
}
// Catégorie habituelle d'une arme (réglée depuis l'éditeur de compo)
async function setWeaponCat(name, category){
  const p=posteOf(name); if (!p || !PCAT[category]) return;
  const {error}=await sb.from("weapon_meta").upsert({weapon:p.id, category, updated_at:new Date().toISOString()},{onConflict:"weapon"});
  if (error){ toast(error.message); return; }
  await loadCatalog();
}
// choix d'arme dans une liste : nom français + nom anglais en libellé (le navigateur cherche dans les deux)
const weaponDatalist = (first=[]) => [...new Set([...first, ...S.postes.map(p=>p.name)])].map(n=>{ const en=posteOf(n)?.en; return `<option value="${esc(n)}"${en&&en.toLowerCase()!==n.toLowerCase()?` label="${esc(en)}"`:""}>`; }).join("");
// icône de l'arme : même source que le reste du site (icônes locales, sinon le service du jeu, avec un nouvel essai)
const posteIcon = (name, size=40) => { const p=posteOf(name); if (!p) return ""; const it=S.items?.get(p.id);
  return it ? itemImg(p.id, size, "wicon") : `<img class="wicon" src="${remoteIcon(p.icon, 64)}" width="${size}" height="${size}" alt="" loading="lazy" data-onerr="retry">`; };

/* ============ armes réellement jouées (batailles relevées) ============ */
// Noms français officiels des armes (données du jeu), pour afficher les identifiants de l'API Albion
const WEAPON_FR = {"2H_BOW":"Arc","2H_WARBOW":"Arc de guerre","2H_LONGBOW":"Arc long","2H_LONGBOW_UNDEAD":"Arc murmurant","2H_BOW_HELL":"Arc gémissant","2H_BOW_KEEPER":"Arc de Badon","2H_BOW_AVALON":"Perce-brume","2H_BOW_CRYSTAL":"Arc Marche-ciel","2H_CROSSBOW":"Arbalète","2H_CROSSBOWLARGE":"Arbalète lourde","MAIN_1HCROSSBOW":"Arbalète légère","2H_REPEATINGCROSSBOW_UNDEAD":"Arbalète à répétition des larmes","2H_DUALCROSSBOW_HELL":"Lanceurs de foudre","2H_CROSSBOWLARGE_MORGANA":"Arc de siège","2H_CROSSBOW_CANNON_AVALON":"Matrice d'énergie","2H_DUALCROSSBOW_CRYSTAL":"Désintégrateurs de Lumière","MAIN_CURSEDSTAFF":"Bâton damné","2H_CURSEDSTAFF":"Grand bâton damné","2H_DEMONICSTAFF":"Bâton démoniaque","MAIN_CURSEDSTAFF_UNDEAD":"Bâton de malédiction de vie","2H_SKULLORB_HELL":"Crâne damné","2H_CURSEDSTAFF_MORGANA":"Bâton de la damnation","MAIN_CURSEDSTAFF_AVALON":"Mande-ténèbres","MAIN_CURSEDSTAFF_CRYSTAL":"Bâton de Putréfaction","MAIN_FIRESTAFF":"Bâton de feu","2H_FIRESTAFF":"Grand bâton de feu","2H_INFERNOSTAFF":"Bâton infernal","MAIN_FIRESTAFF_KEEPER":"Bâton braisier","2H_FIRESTAFF_HELL":"Bâton sulfureux","2H_INFERNOSTAFF_MORGANA":"Bâton ardent","2H_FIRE_RINGPAIR_AVALON":"Aria de l'aube","MAIN_FIRESTAFF_CRYSTAL":"Bâton de Marcheflammes","MAIN_FROSTSTAFF":"Bâton de givre","2H_FROSTSTAFF":"Grand bâton de givre","2H_GLACIALSTAFF":"Bâton glacial","MAIN_FROSTSTAFF_KEEPER":"Bâton de gelée blanche","2H_ICEGAUNTLETS_HELL":"Bâton de stalactite","2H_ICECRYSTAL_UNDEAD":"Prisme de pergélisol","MAIN_FROSTSTAFF_AVALON":"Hurlegivre","2H_FROSTSTAFF_CRYSTAL":"Bâton arctique","MAIN_ARCANESTAFF":"Bâton ésotérique","2H_ARCANESTAFF":"Grand bâton ésotérique","2H_ENIGMATICSTAFF":"Bâton énigmatique","MAIN_ARCANESTAFF_UNDEAD":"Bâton de sorcellerie","2H_ARCANESTAFF_HELL":"Bâton occulte","2H_ENIGMATICORB_MORGANA":"Locus malveillant","2H_ARCANE_RINGPAIR_AVALON":"Cercle vesperien","2H_ARCANESTAFF_CRYSTAL":"Bâton astral","MAIN_HOLYSTAFF":"Bâton béni","2H_HOLYSTAFF":"Grand bâton béni","2H_DIVINESTAFF":"Bâton divin","MAIN_HOLYSTAFF_MORGANA":"Bâton de toucher de vie","2H_HOLYSTAFF_HELL":"Bâton déchu","2H_HOLYSTAFF_UNDEAD":"Bâton de rédemption","MAIN_HOLYSTAFF_AVALON":"Sanctificateur","2H_HOLYSTAFF_CRYSTAL":"Bâton exalté","MAIN_NATURESTAFF":"Bâton naturel","2H_NATURESTAFF":"Grand bâton naturel","2H_WILDSTAFF":"Bâton sauvage","MAIN_NATURESTAFF_KEEPER":"Bâton druidique","2H_NATURESTAFF_HELL":"Bâton de fléau","2H_NATURESTAFF_KEEPER":"Bâton effréné","MAIN_NATURESTAFF_AVALON":"Bâton souchefer","MAIN_NATURESTAFF_CRYSTAL":"Bâton de Forgécorce","MAIN_DAGGER":"Dague","2H_DAGGERPAIR":"Paire de dagues","2H_CLAWPAIR":"Griffes","MAIN_RAPIER_MORGANA":"Saigneur","MAIN_DAGGER_HELL":"Croc-de-démon","2H_IRONGAUNTLETS_HELL":"Mains noires","2H_DUALSICKLE_UNDEAD":"Sacrificateur","2H_DAGGER_KATAR_AVALON":"Brides-furie","2H_DAGGERPAIR_CRYSTAL":"Jumelles tueuses","MAIN_SPEAR":"Lance","2H_SPEAR":"Pique","2H_GLAIVE":"Glaive","MAIN_SPEAR_KEEPER":"Lance de héron","2H_HARPOON_HELL":"Chassesprit","2H_TRIDENT_UNDEAD":"Lance de la trinité","MAIN_SPEAR_LANCE_AVALON":"Diurnebris","2H_GLAIVE_CRYSTAL":"Glaive déchirant","MAIN_AXE":"Hache de guerre","2H_AXE":"Grande hache","2H_HALBERD":"Hallebarde","2H_HALBERD_MORGANA":"Mande-charogne","2H_SCYTHE_HELL":"Faux infernale","2H_DUALAXE_KEEPER":"Pattes d'ours","2H_AXE_AVALON":"Brise-royaume","2H_SCYTHE_CRYSTAL":"Faucheuse de cristal","MAIN_SWORD":"Épée large","2H_CLAYMORE":"Claymore","2H_DUALSWORD":"Épée double","MAIN_SCIMITAR_MORGANA":"Lame de Clarent","2H_CLEAVER_HELL":"Épée tranchante","2H_DUALSCIMITAR_UNDEAD":"Paire de galatines","2H_CLAYMORE_AVALON":"Adoube-roi","MAIN_SWORD_CRYSTAL":"Lame infinie","2H_QUARTERSTAFF":"Long bâton","2H_IRONCLADEDSTAFF":"Bâton sans faille","2H_DOUBLEBLADEDSTAFF":"Bâton à double tranchant","2H_COMBATSTAFF_MORGANA":"Bâton de moine noir","2H_TWINSCYTHE_HELL":"Fauchâme","2H_ROCKSTAFF_KEEPER":"Bâton d'équilibre","2H_QUARTERSTAFF_AVALON":"Cherchegraal","2H_DOUBLEBLADEDSTAFF_CRYSTAL":"Lame double fantôme","MAIN_HAMMER":"Marteau","2H_POLEHAMMER":"Bec de corbin","2H_HAMMER":"Grand marteau","2H_HAMMER_UNDEAD":"Martel-tombe","2H_DUALHAMMER_HELL":"Marteaux forgés","2H_RAM_KEEPER":"Gardien du bosquet","2H_HAMMER_AVALON":"Main de justice","2H_HAMMER_CRYSTAL":"Marteau de Foudre","MAIN_MACE":"Masse","2H_MACE":"Masse lourde","2H_FLAIL":"Morgenstern","MAIN_ROCKMACE_KEEPER":"Masse du soubassement","MAIN_MACE_HELL":"Masse d'incube","2H_MACE_MORGANA":"Masse de Camlann","2H_DUALMACE_AVALON":"Gardes-serment","MAIN_MACE_CRYSTAL":"Monarque des tempêtes","2H_KNUCKLES_SET1":"Gantelets de bagarreur","2H_KNUCKLES_SET2":"Brassards de bataille","2H_KNUCKLES_SET3":"Gantelets à pointes","2H_KNUCKLES_KEEPER":"Poignes ursines","2H_KNUCKLES_HELL":"Mains infernales","2H_KNUCKLES_MORGANA":"Cestes-des-freux","2H_KNUCKLES_AVALON":"Poings d'Avalon","2H_KNUCKLES_CRYSTAL":"Brassards d'Impulsion de Force","2H_SHAPESHIFTER_SET1":"Bâton rôdeur","2H_SHAPESHIFTER_SET2":"Bâton enraciné","2H_SHAPESHIFTER_SET3":"Bâton primitif","2H_SHAPESHIFTER_MORGANA":"Bâton de lune de sang","2H_SHAPESHIFTER_HELL":"Bâton de créature infernale","2H_SHAPESHIFTER_KEEPER":"Bâton de terre-rune","2H_SHAPESHIFTER_AVALON":"Mande-lumière","2H_SHAPESHIFTER_CRYSTAL":"Bâton de Regard Figé"};
const weaponName = id => WEAPON_FR[id] || id.replace(/^(MAIN|2H)_/,"").toLowerCase().replace(/_/g," ");
let PLAY_WEEKS = 4;
const lastWeeksTxt = (k=PLAY_WEEKS) => k>1 ? `les ${k} dernières semaines` : "la dernière semaine";
function periodSelect(){
  const max=weekIds().length, opts=[...new Set([1,2,4,8,12,max].filter(k=>k>=1 && k<=Math.max(max,1)))].sort((a,b)=>a-b);
  if (!opts.includes(PLAY_WEEKS)) opts.push(PLAY_WEEKS);
  return `<label class="sortsel">Période <select id="playWeeks" class="sel">${opts.sort((a,b)=>a-b).map(k=>`<option value="${k}"${k===PLAY_WEEKS?" selected":""}>${k===max&&max>1?`Tout (${k} sem.)`:`${k} semaine${k>1?"s":""}`}</option>`).join("")}</select></label>`;
}
// Poste de base (variante -> poste de référence), pour comparer joué et déclaré
const basePoste = name => posteOf(name)?.name || name;
// Armes jouées sur la période choisie (PLAY_WEEKS), regroupées par poste
function playedOf(n){
  const ids=weekIds().slice(-PLAY_WEEKS), byKey=new Map(); let total=0;
  for (const id of ids){
    const w=S.weeks.get(id).players[n]?.w; if (!w) continue;
    for (const [weapon,c] of Object.entries(w)){
      total+=c;
      const poste=S.wmap.get(weapon)||null, key=poste ? "p:"+poste.toLowerCase() : "w:"+weapon;
      const e=byKey.get(key) || {poste, weapon:poste?null:weapon, label:poste||weaponName(weapon), cat:poste?(posteOf(poste)?.category||"autre"):"autre", count:0, weapons:new Map()};
      e.count+=c; e.weapons.set(weapon,(e.weapons.get(weapon)||0)+c); byKey.set(key,e);
    }
  }
  const list=[...byKey.values()].sort((a,b)=>b.count-a.count || a.label.localeCompare(b.label));
  return {total, list, weeks:ids.length};
}
// Part des combats joués sur les postes déclarés dans la fiche (variantes comprises)
function onDeclaredShare(n, played){
  const decl=new Set((meta(n).positions||[]).map(p=>p.spec).filter(Boolean).map(s=>basePoste(s).toLowerCase()));
  if (!decl.size || !played.total) return null;
  const on=played.list.filter(e=>e.poste && decl.has(basePoste(e.poste).toLowerCase())).reduce((a,e)=>a+e.count,0);
  return on/played.total;
}
const playChip = e => `<span class="pchip" style="--c:${PCAT[e.cat].color}" title="${esc([...e.weapons.keys()].map(weaponName).join(", "))}">${esc(e.label)} <b>×${e.count}</b></span>`;
function drawerPlayed(n){
  const p=playedOf(n);
  if (!p.weeks) return `<p class="hint">Aucune semaine importée.</p>`;
  if (!p.total) return `<p class="hint">Aucun combat relevé sur ${lastWeeksTxt(p.weeks)}.</p>`;
  const byCat={}; for (const e of p.list) byCat[e.cat]=(byCat[e.cat]||0)+e.count;
  const share=onDeclaredShare(n,p);
  let h=`<div class="chips">${p.list.map(playChip).join("")}</div>
    <div class="catbar">${PCAT_ORDER.filter(c=>byCat[c]).map(c=>`<span style="--c:${PCAT[c].color};flex:${byCat[c]}" title="${PCAT[c].label} : ${byCat[c]}">${byCat[c]/p.total>=0.12?PCAT[c].label:""}</span>`).join("")}</div>
    <p class="hint">${p.total} combat${p.total>1?"s":""} sur ${lastWeeksTxt(p.weeks)} importée${p.weeks>1?"s":""}.</p>`;
  if (share!=null && share<0.5) h+=`<p class="msg">Joue surtout hors des postes de sa fiche : ${Math.round(share*100)} % de ses combats sur ses postes déclarés.</p>`;
  const cats=Object.keys(byCat).filter(c=>c!=="autre" && byCat[c]/p.total>=0.2);
  if (cats.length>=3) h+=`<p class="msg">Éparpillé sur ${cats.length} catégories (${cats.map(c=>PCAT[c].label).join(", ")}).</p>`;
  return h;
}
