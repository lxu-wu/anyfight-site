// ANY FIGHT — Connexion et création de compte : pseudo + mot de passe.
// Un compte se crée avec son personnage en jeu : le serveur vérifie sur l'API Albion qu'il est dans la guilde.
let AUTH_MODE = "login", AUTH_SEQ = 0, AUTH_TIMER = null;
const authCall = (url, body) => sb.call(url, body);

function renderAuth(){
  const su = AUTH_MODE === "signup";
  return `<div class="auth">
    <h2>${su ? "Créer un compte" : "Connexion"}</h2>
    <form class="form" id="authForm">
      <label>Pseudo<input id="laUser" autocomplete="username" minlength="3" maxlength="20" required></label>
      <label>Mot de passe<input type="password" id="laPass" autocomplete="${su ? "new-password" : "current-password"}" minlength="${su ? 8 : 1}" required></label>
      ${su ? `<label>Ton personnage en jeu<input id="laPlayer" autocomplete="off" minlength="3" maxlength="16" required></label><p class="hint" id="laPlayerHint">Réservé aux membres de la guilde ANY FIGHT.</p>` : ""}
      <div id="authMsg"></div>
      <button type="submit" class="primary">${su ? "Créer mon compte" : "Se connecter"}</button>
    </form>
    <button type="button" class="linkbtn" id="laSwitch">${su ? "← J'ai déjà un compte" : "Pas de compte ? En créer un"}</button>
  </div>`;
}
// Recherche du personnage pendant la saisie
async function authDetect(name){
  const hint = document.getElementById("laPlayerHint"); if (!hint) return;
  const my = ++AUTH_SEQ;
  if (name.trim().length < 3){ hint.className = "hint"; hint.textContent = "Réservé aux membres de la guilde ANY FIGHT."; return; }
  hint.className = "hint"; hint.textContent = "Recherche du personnage…";
  const r = await authCall("api/albion/check?name=" + encodeURIComponent(name.trim()));
  if (my !== AUTH_SEQ) return;
  if (!r.found){ hint.className = "hint bad"; hint.textContent = r.error || "Personnage introuvable sur le serveur Europe."; return; }
  hint.className = r.inGuild ? "hint good" : "hint bad";
  hint.textContent = r.inGuild ? `✓ ${r.name} est bien dans ANY FIGHT.` : `✗ ${r.name} n'est pas dans ANY FIGHT${r.guild ? " (guilde : " + r.guild + ")" : " (sans guilde)"}.`;
}
document.addEventListener("click", (e) => {
  if (e.target.id !== "laSwitch") return;
  AUTH_MODE = AUTH_MODE === "login" ? "signup" : "login"; S.authMsg = null;
  const app = document.getElementById("app"); if (app){ app.innerHTML = renderAuth(); updateAuthMsg(); }
});
document.addEventListener("input", (e) => {
  if (e.target.id !== "laPlayer") return;
  clearTimeout(AUTH_TIMER); const v = e.target.value; AUTH_TIMER = setTimeout(() => authDetect(v), 450);
});
document.addEventListener("submit", async (e) => {
  if (e.target.id !== "authForm") return;
  e.preventDefault(); e.stopImmediatePropagation();
  const btn = e.target.querySelector("button[type=submit]"); btn.disabled = true; S.authMsg = null; updateAuthMsg();
  const body = { username: document.getElementById("laUser").value.trim(), password: document.getElementById("laPass").value };
  if (AUTH_MODE === "signup") body.player = document.getElementById("laPlayer").value.trim();
  const r = await authCall(AUTH_MODE === "signup" ? "api/auth/signup" : "api/auth/login", body);
  btn.disabled = false;
  if (r.error){ S.authMsg = { kind: "err", text: r.error }; updateAuthMsg(); return; }
  AUTH_MODE = "login"; sb.auth.signedIn(r.user);
}, true);
