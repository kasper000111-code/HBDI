// تبويب «📈 الفصول والأسئلة» في صفحة الموجه:
// مقارنة الفصول في كل مادة، أكثر الأسئلة خطأً (مع أكثر خيار خاطئ)، وموعد اختبار التحصيلي (يظهر للطلاب عدًّا تنازليًا).
(function () {
  const T = window.Tahsili;
  const db = T.client();
  const $ = id => document.getElementById(id);
  const esc = T.escapeHtml;
  if (!db || !$("area")) return;

  const GRADES = ["الأول الثانوي", "الثاني الثانوي", "الثالث الثانوي"];
  const SUBJ = T.SUBJECTS;
  const pct = (c, n) => n ? Math.round(100 * c / n) : null;

  const tabsBar = document.querySelector("#area .tabs");
  const btn = document.createElement("button");
  btn.type = "button"; btn.dataset.tab = "insightsTab"; btn.textContent = "📈 الفصول والأسئلة";
  tabsBar.append(btn);
  const box = document.createElement("div");
  box.className = "tab hidden"; box.id = "insightsTab";
  tabsBar.after(box);
  btn.addEventListener("click", () => {
    document.querySelectorAll("#area .tabs button").forEach(x => x.classList.toggle("active", x === btn));
    document.querySelectorAll("#area .tab").forEach(t => t.classList.toggle("hidden", t !== box));
    draw();
  });
  tabsBar.querySelectorAll("button").forEach(b => { if (b !== btn) b.addEventListener("click", () => box.classList.add("hidden")); });

  const style = document.createElement("style");
  style.textContent = `
    .cmpTbl td.best{background:#e6f6ec;color:#0f7a3c;font-weight:800}
    .cmpTbl td.worst{background:#fdecec;color:#a42c3a;font-weight:800}
    .missQ{max-width:520px;white-space:normal;line-height:1.7}
    .wrongBar{display:inline-block;height:8px;border-radius:5px;background:#dc2626;vertical-align:middle;margin-left:6px}
    .dateRow{display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end}
    .dateRow label{display:flex;flex-direction:column;gap:4px;font-size:14px}`;
  document.head.appendChild(style);

  let grade = "", subject = "";

  async function draw() {
    box.innerHTML = `<div class="card"><p class="muted">جارٍ التحميل…</p></div>`;
    try {
      const [set, cmp, miss] = await Promise.all([
        db.from("app_settings").select("key,value"),
        db.rpc("counselor_class_compare", { p_grade: grade || null }),
        db.rpc("counselor_most_missed", { p_subject: subject || null, p_grade: grade || null, p_limit: 20 })
      ]);
      for (const r of [set, cmp, miss]) if (r.error) throw r.error;
      const S = Object.fromEntries((set.data || []).map(r => [r.key, r.value]));

      // جدول المقارنة: فصل × مادة
      const classes = {};
      for (const r of cmp.data || []) {
        const c = classes[r.class_name] ||= { name: r.class_name, students: 0, s: {}, n: 0, c: 0 };
        c.s[r.subject] = [r.correct, r.answered]; c.students = Math.max(c.students, r.students); c.n += r.answered; c.c += r.correct;
      }
      const rows = Object.values(classes).sort((a, b) => a.name.localeCompare(b.name, "ar"));
      const cols = [...Object.keys(SUBJ), "all"];
      const val = (r, k) => k === "all" ? pct(r.c, r.n) : (r.s[k] ? pct(r.s[k][0], r.s[k][1]) : null);
      const ext = {};
      cols.forEach(k => { const v = rows.map(r => val(r, k)).filter(x => x != null); ext[k] = v.length > 1 ? [Math.max(...v), Math.min(...v)] : null; });
      const cell = (r, k) => { const v = val(r, k); if (v == null) return `<td class="muted">—</td>`;
        const e = ext[k]; const cls = e && e[0] !== e[1] ? (v === e[0] ? "best" : v === e[1] ? "worst" : "") : "";
        return `<td class="${cls}">${v}%</td>`; };

      box.innerHTML = `
        <div class="card noPrintEx">
          <h3 style="margin-top:0">⏳ موعد اختبار التحصيلي</h3>
          <p class="muted" style="margin-top:0">يظهر للطلاب في الرئيسية: «باقي N يوم على اختبار التحصيلي». اتركه فارغًا لإخفائه.</p>
          <div class="dateRow">
            <label>التاريخ (ميلادي)<input type="date" id="inDate" value="${esc(S.tahsili_exam_date || "")}"></label>
            <label style="flex:1;min-width:220px">الاسم الظاهر للطلاب<input type="text" id="inLabel" maxlength="80" placeholder="اختبار التحصيلي" value="${esc(S.tahsili_exam_label || "")}"></label>
            <button type="button" id="inSave">حفظ الموعد</button><span class="muted" id="inMsg"></span>
          </div>
        </div>
        <div class="card">
          <div class="row between" style="flex-wrap:wrap;gap:10px">
            <h3 style="margin:0">📈 مقارنة الفصول</h3>
            <div class="noPrintEx" style="display:flex;gap:8px;flex-wrap:wrap">
              <select id="inGrade" style="width:auto"><option value="">كل الصفوف</option>${GRADES.map(g => `<option ${g === grade ? "selected" : ""}>${g}</option>`).join("")}</select>
              <button type="button" class="secondary" id="inPrint">🖨️ طباعة</button>
            </div>
          </div>
          <p class="muted">نسبة الإجابات الصحيحة لكل فصل في كل مادة، من كل التدريبات والاختبارات. 🟩 الأعلى في العمود، 🟥 الأدنى.</p>
          ${rows.length ? `<div style="overflow:auto"><table class="cmpTbl"><tr><th>الفصل</th><th>الطلاب</th>${Object.values(SUBJ).map(s => `<th>${s}</th>`).join("")}<th>الكل</th><th>الأسئلة المحلولة</th></tr>
            ${rows.map(r => `<tr><td><b>${esc(r.name)}</b></td><td>${r.students}</td>${cols.map(k => cell(r, k)).join("")}<td>${r.n}</td></tr>`).join("")}</table></div>`
          : `<p class="muted">لا توجد إجابات بعد.</p>`}
        </div>
        <div class="card">
          <div class="row between" style="flex-wrap:wrap;gap:10px">
            <h3 style="margin:0">❌ أكثر الأسئلة خطأً</h3>
            <select id="inSubj" class="noPrintEx" style="width:auto"><option value="">كل المواد</option>${Object.entries(SUBJ).map(([k, v]) => `<option value="${k}" ${k === subject ? "selected" : ""}>${v}</option>`).join("")}</select>
          </div>
          <p class="muted">أسئلة أجاب عليها 3 طلاب على الأقل، مرتبة بنسبة الخطأ. «الخيار الخاطئ الأكثر» يوضح الفهم الخاطئ المنتشر، فيساعدك تشرح الفكرة في الحصة.</p>
          ${(miss.data || []).length ? `<div style="overflow:auto"><table><tr><th>#</th><th>السؤال</th><th>المادة · المهارة</th><th>نسبة الخطأ</th><th>الصحيح</th><th>الخيار الخاطئ الأكثر</th></tr>
            ${miss.data.map((q, i) => { const w = pct(q.wrong, q.answered);
              return `<tr><td>${i + 1}</td><td class="missQ">${esc(String(q.text).slice(0, 220))}<div class="muted" style="font-size:12px">رقم السؤال ${q.question_id}</div></td>
                <td>${esc(SUBJ[q.subject] || q.subject)}<div class="muted" style="font-size:13px">${esc(q.skill || "")}</div></td>
                <td><span class="wrongBar" style="width:${Math.max(6, w * .7)}px"></span>${w}% <small class="muted">(${q.wrong} من ${q.answered})</small></td>
                <td><b>${T.LETTERS[q.correct] || ""}</b></td>
                <td>${q.top_wrong ? `<b style="color:#a42c3a">${T.LETTERS[q.top_wrong]}</b> <small class="muted">(${q.top_wrong_n === 1 ? "طالب واحد" : q.top_wrong_n === 2 ? "طالبان" : q.top_wrong_n + " طلاب"})</small>` : "—"}</td></tr>`; }).join("")}
          </table></div>` : `<p class="muted">لا توجد أسئلة كافية بعد.</p>`}
        </div>`;
      $("inGrade").onchange = e => { grade = e.target.value; draw(); };
      $("inSubj").onchange = e => { subject = e.target.value; draw(); };
      $("inPrint").onclick = () => window.print();
      $("inSave").onclick = async () => {
        const d = $("inDate").value, l = $("inLabel").value.trim();
        $("inMsg").textContent = "…";
        const r = await db.from("app_settings").upsert([{ key: "tahsili_exam_date", value: d || null }, { key: "tahsili_exam_label", value: l || null }]);
        $("inMsg").textContent = r.error ? r.error.message : (d ? "✔ تم الحفظ، ويظهر للطلاب الآن." : "✔ أُخفي العد التنازلي.");
      };
    } catch (e) {
      box.innerHTML = `<div class="card"><p class="error">${esc(/counselor_|app_settings/.test(e.message || "") ? "نفّذ ملف upgrade-tamakkon-exams.sql المحدّث في Supabase أولًا." : (e.message || e))}</p></div>`;
    }
  }
})();
