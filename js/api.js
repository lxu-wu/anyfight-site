// ANY FIGHT — Client de données : toutes les lectures et écritures passent par l'API du serveur (server.js).
//   sb.from(table).select().eq().order()…   lecture / écriture d'une table
//   sb.rpc(nom, args)                       fonction calculée côté serveur (semaines, médianes, droits…)
//   sb.auth                                 session (pseudo + mot de passe, cookie de session)
//   sb.storage.from(dossier)                captures (envoi, lien, suppression)
// Ouvert sans serveur (hébergement statique), le site affiche l'aperçu de demo/ en lecture seule.
function createApiClient(){
  const call = async (url, body) => {
    const r = await fetch(url, body === undefined ? { credentials: "same-origin" } : { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const out = await r.json().catch(() => ({ error: "Réponse illisible du serveur." }));
    return r.ok ? out : { error: out.error || "Erreur " + r.status };
  };
  const res = (out) => ({ data: out.error ? null : out.data ?? null, error: out.error ? { message: out.error } : null });
  const ok = (data) => Promise.resolve({ data, error: null });

  function from(table){
    const q = { table, op: "select", filters: [], order: [], select: "*" };
    const f = (op) => (c, v) => { q.filters.push([op, c, v]); return b; };
    const b = {
      select(cols){ q.select = cols || "*"; return b; },
      eq: f("eq"), neq: f("neq"), gt: f("gt"), gte: f("gte"), lt: f("lt"), lte: f("lte"), in: f("in"), is: f("is"), ilike: f("ilike"),
      match(o){ for (const [c, v] of Object.entries(o)) q.filters.push(["eq", c, v]); return b; },
      order(c, o){ q.order.push([c, o?.ascending !== false]); return b; }, limit(n){ q.limit = n; return b; }, range(a, z){ q.range = [a, z]; return b; },
      maybeSingle(){ q.single = true; return b; }, single(){ q.single = true; return b; },
      insert(v){ q.op = "insert"; q.values = v; q.select = null; return b; },
      upsert(v, o){ q.op = "upsert"; q.values = v; q.onConflict = o?.onConflict; q.select = null; return b; },
      update(v){ q.op = "update"; q.values = v; q.select = null; return b; },
      delete(){ q.op = "delete"; q.select = null; return b; },
      then(a, z){ return call("api/q", q).then(res).then(a, z); },
    };
    return b;
  }

  let listener = null, user = null;
  const session = () => (user ? { user } : null);
  const emit = (ev) => listener && setTimeout(() => listener(ev, session()), 0);
  const auth = {
    setUser(u){ user = u ? { id: u.id, identities: [], app_metadata: { provider: "password" } } : null; },
    getUser: () => ok({ user }),
    getSession: () => ok({ session: session() }),
    async signOut(){ await call("api/auth/logout", {}); user = null; emit("SIGNED_OUT"); return { error: null }; },
    signedIn(u){ auth.setUser(u); emit("SIGNED_IN"); },
    onAuthStateChange(cb){
      listener = cb;
      fetch("api/auth/me", { credentials: "same-origin" })
        .then((r) => (r.ok ? r.json() : Promise.reject()))
        .then((d) => { auth.setUser(d.user); emit("INITIAL_SESSION"); })
        .catch(() => { const s = document.createElement("script"); s.src = "demo/mock.js"; document.body.appendChild(s); });
      return { data: { subscription: { unsubscribe(){ listener = null; } } } };
    },
  };
  return {
    from, auth, call,
    rpc: (name, args) => call("api/rpc/" + name, args || {}).then(res),
    storage: { from: (bucket) => {
      // captures (spé, preuves) : rangées par le serveur dans data/files/<dossier>/<chemin>
      const url = (p) => `api/files/${bucket}/${p.split("/").map(encodeURIComponent).join("/")}`;
      const send = async (method, p, body, type) => {
        const r = await fetch(url(p), { method, credentials: "same-origin", headers: type ? { "Content-Type": type } : {}, body });
        if (r.ok) return { data: { path: p }, error: null };
        const o = await r.json().catch(() => ({})); return { data: null, error: { message: o.error || "Erreur " + r.status } };
      };
      return {
        upload: (p, blob, o) => send("PUT", p, blob, o?.contentType || blob.type),
        async remove(list){ for (const p of list){ const r = await send("DELETE", p); if (r.error) return r; } return { data: null, error: null }; },
        createSignedUrl: (p) => ok({ signedUrl: url(p) }),
        createSignedUrls: (list) => ok(list.map((p) => ({ path: p, signedUrl: url(p) }))),
      };
    } },
  };
}
