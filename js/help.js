// ANY FIGHT — Bulles d'aide en haut des onglets : « Fermer » la cache jusqu'au prochain chargement,
// « Ne plus afficher » la masque pour de bon sur ce navigateur ; Profil > Mon compte permet de toutes les réafficher.
// Scripts classiques chargés dans l'ordre par index.html : ils partagent la même portée globale.

const HELP = {
  compos: ["Compos", `<p>Chaque place est une <b>arme</b> du jeu, avec sa catégorie (couleur) et son build. Chaque joueur choisit ses postes dans chaque compo.</p>
    <ul><li><b>Modifier</b> : écris un build (son libellé, ex. « BR ») ou une arme en bas d'une partie, ou glisse-le depuis le menu de droite (filtrable par poste : Tank, Heal…). Pour changer l'ordre, clique-glisse une carte avant ou après une autre, ou dans une autre partie.</li>
    <li>Clic sur une case (arme, tête, torse…) : l'objet et ses <b>sorts</b> ; le <b>+</b> sous chaque case pour l'objet de rechange.</li>
    <li>Chaque place a <b>son build</b>, choisi dans le menu de la carte parmi les builds de l'arme (« ＋ Nouveau build » pour en créer un). Un build peut servir dans plusieurs compos : le modifier le change partout. Pour une variante juste ici : « ⧉ Dupliquer ce build ».</li>
    <li><b>Deux builds sur une place</b> (ex. Galatine / Croc) : en modification, champ « ＋ ou… » sous la carte. Le joueur placé là joue l'un ou l'autre.</li>
    <li>Hors modification, une carte montre seulement l'arme et le nom du build : clique-la pour voir le stuff complet.</li>
    <li>Menu ··· › Exporter : la compo en CSV ou JSON.</li></ul>`],
  builds: ["Builds", `<p>Les builds de la guilde : une arme, un libellé (le nom par lequel on l'appelle dans les compos), une catégorie, le stuff et les sorts.</p>
    <ul><li><b>Nouveau build</b> : choisis l'arme, donne-lui un nom, puis remplis les cases. Plusieurs builds par arme possibles.</li>
    <li><b>Compos</b> : chaque build porte le nom des compos qui l'utilisent ; on peut en ajouter à la main (« ＋ compo »). Le filtre Compo n'affiche que ses builds.</li>
    <li>Recherche par arme (français ou anglais), par libellé, ou par poste avec les boutons Tank, Heal…</li>
    <li>Le site compare aussi le stuff réellement porté en combat (bouton « Voir les joueurs »).</li></ul>`],
  reviews: ["Reviews", `<p>Le suivi des joueurs par les reviewers, séparé entre <b>🌱 Débutants</b> (rôle Débutant, à reviewer en priorité), <b>Membres Trials</b> (les nouveaux) et <b>Membres</b>. Sous chaque population : la liste des joueurs, leurs VOD postées et reviewées.</p>
    <ul><li><b>VOD à reviewer</b> : les vidéos postées par les joueurs (ou par un reviewer) ; <b>Reviewer</b> ouvre la grille de notation.</li>
    <li><b>À reviewer en priorité</b> : les membres sur les postes de compo de leur fiche, postes clés d'abord, puis ceux jamais reviewés.</li>
    <li>Une review note chaque critère de 1 à 5, avec points forts, axes de travail, un niveau, et une note privée visible des seuls reviewers.</li></ul>`],
  perfs: ["Perfs", `<p>Les chiffres des combats des dernières semaines (batailles relevées sur l'API Albion), par joueur et par rôle : IP moyenne, fame des kills, soins par combat.</p>
    <ul><li>Chaque chiffre est comparé à la médiane du rôle ; <b>Signaux</b> repère ceux qui sont nettement en dessous (IP basse, peu présent, beaucoup de morts…).</li>
    <li>Un signal n'est pas une sanction : c'est une piste pour savoir qui reviewer en premier.</li></ul>`],
};
const HELP_KEY = "af-help-hidden";
function helpHidden(){ try{ return new Set(JSON.parse(localStorage.getItem(HELP_KEY)||"[]")); }catch{ return new Set(); } }
function helpSetHidden(set){ try{ localStorage.setItem(HELP_KEY, JSON.stringify([...set])); }catch{ /* stockage indisponible : l'aide restera affichée */ } }
S.helpClosed = new Set();   // fermées jusqu'au prochain chargement
// Bulle d'aide d'un onglet, ou petit bouton « Aide » pour la rouvrir
function helpBox(tab){
  const h=HELP[tab]; if (!h) return "";
  if (S.helpClosed.has(tab) || helpHidden().has(tab)) return `<div class="helpbar"><button type="button" class="helpbtn" data-helpopen="${tab}">? Aide</button></div>`;
  return `<aside class="helpbox" role="note"><b>${esc(h[0])} : à quoi ça sert</b>${h[1]}
    <div class="inline"><button type="button" class="mini" data-helpclose="${tab}">Fermer</button><button type="button" class="mini" data-helphide="${tab}">Ne plus afficher</button></div></aside>`;
}
function helpClick(ds){
  if (ds.helpopen){ S.helpClosed.delete(ds.helpopen); const s=helpHidden(); s.delete(ds.helpopen); helpSetHidden(s); render(); return true; }
  if (ds.helpclose){ S.helpClosed.add(ds.helpclose); render(); return true; }
  if (ds.helphide){ const s=helpHidden(); s.add(ds.helphide); helpSetHidden(s); render(); toast("Aide masquée : Profil › Mon compte pour la réafficher.","ok"); return true; }
  if (ds.helpreset){ helpSetHidden(new Set()); S.helpClosed.clear(); render(); toast("Toutes les aides seront réaffichées.","ok"); return true; }
  return false;
}
// Carte de « Mon compte » : réafficher les aides masquées
function helpSettingsCard(){
  const n=[...helpHidden()].filter(k=>HELP[k]).length;
  return `<div class="card"><h3>Aides</h3><p class="hint">${n?`${n} aide${n>1?"s":""} masquée${n>1?"s":""} sur ce navigateur.`:"Aucune aide masquée."}</p>
    ${n?`<button type="button" class="btn" data-helpreset="1">Réafficher toutes les aides</button>`:""}</div>`;
}
