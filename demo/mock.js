// Aperçu en lecture seule, quand le site est ouvert sans serveur (hébergement statique) : données lues dans fixtures.json
(async () => {
  const F = await (await fetch("demo/fixtures.json")).json();
  const T = F.tables;
  // colonnes date exportées en horodatage : on les ramène à AAAA-MM-JJ
  for (const rows of Object.values(T)) for (const r of rows) for (const k in r) if (typeof r[k] === "string" && /^\d{4}-\d{2}-\d{2}T00:00:00\.000Z$/.test(r[k])) r[k] = r[k].slice(0, 10);
  const ok = (data) => Promise.resolve({ data, error: null });
  function query(t) {
    let rows = () => (T[t] || []).slice(), filters = [], order = [], lim = null, range = null, single = false, op = "select";
    const q = {
      select() { return q; }, eq(c, v) { filters.push(r => String(r[c]) === String(v)); return q; }, neq(c, v) { filters.push(r => String(r[c]) !== String(v)); return q; },
      gte(c, v) { filters.push(r => r[c] >= v); return q; }, lte(c, v) { filters.push(r => r[c] <= v); return q; }, in(c, v) { filters.push(r => v.map(String).includes(String(r[c]))); return q; },
      not() { return q; }, ilike() { return q; }, is() { return q; },
      order(c, o) { order.push([c, o?.ascending !== false]); return q; }, limit(n) { lim = n; return q; }, range(a, b) { range = [a, b]; return q; },
      maybeSingle() { single = true; return q; }, single() { single = true; return q; },
      insert() { op = "w"; return q; }, update() { op = "w"; return q; }, upsert() { op = "w"; return q; }, delete() { op = "w"; return q; },
      then(res, rej) {
        if (op === "w") return Promise.resolve({ data: null, error: null }).then(res, rej);
        let out = rows().filter(r => filters.every(f => f(r)));
        for (const [c, asc] of order.slice().reverse()) out.sort((a, b) => (a[c] > b[c] ? 1 : a[c] < b[c] ? -1 : 0) * (asc ? 1 : -1));
        if (range) out = out.slice(range[0], range[1] + 1); if (lim) out = out.slice(0, lim);
        return Promise.resolve({ data: single ? (out[0] ?? null) : out, error: null }).then(res, rej);
      },
    };
    return q;
  }
  sb.from = query;
  const wsorted = () => (T.weeks||[]).slice().sort((a,b)=>a.id<b.id?1:-1);
  const strip = (o,k) => { const { [k]:_x, ...r } = o; return r; };
  const heavy = (n) => wsorted().slice(0,Math.max(n||1,1)).map(w=>({id:w.id, players:Object.fromEntries(Object.entries(w.players||{}).map(([k,v])=>[k,strip(v,"g")]))}));
  const gear = (n) => wsorted().slice(0,Math.max(n||1,1)).map(w=>({id:w.id, gear:Object.fromEntries(Object.entries(w.players||{}).filter(([,v])=>v.g).map(([k,v])=>[k,v.g]))}));
  const rpc0 = (name, args) => name==="weeks_heavy" ? ok(heavy(args?.k)) : name==="weeks_gear" ? ok(gear(args?.k)) : null;
  sb.rpc = (name, args) => rpc0(name, args) || (name==="weeks_slim" ? ok((T.weeks||[]).slice().sort((a,b)=>a.id<b.id?-1:1).map(w=>({...w, players:Object.fromEntries(Object.entries(w.players||{}).map(([k,v])=>{ const {w:_w,r:_r,s:_s,g:_g,...rest}=v; return [k,rest]; })), has_gear:Object.values(w.players||{}).some(v=>v.g)}))) : ok(F.rpc[name] ?? null));
  sb.storage.from = () => ({ createSignedUrls: () => ok([]), createSignedUrl: () => ok({ signedUrl: "" }), upload: () => ok({}), remove: () => ok({}) });
  const user = { id: F.owner, email: "owner@demo.test", identities: [], app_metadata: { provider: "email" } };
  sb.auth.getUser = () => ok({ user });
  window.__demo = true;
  await handleSession({ user });
})();
