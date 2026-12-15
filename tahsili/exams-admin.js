// تبويب «الاختبارات والأوائل» في صفحة الموجه
// اختبار الأسبوع بضغطة، لوحة الأوائل (أول 10 بالأخضر، من كرّر بالأحمر مع عدد التكرار)، طباعة وإكسل ونسخ للواتساب.
(function () {
  const T = window.Tahsili;
  const db = T.client();
  const $ = id => document.getElementById(id);
  const esc = T.escapeHtml;
  if (!db || !$("area")) return;

  const GRADES = ["الأول الثانوي", "الثاني الثانوي", "الثالث الثانوي"];
  const TOP = 10;
  let bank = [], exams = [], counts = {};

  // ---------- الواجهة ----------
  const tabsBar = document.querySelector("#area .tabs");
  const btn = document.createElement("button");
  btn.type = "button"; btn.dataset.tab = "examsTab"; btn.textContent = "🏆 الاختبارات والأوائل";
  tabsBar.prepend(btn);
  const box = document.createElement("div");
  box.className = "tab hidden"; box.id = "examsTab";
  tabsBar.after(box);
  btn.addEventListener("click", () => {
    document.querySelectorAll("#area .tabs button").forEach(x => x.classList.toggle("active", x === btn));
    document.querySelectorAll("#area .tab").forEach(t => t.classList.toggle("hidden", t !== box));
    showList();
  });
  // أي تبويب آخر يخفي هذا التبويب
  tabsBar.querySelectorAll("button:not([data-tab=examsTab])").forEach(b => b.addEventListener("click", () => box.classList.add("hidden")));

  const style = document.createElement("style");
  style.textContent = `
    .exGrid2{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px}
    .weekCard{border:2px solid #f1c75b;background:linear-gradient(135deg,#fffaf0,#fff)}
    tr.top td{background:#e6f6ec}
    tr.top td.rk{color:#0f7a3c;font-weight:900}
    tr.rep td{background:#fdecec;color:#a42c3a}
    .rkBadge{display:inline-block;min-width:28px;text-align:center;border-radius:14px;padding:2px 8px;background:#0f7a3c;color:#fff;font-weight:900}
    .repBadge{display:inline-block;border-radius:14px;padding:2px 8px;background:#a42c3a;color:#fff;font-weight:700;font-size:13px}
    .legend span{display:inline-block;margin-left:14px}
    @media print{.noPrintEx{display:none!important}}`;
  document.head.appendChild(style);

  // ---------- أدوات التاريخ (بتوقيت السعودية) ----------
  const RIYADH = 3 * 3600 * 1000;
  function saudiWeek(d = new Date()) {
    const r = new Date(d.getTime() + RIYADH);                 // «ساعة الرياض» داخل UTC
    const start = Date.UTC(r.getUTCFullYear(), r.getUTCMonth(), r.getUTCDate() - r.getUTCDay());
    return { start: new Date(start - RIYADH), end: new Date(start + 7 * 864e5 - 1000 - RIYADH) };
  }
  const fmt = d => new Date(d).toLocaleString("ar-SA", { timeZone: "Asia/Riyadh", weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
  const fmtDay = d => new Date(d).toLocaleDateString("ar-SA-u-ca-gregory", { timeZone: "Asia/Riyadh", day: "numeric", month: "numeric", year: "numeric" });
  const mmss = s => s == null ? "—" : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  const toLocalInput = d => { const r = new Date(new Date(d).getTime() + RIYADH); return r.toISOString().slice(0, 16); };
  const fromLocalInput = v => new Date(new Date(v + ":00Z").getTime() - RIYADH);
  const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  async function loadAll() {
    const [q, ex, ct] = await Promise.all([
      T.loadQuestions(),
      db.from("exams").select("*").order("created_at", { ascending: false }).limit(100),
      db.rpc("counselor_exam_counts")
    ]);
    if (ex.error) throw new Error(/exams/.test(ex.error.message) ? "نفّذ ملف upgrade-tamakkon-exams.sql في Supabase أولًا." : ex.error.message);
    bank = q.questions;
    exams = ex.data;
    counts = Object.fromEntries((ct.data || []).map(c => [c.exam_id, c]));
  }

  // يختار أسئلة عشوائية، ويتجنب أسئلة الاختبارات الأخيرة إن أمكن
  function pickQuestions(subjects, perSubject) {
    const recent = new Set(exams.slice(0, 3).flatMap(e => e.question_ids.map(String)));
    const out = [];
    for (const s of subjects) {
      const all = bank.filter(q => q.subject === s);
      const fresh = shuffle(all.filter(q => !recent.has(String(q.id))));
      const old = shuffle(all.filter(q => recent.has(String(q.id))));
      out.push(...fresh.concat(old).slice(0, perSubject).map(q => q.id));
    }
    return out;
  }

  // ---------- القائمة ----------
  async function showList() {
    box.innerHTML = `<div class="card"><p class="muted">جارٍ التحميل…</p></div>`;
    try { await loadAll(); } catch (e) { box.innerHTML = `<div class="card"><p class="error">${esc(e.message)}</p></div>`; return; }
    const wk = saudiWeek();
    const bySub = Object.keys(T.SUBJECTS).map(k => `${T.SUBJECTS[k]}: <b>${bank.filter(q => q.subject === k).length}</b>`).join(" · ");
    box.innerHTML = `
      <div class="card weekCard">
        <h2 style="margin-top:0">⚡ اختبار هذا الأسبوع</h2>
        <p class="muted">بضغطة واحدة: أسئلة عشوائية من المواد الأربع، نفس الأسئلة لكل طلاب الصف بترتيب مختلف، ويُفتح الآن ويُغلق نهاية السبت ${fmtDay(wk.end)}. الأوائل يظهرون مباشرة في القائمة تحت.</p>
        <div class="exGrid2">
          <label class="field"><span>الصف</span><select id="wkGrade">${GRADES.map(g => `<option ${g === "الثالث الثانوي" ? "selected" : ""}>${g}</option>`).join("")}<option value="">كل الصفوف</option></select></label>
          <label class="field"><span>أسئلة لكل مادة</span><input type="number" id="wkPer" value="5" min="1" max="50"/></label>
          <label class="field"><span>ثوانٍ لكل سؤال</span><input type="number" id="wkSec" value="50" min="10" max="600"/></label>
        </div>
        <p class="muted" style="font-size:13px">بنك الأسئلة الآن: ${bySub}</p>
        <div class="row"><button type="button" id="wkCreate" class="btn-lg">⚡ إنشاء اختبار هذا الأسبوع</button></div>
        <div id="wkMsg"></div>
      </div>
      <details class="card"><summary style="cursor:pointer;font-weight:700">➕ اختبار مخصص (مادة واحدة أو مواعيد أخرى)</summary>
        <div class="exGrid2" style="margin-top:12px">
          <label class="field"><span>العنوان</span><input type="text" id="cuTitle" placeholder="مثل: اختبار الكيمياء العضوية"/></label>
          <label class="field"><span>المادة</span><select id="cuSubject"><option value="">كل المواد</option>${Object.entries(T.SUBJECTS).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select></label>
          <label class="field"><span>عدد الأسئلة</span><input type="number" id="cuCount" value="20" min="1" max="200"/></label>
          <label class="field"><span>الصف</span><select id="cuGrade">${GRADES.map(g => `<option ${g === "الثالث الثانوي" ? "selected" : ""}>${g}</option>`).join("")}<option value="">كل الصفوف</option></select></label>
          <label class="field"><span>ثوانٍ لكل سؤال</span><input type="number" id="cuSec" value="50" min="10" max="600"/></label>
          <label class="field"><span>يُفتح</span><input type="datetime-local" id="cuOpen" value="${toLocalInput(new Date())}"/></label>
          <label class="field"><span>يُغلق</span><input type="datetime-local" id="cuClose" value="${toLocalInput(wk.end)}"/></label>
        </div>
        <div class="row"><button type="button" id="cuCreate">إنشاء الاختبار</button></div><div id="cuMsg"></div>
      </details>
      <div class="card">
        <div class="row space" style="margin-top:0"><h2 style="margin:0">الاختبارات</h2><a class="btn secondary" href="certificate.html" target="_blank" id="certBlank">🎖️ شهادة تقدير فارغة</a></div>
        ${exams.length ? `<div style="overflow:auto"><table>
          <tr><th>الاختبار</th><th>الصف</th><th>الأسئلة</th><th>الموعد</th><th>المشاركون</th><th>الحالة</th><th></th></tr>
          ${exams.map(e => { const c = counts[e.id] || { students: 0, attempts: 0 }; const open = e.is_active && new Date() >= new Date(e.opens_at) && new Date() <= new Date(e.closes_at);
            return `<tr><td><b>${esc(e.title)}</b><div class="muted" style="font-size:13px">${e.subject ? T.SUBJECTS[e.subject] : "كل المواد"}</div></td>
              <td>${esc(e.grade || "كل الصفوف")}</td><td>${e.question_ids.length}</td>
              <td style="font-size:13px">${fmt(e.opens_at)}<br>← ${fmt(e.closes_at)}</td>
              <td>${c.students}${c.attempts > c.students ? `<div class="lv-weak" style="font-size:12px">+${c.attempts - c.students} تكرار</div>` : ""}</td>
              <td>${open ? `<span class="lv-strong">مفتوح</span>` : e.is_active ? `<span class="muted">${new Date() < new Date(e.opens_at) ? "لم يبدأ" : "انتهى"}</span>` : `<span class="lv-weak">موقوف</span>`}</td>
              <td style="white-space:nowrap"><button type="button" data-board="${e.id}">🏆 الأوائل</button>
                <button type="button" class="secondary" data-qs="${e.id}">📝 الأسئلة</button>
                <button type="button" class="secondary" data-tg="${e.id}">${e.is_active ? "إيقاف" : "تفعيل"}</button>
                <button type="button" class="danger" data-del="${e.id}">حذف</button></td></tr>`; }).join("")}
        </table></div>` : `<p class="muted">لا توجد اختبارات بعد. ابدأ بـ «اختبار هذا الأسبوع».</p>`}
      </div>`;

    $("wkCreate").onclick = async () => {
      const grade = $("wkGrade").value || null, per = Math.max(1, +$("wkPer").value || 5);
      const same = exams.find(e => e.grade === grade && new Date(e.opens_at) >= wk.start && new Date(e.opens_at) <= wk.end && /^اختبار الأسبوع/.test(e.title));
      if (same && !confirm(`يوجد «${same.title}» لهذا الصف هذا الأسبوع. إنشاء اختبار آخر؟`)) return;
      const ids = pickQuestions(Object.keys(T.SUBJECTS), per);
      if (!ids.length) return msg("wkMsg", "لا توجد أسئلة في البنك.");
      await create({ title: `اختبار الأسبوع — ${grade || "كل الصفوف"} — ${fmtDay(wk.start)}`, subject: null, grade, question_ids: ids,
        seconds_per_q: +$("wkSec").value || 50, opens_at: new Date().toISOString(), closes_at: wk.end.toISOString() }, "wkMsg");
    };
    $("cuCreate").onclick = async () => {
      const subject = $("cuSubject").value || null, n = Math.max(1, +$("cuCount").value || 20);
      const subs = subject ? [subject] : Object.keys(T.SUBJECTS);
      let ids = pickQuestions(subs, subject ? n : Math.ceil(n / subs.length));
      ids = shuffle(ids).slice(0, n);
      if (!ids.length) return msg("cuMsg", "لا توجد أسئلة لهذه المادة.");
      const open = fromLocalInput($("cuOpen").value), close = fromLocalInput($("cuClose").value);
      if (!(close > open)) return msg("cuMsg", "موعد الإغلاق يجب أن يكون بعد موعد الفتح.");
      await create({ title: $("cuTitle").value.trim() || `اختبار ${subject ? T.SUBJECTS[subject] : "شامل"} — ${fmtDay(open)}`, subject,
        grade: $("cuGrade").value || null, question_ids: ids, seconds_per_q: +$("cuSec").value || 50,
        opens_at: open.toISOString(), closes_at: close.toISOString() }, "cuMsg");
    };
    box.querySelectorAll("[data-board]").forEach(b => b.onclick = () => showBoard(+b.dataset.board));
    $("certBlank").onclick = () => sessionStorage.removeItem("najm_cert_people");
    box.querySelectorAll("[data-qs]").forEach(b => b.onclick = () => showQuestions(+b.dataset.qs));
    box.querySelectorAll("[data-tg]").forEach(b => b.onclick = async () => {
      const e = exams.find(x => x.id === +b.dataset.tg);
      const { error } = await db.from("exams").update({ is_active: !e.is_active }).eq("id", e.id);
      if (error) alert(error.message); else showList();
    });
    box.querySelectorAll("[data-del]").forEach(b => b.onclick = async () => {
      if (!confirm("حذف الاختبار؟ تبقى نتائج الطلاب في سجلاتهم وتقاريرهم، لكن تختفي لوحة أوائله.")) return;
      const { error } = await db.from("exams").delete().eq("id", +b.dataset.del);
      if (error) alert(error.message); else showList();
    });
  }
  function msg(id, text, ok) { const el = $(id); if (el) { el.className = ok ? "success" : "error"; el.textContent = text; } }
  async function create(row, msgId) {
    const { error } = await db.from("exams").insert(row);
    if (error) return msg(msgId, "لم يُنشأ: " + error.message);
    await showList();
    msg("wkMsg", `تم إنشاء «${row.title}» (${row.question_ids.length} سؤال). يظهر الآن للطلاب في صفحتهم الرئيسية.`, true);
  }

  // ---------- أسئلة الاختبار + استبدال ----------
  async function showQuestions(id) {
    const e = exams.find(x => x.id === id);
    const byId = Object.fromEntries(bank.map(q => [String(q.id), q]));
    const started = (counts[id] || {}).attempts > 0;
    box.innerHTML = `<div class="card">
      <div class="row space" style="margin-top:0"><h2 style="margin:0">أسئلة: ${esc(e.title)}</h2><button type="button" class="secondary" id="qBack">→ رجوع</button></div>
      ${started ? `<p class="notice">بدأ ${counts[id].students} طالبًا هذا الاختبار. استبدال سؤال الآن يجعل المقارنة غير عادلة بينهم.</p>` : ""}
      <div style="overflow:auto"><table><tr><th>#</th><th>المادة</th><th>السؤال</th><th>الإجابة</th><th></th></tr>
      ${e.question_ids.map((qid, i) => { const q = byId[String(qid)] || {}; return `<tr><td>${i + 1}</td><td>${esc(T.SUBJECTS[q.subject] || "؟")}</td>
        <td>${q.image_url ? "[صورة] " : ""}${esc(q.text || (q.id ? "" : "سؤال محذوف"))}</td><td>${T.LETTERS[q.correct] || ""}</td>
        <td><button type="button" class="secondary" data-swap="${i}">🔄 استبدال</button></td></tr>`; }).join("")}
      </table></div></div>`;
    $("qBack").onclick = showList;
    box.querySelectorAll("[data-swap]").forEach(b => b.onclick = async () => {
      const i = +b.dataset.swap, old = byId[String(e.question_ids[i])];
      const used = new Set(e.question_ids.map(String));
      const pool = shuffle(bank.filter(q => (!old || q.subject === old.subject) && !used.has(String(q.id))));
      if (!pool.length) return alert("لا يوجد سؤال آخر من نفس المادة في البنك.");
      const ids = e.question_ids.slice(); ids[i] = pool[0].id;
      const { error } = await db.from("exams").update({ question_ids: ids }).eq("id", id);
      if (error) return alert(error.message);
      e.question_ids = ids; showQuestions(id);
    });
  }

  // ---------- لوحة الأوائل ----------
  function rankRows(rows) {
    const once = rows.filter(r => r.attempts === 1).sort((a, b) => b.first_correct - a.first_correct || (a.first_seconds ?? 1e9) - (b.first_seconds ?? 1e9) || new Date(a.first_at) - new Date(b.first_at));
    let rank = 0, prev = null;
    once.forEach((r, i) => { const key = r.first_correct + "|" + r.first_seconds; if (key !== prev) rank = i + 1; r.tie = key === prev; prev = key; r.rank = rank; r.top = rank <= TOP; });
    const rep = rows.filter(r => r.attempts > 1).sort((a, b) => b.attempts - a.attempts || b.first_correct - a.first_correct);
    return { once, rep };
  }
  async function showBoard(id) {
    const e = exams.find(x => x.id === id);
    box.innerHTML = `<div class="card"><p class="muted">جارٍ التحميل…</p></div>`;
    const { data, error } = await db.rpc("counselor_exam_board", { p_exam_id: id });
    if (error) { box.innerHTML = `<div class="card"><p class="error">${esc(error.message)}</p></div>`; return; }
    const classes = [...new Set(data.map(r => r.class_name || ""))].sort();
    let cls = "";
    const draw = () => {
      const rows = data.filter(r => !cls || (r.class_name || "") === cls);
      const { once, rep } = rankRows(rows);
      const pctOf = r => r.total ? Math.round(r.first_correct / r.total * 100) : 0;
      box.innerHTML = `<div class="card report">
        <div class="row space noPrintEx" style="margin-top:0">
          <button type="button" class="secondary" id="bBack">→ رجوع</button>
          <div class="row" style="margin:0">
            <select id="bClass" style="width:auto"><option value="">كل الفصول</option>${classes.filter(Boolean).map(c => `<option ${c === cls ? "selected" : ""}>${esc(c)}</option>`).join("")}</select>
            <button type="button" id="bPrint">🖨️ طباعة</button>
            <button type="button" class="secondary" id="bXlsx">⬇️ Excel</button>
            <button type="button" class="secondary" id="bCopy">📋 نسخ الأوائل (واتساب)</button>
            <button type="button" class="secondary" id="bCert">🎖️ شهادات الأوائل</button>
          </div>
        </div>
        <div class="brandHead" style="justify-content:flex-start;margin-top:10px"><img src="logo.svg" alt="" style="width:34px;height:34px"/><b>منصة النجم — أوائل التحصيلي</b></div>
        <h2 style="margin:8px 0 2px">🏆 ${esc(e.title)}${cls ? " — فصل " + esc(cls) : ""}</h2>
        <p class="muted" style="margin-top:0">${e.question_ids.length} سؤال · ${fmt(e.opens_at)} ← ${fmt(e.closes_at)} · شارك ${rows.length} طالبًا</p>
        <p class="legend" style="font-size:14px"><span>🟩 أول ${TOP} (الأعلى درجة ثم الأسرع، بمحاولة واحدة)</span><span>🟥 كرّر الاختبار: لا يدخل الترتيب</span></p>
        ${rows.length ? `<div style="overflow:auto"><table>
          <tr><th>المركز</th><th>الاسم</th><th>الفصل</th><th>الدرجة</th><th>النسبة</th><th>الزمن</th><th>وقت الاختبار</th><th>المحاولات</th></tr>
          ${once.map(r => `<tr class="${r.top ? "top" : ""}"><td class="rk">${r.top ? `<span class="rkBadge">${r.rank}</span>` : r.rank}${r.tie ? " مكرر" : ""}</td><td><b>${esc(r.full_name)}</b></td><td>${esc(r.class_name || "")}</td>
            <td>${r.first_correct}/${r.total}</td><td>${pctOf(r)}%</td><td>${mmss(r.first_seconds)}</td><td style="font-size:13px">${fmt(r.first_at)}</td><td>1</td></tr>`).join("")}
          ${rep.map(r => `<tr class="rep"><td>—</td><td><b>${esc(r.full_name)}</b></td><td>${esc(r.class_name || "")}</td>
            <td>${r.first_correct}/${r.total}</td><td>${pctOf(r)}%</td><td>${mmss(r.first_seconds)}</td><td style="font-size:13px">${fmt(r.first_at)}</td>
            <td><span class="repBadge">تكرر ${r.attempts === 2 ? "مرتين" : r.attempts + " مرات"}</span></td></tr>`).join("")}
        </table></div>` : `<p class="muted">لم يؤدِّ أحد هذا الاختبار بعد.</p>`}
      </div>`;
      $("bBack").onclick = showList;
      $("bClass").onchange = ev => { cls = ev.target.value; draw(); };
      $("bPrint").onclick = () => window.print();
      $("bCert").onclick = () => {
        const PL = ["الأول", "الثاني", "الثالث"];
        const top3 = once.filter(r => r.rank <= 3).map(r => ({ student_id: r.student_id, exam_id: e.id, name: r.full_name, grade: r.grade || "", cls: r.class_name || "",
          place: "المركز " + PL[r.rank - 1] + (r.tie ? " مكرر" : ""), score: pctOf(r) + "%", occasion: e.title.split(" — ").filter(x => !/ثانوي/.test(x)).join(" بتاريخ ") }));
        if (!top3.length) return alert("لا يوجد أوائل في هذا الاختبار بعد.");
        sessionStorage.setItem("najm_cert_people", JSON.stringify(top3));
        window.open("certificate.html", "_blank");
      };
      $("bCopy").onclick = async () => {
        const medal = r => ["🥇", "🥈", "🥉"][r.rank - 1] || `${r.rank}.`;
        const text = `🏆 أوائل ${e.title}${cls ? " — فصل " + cls : ""}\n` + once.filter(r => r.top).map(r => `${medal(r)} ${r.full_name}${r.class_name ? " (" + r.class_name + ")" : ""} — ${pctOf(r)}% في ${mmss(r.first_seconds)}`).join("\n") + "\n\nمبروك للجميع 🌟";
        try { await navigator.clipboard.writeText(text); $("bCopy").textContent = "✔ تم النسخ"; } catch { prompt("انسخ النص:", text); }
      };
      $("bXlsx").onclick = () => {
        if (!window.XLSX) return alert("تعذر تحميل أداة Excel.");
        const head = ["المركز", "الاسم", "الفصل", "الصف", "الدرجة", "من", "النسبة %", "الزمن (دقيقة:ثانية)", "وقت الاختبار", "عدد المحاولات", "الحالة"];
        const line = (r, rk, st) => [rk, r.full_name, r.class_name || "", r.grade || "", r.first_correct, r.total, pctOf(r), mmss(r.first_seconds), fmt(r.first_at), r.attempts, st];
        const aoa = [head, ...once.map(r => line(r, r.rank + (r.tie ? " مكرر" : ""), r.top ? `من أول ${TOP}` : "")), ...rep.map(r => line(r, "—", `مكرر (${r.attempts === 2 ? "مرتين" : r.attempts + " مرات"})`))];
        const ws = XLSX.utils.aoa_to_sheet(aoa); ws["!cols"] = [8, 28, 10, 14, 8, 6, 8, 12, 26, 10, 18].map(w => ({ wch: w }));
        const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, "الأوائل");
        XLSX.writeFile(wb, `أوائل-${e.title.replace(/[\\/:*?"<>|]/g, "-")}${cls ? "-" + cls.replace(/[\\/]/g, "-") : ""}.xlsx`);
      };
    };
    draw();
  }
})();
