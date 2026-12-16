// اتصال صفحات التحصيلي بخادم تمكّن (api.php) على نفس قاعدة البيانات ونفس جلسة الدخول.
// يوفّر نفس طريقة الاستدعاء التي تستخدمها الصفحات: db.rpc(...)، db.from(جدول).select/insert/update/delete، db.auth، db.storage.
(function () {
  const API = (window.TAHSILI_CONFIG && window.TAHSILI_CONFIG.API) || "../api.php";
  let me = null, csrf = null;

  async function getMe(force) {
    if (me && !force) return me;
    const r = await fetch(API + "?action=th_me", { credentials: "same-origin", cache: "no-store" });
    me = await r.json().catch(() => ({ ok: false }));
    csrf = me.csrf || null;
    return me;
  }
  async function send(body, retry) {
    if (!csrf) await getMe(true);
    const json = JSON.stringify(body);
    let opts;
    if (json.length > 60000) {            // طلب كبير (صور الشهادة، إكسل كبير): يرسل كملف
      const fd = new FormData();
      fd.append("action", "th_big");
      fd.append("payload", new Blob([json], { type: "application/json" }), "payload.json");
      opts = { method: "POST", credentials: "same-origin", headers: { "X-CSRF-Token": csrf }, body: fd };
    } else {
      opts = { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf }, body: json };
    }
    let r, j;
    try { r = await fetch(API, opts); j = await r.json(); }
    catch (e) { return { ok: false, message: "تعذر الاتصال بالخادم. تحقق من الإنترنت وحاول مرة أخرى." }; }
    if (r.status === 403 && /انتهت الجلسة/.test(j.message || "") && !retry) { csrf = null; return send(body, true); }
    if (!j.ok) j.status = r.status;
    return j;
  }
  const result = j => j.ok ? { data: j.data === undefined ? null : j.data, error: null, count: j.count ?? null }
                           : { data: null, error: { message: j.message || "تعذر إتمام الطلب", status: j.status }, count: null };

  class Query {
    constructor(table) { this.s = { table, op: "select", filters: [], order: [] }; }
    select(cols, o) { this.s.columns = cols || "*"; if (this.s.op !== "select") this.s.returning = true; if (o) { this.s.count = !!o.count; this.s.head = !!o.head; } return this; }
    insert(rows) { this.s.op = "insert"; this.s.rows = rows; return this; }
    upsert(rows) { this.s.op = "upsert"; this.s.rows = Array.isArray(rows) ? rows : [rows]; return this; }
    update(values) { this.s.op = "update"; this.s.values = values; return this; }
    delete() { this.s.op = "delete"; return this; }
    eq(c, v) { this.s.filters.push([c, "eq", v]); return this; }
    neq(c, v) { this.s.filters.push([c, "neq", v]); return this; }
    ilike(c, v) { this.s.filters.push([c, "ilike", v]); return this; }
    in(c, v) { this.s.filters.push([c, "in", v]); return this; }
    order(c, o) { this.s.order.push([c, !o || o.ascending !== false]); return this; }
    range(a, b) { this.s.range = [a, b]; return this; }
    limit(n) { this.s.limit = n; return this; }
    async run() { return result(await send({ action: "th_table", ...this.s })); }
    then(ok, bad) { return this.run().then(ok, bad); }
  }

  const uploaded = {};
  window.TKDB = {
    api: API,
    me: getMe,
    from: t => new Query(t),
    async rpc(fn, args) { const a = { ...(args || {}) }; delete a.p_token; return result(await send({ action: "th_rpc", fn, args: a })); },
    auth: {
      async getSession() { const m = await getMe(true); return { data: { session: m && m.admin ? { user: { email: "إدارة تمكّن" } } : null } }; },
      async signInWithPassword() { return { error: { message: "ادخل من لوحة إدارة تمكّن." } }; },
      async signOut() { location.href = new URL("../admin.html", location.href).href; return { error: null }; }
    },
    storage: {
      from: () => ({
        async upload(path, file) {
          if (!csrf) await getMe(true);
          const fd = new FormData(); fd.append("action", "th_image_upload"); fd.append("image", file);
          try {
            const r = await fetch(API, { method: "POST", credentials: "same-origin", headers: { "X-CSRF-Token": csrf }, body: fd });
            const j = await r.json();
            if (!j.ok) return { data: null, error: { message: j.message } };
            uploaded[path] = new URL("../" + j.path, location.href).pathname;
            return { data: { path: j.path }, error: null };
          } catch (e) { return { data: null, error: { message: "تعذر رفع الصورة." } }; }
        },
        getPublicUrl(path) { return { data: { publicUrl: uploaded[path] || path } }; }
      })
    }
  };
})();
