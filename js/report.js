// ANY FIGHT — Détail d'une bataille : joueurs, meneurs, morts (données relevées sur l'API Albion)
// Scripts classiques chargés dans l'ordre par index.html : ils partagent la même portée globale.

const AF_GUILD = "ANY FIGHT";
// objet de l'API (T5_HEAD_LEATHER_SET3@3) -> objet du catalogue / des builds (HEAD_LEATHER_SET3)
const baseItem = t => String(t||"").replace(/@\d+$/,"").replace(/^T\d_/,"");
const gearFilled = g => g ? Object.values(g).filter(Boolean).length : 0;
const repTime = iso => new Date(iso).toISOString().slice(11,16);
const repNum = n => (+n||0).toLocaleString("fr-FR");
const repFame = n => { n=+n||0; return n>=1e6 ? (n/1e6).toLocaleString("fr-FR",{maximumFractionDigits:1})+" M" : n>=1e3 ? Math.round(n/1e3)+" k" : String(n); };
// pièces comparées au build de la place (l'arme est comparée au poste)
const REP_PIECES = [["o","offhand","Main gauche"],["h","head","Casque"],["a","chest","Armure"],["s","shoes","Bottes"],["c","cape","Cape"]];
const repImg = (type, size=32) => type ? `<img class="repi" src="${remoteIcon(type, 64)}" width="${size}" height="${size}" alt="" loading="lazy" title="${esc(itemOf(baseItem(type))?.name_fr || baseItem(type))}">` : "";

function repPlayers(battles){
  const P=new Map();
  for (const b of battles) for (const [name, p] of Object.entries(b.players||{})){
    const k=name.toLowerCase(), e=P.get(k) || {name, n:0, k:0, d:0, f:0, dmg:0, heal:0, ip:0, g:null};
    e.n++; e.k+=p.k||0; e.d+=p.d||0; e.f+=p.f||0; e.dmg+=p.dmg||0; e.heal+=p.heal||0; e.ip=Math.max(e.ip, p.ip||0);
    if (gearFilled(p.g) > gearFilled(e.g)) e.g=p.g;
    P.set(k, e);
  }
  return P;
}
const playedPoste = g => g?.w ? (S.wmap.get(baseItem(g.w)) || null) : null;
const playedLabel = g => g?.w ? (playedPoste(g) || itemOf(baseItem(g.w))?.name_fr || weaponName(baseItem(g.w))) : "";
const playedCat = g => posteOf(playedPoste(g)||"")?.category || "autre";

// section repliable, ouverte ou fermée à la main (gardée quand la page se redessine)
const repDet = (a, key, title, extra, body, open=false) => `<details class="repdet"${keep(`rep-${a.id}-${key}`, open)}><summary><h4 class="sph">${title}</h4>${extra?`<span class="repsumx">${extra}</span>`:""}</summary>${body}</details>`;

function repSummary(R, P){
  let k=0, d=0, f=0; const enemies=new Map();
  for (const b of R.battles) for (const g of b.guilds||[]){
    if (g.name===AF_GUILD){ k+=g.kills||0; d+=g.deaths||0; f+=g.fame||0; }
    else enemies.set(g.name, Math.max(enemies.get(g.name)||0, g.count||0));
  }
  const top=[...enemies].sort((x,y)=>y[1]-x[1]).slice(0,5);
  return `<div class="repsum">
    <span><b>${P.size}</b> <span class="hint">joueurs en combat</span></span>
    <span><b class="ok-t">${k}</b> <span class="hint">kills</span></span>
    <span><b class="warn-t">${d}</b> <span class="hint">morts</span></span>
    <span><b>${repFame(f)}</b> <span class="hint">fame</span></span></div>
    ${top.length?`<p class="hint">Adversaires : ${top.map(([n,c])=>`${esc(n)} (${c})`).join(" · ")}</p>`:""}`;
}

function repLeaders(P){
  const ps=[...P.values()], top=(key, fmt)=>ps.filter(p=>p[key]>0).sort((x,y)=>y[key]-x[key]).slice(0,3).map(p=>`${esc(p.name)} <b>${fmt(p[key])}</b>`).join(" · ") || '<span class="hint">–</span>';
  const safe=ps.filter(p=>p.n>=2).sort((x,y)=>x.d-y.d || y.k-x.k).slice(0,3).map(p=>`${esc(p.name)} <b>${p.d}</b>`).join(" · ") || '<span class="hint">–</span>';
  return `<h4 class="sph">Meneurs</h4><div class="replead">
    <span>⚔️ Kills : ${top("k", String)}</span><span>💚 Soins : ${top("heal", repNum)}</span><span>🛡️ Moins de morts : ${safe}</span></div>
    <p class="hint">Soins : ceux portés sur les kills. Pas de dégâts : l'API d'Albion ne les donne presque jamais.</p>`;
}

function repDeaths(a, R){
  if (!R.deaths.length) return `<h4 class="sph">Morts</h4><p class="hint">Aucune mort ANY FIGHT.</p>`;
  return repDet(a, "morts", `Morts (${R.deaths.length})`, "", `<div class="scroll"><table class="ptable"><thead><tr><th>Heure</th><th>Joueur</th><th>Tué par</th><th>Stuff perdu</th><th class="r">IP</th></tr></thead><tbody>
    ${R.deaths.slice().sort((x,y)=>String(x.ts).localeCompare(String(y.ts))).map(d=>`<tr><td>${repTime(d.ts)}</td><td>${esc(d.victim)}</td><td>${esc(d.killer||"?")}${d.killer_guild?` <span class="hint">(${esc(d.killer_guild)})</span>`:""}</td>
      <td><span class="repgear">${["MainHand","OffHand","Head","Armor","Shoes","Cape","Bag","Mount"].map(k=>repImg(d.gear?.[k]?.t, 26)).join("")}</span></td><td class="r">${d.victim_ip||""}</td></tr>`).join("")}</tbody></table></div>`);
}

function repAll(P){
  const ps=[...P.values()].sort((x,y)=>y.k-x.k || x.name.localeCompare(y.name));
  return `<details class="repall"><summary>Tous les joueurs (${ps.length})</summary><div class="scroll"><table class="ptable"><thead><tr><th>Joueur</th><th>Arme</th><th class="r">Batailles</th><th class="r">Kills</th><th class="r">Morts</th><th class="r">Soins</th><th class="r">IP</th></tr></thead><tbody>
    ${ps.map(e=>`<tr><td>${esc(e.name)}</td><td>${e.g?.w?esc(playedLabel(e.g)):'<span class="hint">–</span>'}</td><td class="r">${e.n}</td><td class="r">${e.k}</td><td class="r">${e.d}</td><td class="r">${repNum(e.heal)}</td><td class="r">${e.ip||""}</td></tr>`).join("")}</tbody></table></div></details>`;
}
