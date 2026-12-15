// منصة النجم — تطبيق الطالب
(function () {
  const T = window.Tahsili;
  const S = T.student;
  const $ = id => document.getElementById(id);
  const esc = T.escapeHtml;
  const SECONDS_PER_Q = 50;
  const SECTION_SIZE = 25;
  const FULL_SECTIONS = 4;
  const EXAM_KEY = "najm_exam_v1";
  const PRACTICE_KEY = "najm_practice_v1";
  const COLORS = { math: "var(--math)", physics: "var(--physics)", chemistry: "var(--chemistry)", biology: "var(--biology)" };
  const MODE_NAMES = { practice: "تدريب", mock: "محاكي الاختبار", bank: "تدريب على الأخطاء", exam: "اختبار الموجه" };
  const AVATARS = ["🧑‍🎓", "👨‍🎓", "👩‍🎓", "🦁", "🦅", "🐎", "🚀", "🌟"];
  const CITIES = ["الرياض", "جدة", "مكة المكرمة", "المدينة المنورة", "الدمام", "الخبر", "الظهران", "الأحساء", "القطيف", "الجبيل",
    "الطائف", "تبوك", "بريدة", "عنيزة", "حائل", "أبها", "خميس مشيط", "نجران", "جازان", "ينبع", "الباحة", "عرعر", "سكاكا", "القريات", "الخرج"];
  const GRADES = ["الأول الثانوي", "الثاني الثانوي", "الثالث الثانوي", "متخرج"];

  // روابط «العودة إلى تمكّن»
  const tamakkonUrl = (window.TAHSILI_CONFIG || {}).TAMAKKON_URL;
  if (tamakkonUrl) document.querySelectorAll("[data-tamakkon]").forEach(a => { a.href = tamakkonUrl; a.classList.remove("hidden"); });

  let bank = [], byId = {}, profile = null, gradeFixed = false;
  let exam = null, practice = null, timerId = null;

  const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const pct = (c, t) => t ? Math.round(c / t * 100) : 0;
  const fmtDate = d => new Date(d).toLocaleString("ar-SA", { weekday: "long", day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" });
  const todayStr = () => new Date().toLocaleDateString("ar-SA-u-ca-gregory", { day: "2-digit", month: "2-digit", year: "numeric" });

  function view(id) {
    ["vLogin", "vOnboard", "vApp", "vExam"].forEach(v => $(v).classList.toggle("hidden", v !== id));
    window.scrollTo(0, 0);
  }

  // ---------- نافذة ----------
  function modal(html, examStyle) {
    $("modalBody").innerHTML = html;
    $("modal").className = "modal" + (examStyle ? " exam" : "");
    return $("modalBody");
  }
  const closeModal = () => $("modal").classList.add("hidden");
  function confirmBox(text, yes, no, examStyle) {
    return new Promise(res => {
      const b = modal(`<p style="font-size:17px;font-weight:700;white-space:pre-line">${text}</p>
        <div class="row" style="margin-top:18px"><button id="mYes" style="flex:1">${yes}</button><button id="mNo" class="btn-ghost" style="flex:1">${no}</button></div>`, examStyle);
      b.querySelector("#mYes").onclick = () => { closeModal(); res(true); };
      b.querySelector("#mNo").onclick = () => { closeModal(); res(false); };
    });
  }

  // ---------- الدخول ----------
  $("loginForm").onsubmit = async e => {
    e.preventDefault();
    $("loginErr").textContent = "";
    const nid = $("nid").value.trim();
    if (!/^\d{10}$/.test(nid)) { $("loginErr").textContent = "رقم الهوية يجب أن يكون 10 أرقام."; return; }
    try { await S.login(nid, $("pw").value); await afterLogin(); }
    catch (err) { $("loginErr").textContent = err.message; }
  };
  $("logoutBtn").onclick = () => { S.logout(); localStorage.removeItem(EXAM_KEY); localStorage.removeItem(PRACTICE_KEY); location.hash = ""; location.reload(); };

  async function afterLogin() {
    profile = await S.profile();
    // الصف يأتي من تمكّن لطلابه، فلا نسأل عنه إلا إذا كان فارغًا
    if (!profile.city || !profile.school || !profile.grade) {
      gradeFixed = !!profile.grade;
      return onboard(0, { avatar: profile.avatar || AVATARS[0], city: profile.city || "", school: profile.school || "", grade: profile.grade || "" });
    }
    enterApp();
  }

  // ---------- إعداد الحساب ----------
  function onboard(step, p) {
    view("vOnboard");
    $("obBar").style.width = ((step + 1) / (gradeFixed ? 2 : 3) * 100) + "%";
    const body = $("obBody");
    if (step === 0) {
      body.innerHTML = `<div class="big-title">أهلًا ${esc(profile.full_name)}!</div>
        <p class="muted" style="text-align:center">اختر صورتك الرمزية</p>
        <div class="avatars">${AVATARS.map(a => `<button type="button" class="${a === p.avatar ? "on" : ""}" data-a="${a}">${a}</button>`).join("")}</div>
        <button id="obNext" class="btn-lg" style="width:100%;margin-top:16px">التالي ←</button>`;
      body.querySelectorAll("[data-a]").forEach(b => b.onclick = () => { p.avatar = b.dataset.a; onboard(0, p); });
      body.querySelector("#obNext").onclick = () => onboard(1, p);
    } else if (step === 1) {
      body.innerHTML = `<div class="big-title">من وين أنت؟</div>
        <label class="field"><span>مدينتك</span><input type="text" id="obCity" list="cityList" value="${esc(p.city)}" placeholder="اكتب أو اختر مدينتك"/></label>
        <datalist id="cityList">${CITIES.map(c => `<option value="${c}">`).join("")}</datalist>
        <label class="field"><span>مدرستك</span><input type="text" id="obSchool" value="${esc(p.school)}" placeholder="اسم المدرسة"/></label>
        <div class="error" id="obErr"></div>
        <div class="row" style="margin-top:18px"><button class="btn-ghost" id="obBack">→ رجوع</button><button id="obNext" style="flex:1">${gradeFixed ? "ابدأ" : "التالي"} ←</button></div>`;
      body.querySelector("#obBack").onclick = () => onboard(0, p);
      body.querySelector("#obNext").onclick = () => {
        p.city = $("obCity").value.trim(); p.school = $("obSchool").value.trim();
        if (!p.city || !p.school) { $("obErr").textContent = "اكتب المدينة والمدرسة."; return; }
        if (gradeFixed) save(p); else onboard(2, p);
      };
    } else {
      body.innerHTML = `<div class="big-title">في أي صف تدرس؟</div>
        <div class="choices">${GRADES.map(g => `<button type="button" data-g="${g}" class="${g === p.grade ? "on" : ""}">${g}</button>`).join("")}</div>
        <div class="error" id="obErr"></div>
        <div class="row" style="margin-top:18px"><button class="btn-ghost" id="obBack">→ رجوع</button></div>`;
      body.querySelector("#obBack").onclick = () => onboard(1, p);
      body.querySelectorAll("[data-g]").forEach(b => b.onclick = () => { p.grade = b.dataset.g; save(p); });
    }
  }
  async function save(p) {
    try { await S.updateProfile(p); profile = { ...profile, ...p }; enterApp(); }
    catch (e) { $("obErr").textContent = e.message; }
  }

  // ---------- هيكل التطبيق ----------
  function enterApp() {
    $("meAv").textContent = profile.avatar || "🧑‍🎓";
    $("meName").textContent = profile.full_name;
    $("meGrade").textContent = [profile.grade, profile.class_name].filter(Boolean).join(" · ");
    // جلسة غير مكتملة؟
    try { exam = JSON.parse(localStorage.getItem(EXAM_KEY) || "null"); } catch { exam = null; }
    if (exam && !exam.sections.every(s => s.ids.every(id => byId[id]))) { exam = null; localStorage.removeItem(EXAM_KEY); }
    if (exam) return resumeExam();
    route();
  }
  function go(page) { if (location.hash === "#" + page) route(); else location.hash = page; }
  document.querySelectorAll("[data-nav]").forEach(b => b.onclick = () => go(b.dataset.nav));
  window.addEventListener("hashchange", route);

  function route() {
    if (!S.get()) return;
    if (exam) return;              // لا تنقل أثناء الاختبار
    const [page, arg] = (location.hash.slice(1) || "home").split("/");
    view("vApp");
    document.querySelectorAll("[data-nav]").forEach(b => b.classList.toggle("on", b.dataset.nav === page));
    clearInterval(timerId);
    const pages = { top: pageTop, mistakes: pageMistakes, home: pageHome, sim: pageSim, train: pageTrain, log: pageLog, stats: pageStats, practice: pagePractice, result: pageLog };
    (pages[page] || pageHome)(arg);
  }
  const main = () => $("main");
  const loading = () => { main().innerHTML = `<p class="muted">جارٍ التحميل…</p>`; };
  const showErr = e => { main().innerHTML = `<div class="card error">${esc(e.message || e)}</div>`; };

  // ---------- الرئيسية ----------
  async function pageHome() {
    loading();
    try {
      const [atts, wrong, stars, exams, streak, sets, statRows] = await Promise.all([S.attempts(), S.wrongBank(), S.stars(), S.exams().catch(() => []),
        S.streak().catch(() => 0), S.settings().catch(() => ({})), S.stats(byId).catch(() => [])]);
      const plan = reviewPlan(statRows, wrong);
      const left = daysLeft(sets.tahsili_exam_date);
      const answered = atts.reduce((n, a) => n + a.total, 0), correct = atts.reduce((n, a) => n + a.correct, 0);
      const mocks = atts.filter(a => a.mode === "mock");
      const wrongN = wrong.filter(id => byId[id]).length;
      main().innerHTML = `
        <div class="page-title">أهلًا ${esc(profile.full_name)} ${profile.avatar || ""}</div>
        <div class="page-sub">جاهز تتدرب اليوم؟ كل سؤال تحله يقربك من هدفك.</div>
        ${T.isConfigured() ? "" : `<div class="notice">الموقع يعمل على أسئلة تجريبية (وضع التجربة).</div>`}
        <div class="chips">
          ${left != null ? `<div class="chip count">⏳ ${left > 0 ? `باقي <b>${left}</b> ${left === 1 ? "يوم" : left === 2 ? "يومين" : left <= 10 ? "أيام" : "يومًا"} على ${esc(sets.tahsili_exam_label || "اختبار التحصيلي")}` : left === 0 ? `اليوم ${esc(sets.tahsili_exam_label || "اختبار التحصيلي")}، بالتوفيق 🤲` : ""}</div>` : ""}
          <div class="chip streak ${streak ? "" : "off"}">🔥 ${streak ? `سلسلة التدريب: <b>${streak === 1 ? "أسبوع" : streak === 2 ? "أسبوعين" : streak + (streak <= 10 ? " أسابيع" : " أسبوعًا")}</b>` : "ابدأ سلسلتك"}<small>${streak ? "تدرّب هذا الأسبوع لتحافظ عليها" : "تدرّب مرة كل أسبوع لتكبر سلسلتك"}</small></div>
        </div>
        ${exams.map(e => `<div class="card examCall">
          <div><span class="ic">🏆</span><b>${esc(e.title)}</b>
            <div class="muted">${e.question_ids.length} سؤال · ${Math.round(e.question_ids.length * e.seconds_per_q / 60)} دقيقة · يغلق ${fmtDate(e.closes_at)}</div>
            ${e.my_attempts ? `<div class="lv-weak" style="font-size:14px">أدّيته ${e.my_attempts === 1 ? "مرة" : e.my_attempts + " مرات"}. الترتيب في الأوائل يحتسب أول محاولة فقط، والإعادة تظهر للموجه.</div>`
              : `<div style="font-size:14px">الأعلى درجة ثم الأسرع يتصدر الأوائل. المحاولة الأولى هي المحسوبة.</div>`}</div>
          <button class="btn-gold" data-exam="${e.id}">${e.my_attempts ? "إعادة (تدريب)" : "ابدأ الاختبار"}</button></div>`).join("")}
        <div class="tiles">
          <div class="tile"><b>${atts.length}</b><span>تدريب واختبار</span></div>
          <div class="tile"><b>${answered ? pct(correct, answered) + "%" : "—"}</b><span>نسبة الصواب</span></div>
          <div class="tile"><b>${mocks.length ? Math.max(...mocks.map(m => pct(m.correct, m.total))) + "%" : "—"}</b><span>أفضل محاكاة</span></div>
          <div class="tile"><b>${wrongN}</b><span>سؤال في أخطائي</span></div>
        </div>
        <div class="cta">
          <div class="card"><span class="ic">🖥️</span><h3>محاكي الاختبار</h3><p class="muted">اختبر نفسك بنفس شكل ووقت الاختبار الحقيقي.</p><button data-go="sim">ابدأ المحاكاة</button></div>
          <div class="card"><span class="ic">🎯</span><h3>درّب نفسك بنفسك</h3><p class="muted">اختر المادة والتصنيف وعدد الأسئلة، والتصحيح فوري مع طريقة الحل.</p><button data-go="train">ابدأ التدريب</button></div>
          <div class="card"><span class="ic">🔁</span><h3>أخطائي</h3><p class="muted">${wrongN} سؤال أخطأت فيها. يخرج السؤال من القائمة عندما تجيبه صحيحًا.</p><button data-go="mistakes">افتح ملف أخطائي</button></div>
        </div>
        <div class="card sec plan"><h3 style="margin-top:0">📋 خطة مراجعتك</h3>
          ${plan.length ? `<p class="muted" style="margin-top:0">أضعف مهاراتك الآن. كل جلسة 10 أسئلة من المهارة، تبدأ بأسئلة أخطأت فيها.</p>
            ${plan.map((x, i) => `<div class="planRow"><div><b>${i + 1}. ${esc(x.skill)}</b> <span class="muted">· ${esc(T.SUBJECTS[x.subject] || x.subject)}</span>
              <div class="pbar"><i style="width:${x.pct}%;background:${T.level(x.pct).color}"></i></div><small class="muted">${x.pct}% صواب من ${qWord(x.answered)}</small></div>
              <button class="btn-ghost" data-plan="${i}">تدرّب</button></div>`).join("")}
            <button data-plan="all" style="margin-top:10px">ابدأ الخطة كاملة (${qWord(Math.min(15, plan.reduce((n, x) => n + x.ids.length, 0)))})</button>`
          : `<p class="muted" style="margin:0">حل 20 سؤالًا على الأقل في «درّب نفسك بنفسك» أو «المحاكي»، ونجهّز لك خطة من أضعف مهاراتك.</p>`}
        </div>
        ${atts[0] ? `<div class="sec"><h3>آخر نشاط</h3>${attemptCard(atts[0])}</div>` : ""}
        ${stars.length ? `<p class="muted sec">لديك ${stars.filter(id => byId[id]).length} سؤال مميز بنجمة، تجدها في «درّب نفسك بنفسك».</p>` : ""}`;
      main().querySelectorAll("[data-go]").forEach(b => b.onclick = () => go(b.dataset.go));
      main().querySelectorAll("[data-plan]").forEach(b => b.onclick = () => {
        if (b.dataset.plan === "all") {
          const ids = []; const per = Math.ceil(15 / plan.length);
          plan.forEach(x => ids.push(...x.ids.slice(0, per)));
          startPractice("practice", "خطة المراجعة", shuffle(ids.slice(0, 15)));
        } else { const x = plan[+b.dataset.plan]; startPractice("practice", "خطة المراجعة: " + x.skill, x.ids); }
      });
      main().querySelectorAll("[data-exam]").forEach(b => b.onclick = async () => {
        const e = exams.find(x => String(x.id) === b.dataset.exam);
        const ids = e.question_ids.filter(id => byId[id]);
        if (!ids.length) return alert("أسئلة هذا الاختبار غير متاحة الآن.");
        if (e.my_attempts && !(await confirmBox("سبق أن أديت هذا الاختبار.\nالإعادة لا تغيّر ترتيبك، وتظهر للموجه كتكرار.\n\nهل تريد الإعادة؟", "نعم", "لا"))) return;
        startExam("teacher", [{ ids: shuffle(ids), deadline: null, done: false }], { examId: e.id, title: e.title, spq: e.seconds_per_q });
      });
      bindAttemptCards();
    } catch (e) { showErr(e); }
  }

  const qWord = n => n === 1 ? "سؤال واحد" : n === 2 ? "سؤالين" : n <= 10 ? n + " أسئلة" : n + " سؤالًا";
  // أضعف 3 مهارات (3 أسئلة على الأقل، أقل من 75%) مع 10 أسئلة لكل مهارة: أخطائي أولًا ثم أسئلة جديدة
  function reviewPlan(rows, wrong) {
    const g = {};
    for (const r of rows || []) {
      if (!r.skill || r.skill === "غير محددة") continue;
      const k = r.subject + "|" + r.skill; g[k] ||= { subject: r.subject, skill: r.skill, answered: 0, correct: 0 };
      g[k].answered += Number(r.answered) || 0; g[k].correct += Number(r.correct) || 0;
    }
    const wrongSet = new Set((wrong || []).map(String));
    return Object.values(g).filter(x => x.answered >= 3).map(x => ({ ...x, pct: pct(x.correct, x.answered) }))
      .filter(x => x.pct < 75).sort((a, b) => a.pct - b.pct || b.answered - a.answered).slice(0, 3)
      .map(x => {
        const all = Object.values(byId).filter(q => q.subject === x.subject && T.skillOf(q) === x.skill).map(q => String(q.id));
        const w = shuffle(all.filter(id => wrongSet.has(id))), rest = shuffle(all.filter(id => !wrongSet.has(id)));
        return { ...x, ids: [...w, ...rest].slice(0, 10) };
      }).filter(x => x.ids.length);
  }
  // الأيام الباقية حتى موعد الاختبار (بتوقيت السعودية). null إذا لم يحدده الموجه أو مضى.
  function daysLeft(d) {
    if (!d || !/^\d{4}-\d{2}-\d{2}$/.test(d)) return null;
    const today = new Date(Date.now() + 3 * 3600e3).toISOString().slice(0, 10);
    const n = Math.round((Date.parse(d) - Date.parse(today)) / 864e5);
    return n >= 0 ? n : null;
  }

  // ---------- الأوائل ----------
  const PLACE = ["الأول", "الثاني", "الثالث", "الرابع", "الخامس", "السادس", "السابع", "الثامن", "التاسع", "العاشر"];
  let topExam = null;
  // يضيف «مكرر» لمن تساوى مع من قبله في نفس المركز
  function placeLabel(rows, i) {
    const r = rows[i]; if (r.rnk == null) return "—";
    const tie = i > 0 && rows[i - 1].rnk === r.rnk;
    return "المركز " + (PLACE[r.rnk - 1] || r.rnk) + (tie ? " مكرر" : "");
  }
  async function pageTop() {
    loading();
    try {
      const [all, certs] = await Promise.all([S.leaderboard(), S.certificates().catch(() => [])]);
      const certBox = certs.length ? `<div class="card certBox"><h3 style="margin-top:0">🎖️ شهاداتي</h3>
          ${certs.map(c => `<div class="certRow"><div><b>${esc(c.place || "شهادة تقدير")}</b><div class="muted" style="font-size:13px">${esc(c.occasion || "")}</div></div>
            <a class="btn" href="certificate.html?code=${encodeURIComponent(c.code)}" target="_blank" rel="noopener">⬇️ تحميل الشهادة</a></div>`).join("")}</div>` : "";
      const exams = [...new Map(all.map(r => [r.exam_id, r])).values()];
      if (!exams.length) { main().innerHTML = `<div class="page-title">🏆 الأوائل</div>${certBox}<div class="card"><p class="muted">لا توجد نتائج بعد. عند انتهاء اختبار الأسبوع يظهر هنا أصحاب المراكز الأولى.</p></div>`; return; }
      if (!exams.some(e => e.exam_id === topExam)) topExam = exams[0].exam_id;
      const ex = exams.find(e => e.exam_id === topExam);
      const rows = all.filter(r => r.exam_id === topExam);
      const ranked = rows.filter(r => r.rnk != null);
      const me = rows.find(r => r.is_me);
      const pctOf = r => r.total ? Math.round(r.correct / r.total * 100) : 0;
      const mmss = s => s == null ? "—" : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
      const podium = [1, 2, 3].map(k => ({ k, list: ranked.filter(r => r.rnk === k) })).filter(p => p.list.length);
      main().innerHTML = `
        <div class="row between"><div class="page-title">🏆 الأوائل</div>
          ${exams.length > 1 ? `<select id="topSel" style="width:auto">${exams.map(e => `<option value="${e.exam_id}" ${e.exam_id === topExam ? "selected" : ""}>${esc(e.title)}</option>`).join("")}</select>` : ""}</div>
        <div class="page-sub">${esc(ex.title)} · شارك ${ex.participants} طالبًا · الأعلى درجة ثم الأسرع، بالمحاولة الأولى فقط.</div>
        ${me ? `<div class="card myRank ${me.rnk != null && me.rnk <= 3 ? "gold" : ""}">${me.rnk != null
            ? `ترتيبك: <b>${placeLabel(ranked, ranked.indexOf(me))}</b> من ${ranked.length} · درجتك ${me.correct}/${me.total} (${pctOf(me)}%) في ${mmss(me.seconds)}`
            : `أعدت هذا الاختبار ${me.attempts === 2 ? "مرتين" : me.attempts + " مرات"}، فلا يدخل اسمك الترتيب. درجتك في المحاولة الأولى ${me.correct}/${me.total}.`}</div>`
          : `<div class="card myRank"><span class="muted">لم تؤدِّ هذا الاختبار.</span></div>`}
        ${certBox}
        <div class="podium">${podium.map(p => `<div class="pod p${p.k}"><div class="medal">${["🥇", "🥈", "🥉"][p.k - 1]}</div>
          <div class="pl">المركز ${PLACE[p.k - 1]}${p.list.length > 1 ? ` <small>(${p.list.length} مكرر)</small>` : ""}</div>
          ${p.list.map(r => `<div class="nm">${esc(r.full_name)}${r.is_me ? " ⭐" : ""}</div><div class="muted" style="font-size:13px">${esc(r.class_name || "")} · ${pctOf(r)}% · ${mmss(r.seconds)}</div>`).join("")}</div>`).join("")}</div>
        <div class="card sec"><h3 style="margin-top:0">أول 10</h3><table class="topTbl">
          <tr><th>المركز</th><th>الاسم</th><th>الفصل</th><th>الدرجة</th><th>الزمن</th></tr>
          ${ranked.map((r, i) => `<tr class="${r.rnk <= 3 ? "t3" : ""} ${r.is_me ? "me" : ""}"><td>${placeLabel(ranked, i)}</td><td><b>${esc(r.full_name)}</b></td><td>${esc(r.class_name || "")}</td><td>${r.correct}/${r.total} (${pctOf(r)}%)</td><td>${mmss(r.seconds)}</td></tr>`).join("")}
        </table></div>`;
      const sel = $("topSel"); if (sel) sel.onchange = () => { topExam = Number(sel.value); pageTop(); };
    } catch (e) { showErr(e); }
  }

  // ---------- ملف أخطائي ----------
  let mistakesTab = "open";
  async function pageMistakes() {
    loading();
    try {
      const [wrong, corr] = await Promise.all([S.wrongBank(), S.corrected()]);
      const open = wrong.filter(id => byId[id]), done = corr.filter(c => byId[c.question_id]);
      const subjCount = ids => Object.keys(T.SUBJECTS).map(k => ({ k, n: ids.filter(id => byId[id].subject === k).length })).filter(x => x.n);
      const list = mistakesTab === "open" ? open : done.map(c => c.question_id);
      main().innerHTML = `
        <div class="page-title">📝 ملف أخطائي</div>
        <div class="page-sub">كل سؤال تخطئ فيه (في التدريب أو المحاكي أو الاختبار) يدخل هنا. حلّه لاحقًا: إذا أجبته صحيحًا ينتقل إلى «تم تصحيحها»، وإذا أخطأت يبقى ومعه طريقة الحل.</div>
        <div class="tiles">
          <div class="tile"><b class="lv-weak">${open.length}</b><span>تحتاج حل</span></div>
          <div class="tile"><b class="lv-strong">${done.length}</b><span>تم تصحيحها</span></div>
        </div>
        <div class="seg mSeg" style="margin:16px 0">
          <button type="button" data-mt="open" class="${mistakesTab === "open" ? "on" : ""}">❌ تحتاج حل (${open.length})</button>
          <button type="button" data-mt="done" class="${mistakesTab === "done" ? "on" : ""}">✅ تم تصحيحها (${done.length})</button>
        </div>
        ${mistakesTab === "open" ? (open.length ? `
          <div class="card"><b>حل أخطائي الآن</b>
            <div class="row" style="flex-wrap:wrap;margin-top:10px">
              <button data-solve="">كل المواد (${open.length})</button>
              ${subjCount(open).map(x => `<button class="btn-ghost" data-solve="${x.k}">${T.SUBJECTS[x.k]} (${x.n})</button>`).join("")}
            </div></div>` : `<div class="card"><p class="success">ما عندك أخطاء تحتاج حل 👏</p></div>`) : ""}
        <div class="mList">${list.map((id, n) => mistakeCard(byId[id], n, mistakesTab === "done" ? done.find(c => c.question_id === id) : null)).join("")}</div>`;
      main().querySelectorAll("[data-mt]").forEach(b => b.onclick = () => { mistakesTab = b.dataset.mt; pageMistakes(); });
      main().querySelectorAll("[data-solve]").forEach(b => b.onclick = () => {
        const ids = shuffle(open.filter(id => !b.dataset.solve || byId[id].subject === b.dataset.solve));
        startPractice("bank", "حل أخطائي" + (b.dataset.solve ? " — " + T.SUBJECTS[b.dataset.solve] : ""), ids);
      });
      main().querySelectorAll("[data-msol]").forEach(b => b.onclick = () => showSolution(byId[b.dataset.msol], b.closest(".qcard").querySelector(".sol")));
    } catch (e) { showErr(e); }
  }
  function mistakeCard(q, n, corr) {
    return `<div class="qcard" style="margin-bottom:12px">
      <div class="qhead"><div class="t"><span class="badge ${q.subject}">${q.book ? esc(q.book) : T.SUBJECTS[q.subject]}</span> ${esc(T.skillOf(q))}
        ${corr ? ` <span class="lv-strong" style="font-size:13px">· صُحّح ${new Date(corr.corrected_at).toLocaleDateString("ar-SA")}</span>` : ""}</div>
        <button type="button" class="qa-sol" data-msol="${q.id}">💡 طريقة الحل</button></div>
      ${q.text ? `<div class="qtext">${esc(q.text)}</div>` : ""}
      ${q.image_url ? `<img class="qimg" src="${esc(q.image_url)}" alt="صورة السؤال"/>` : ""}
      ${corr ? `<div class="opts">${["a", "b", "c", "d"].map(l => `<div class="opt ${l === q.correct ? "correct" : ""}"><span class="L">${T.LETTERS[l]}</span><span>${esc(q["option_" + l] || "")}</span></div>`).join("")}</div>` : ""}
      <div class="sol hidden"></div></div>`;
  }

  // ---------- المحاكي ----------
  let simType = "section";
  function pageSim() {
    const secMin = Math.round(SECTION_SIZE * SECONDS_PER_Q / 60);
    main().innerHTML = `
      <div class="hero">
        <div>
          <h2>محاكي اختبار <em>التحصيلي</em></h2>
          <p style="font-size:18px;margin:8px 0 14px">اختبر نفسك وكأنك في قاعة الاختبار: نفس طريقة العرض، عداد الوقت، أرقام الأسئلة، والتمييز للمراجعة.</p>
          <p>⏱ ${SECONDS_PER_Q} ثانية لكل سؤال · رياضيات، فيزياء، كيمياء، أحياء</p>
        </div>
        <div class="typeSel">
          <b>حدد نوع اختبارك</b>
          <div class="seg">
            <button type="button" data-t="section" class="${simType === "section" ? "on" : ""}">قسم واحد<small>${SECTION_SIZE} سؤال · ${secMin} دقيقة</small></button>
            <button type="button" data-t="full" class="${simType === "full" ? "on" : ""}">اختبار كامل<small>${FULL_SECTIONS} أقسام · ${secMin * FULL_SECTIONS} دقيقة</small></button>
          </div>
          <button class="btn-gold btn-lg" id="simStart">ابدأ الاختبار</button>
          <div class="error" id="simErr"></div>
        </div>
      </div>
      <div class="features">
        <div class="card"><div class="ic">🖥️</div><p>واجهة مطابقة لطريقة الاختبار الإلكتروني</p></div>
        <div class="card"><div class="ic">📚</div><p>أسئلة من المواد الأربع موزعة على الأقسام</p></div>
        <div class="card"><div class="ic">📊</div><p>تحليل كامل لنتيجتك بعد الانتهاء يصل للموجه</p></div>
      </div>
      <div class="card sec"><h3>قبل ما تبدأ</h3>
        <ul class="skillList"><li>خلك في مكان هادئ لمدة الاختبار كاملة.</li><li>جهز ورقة وقلم للحل.</li><li>حاول تكمل الاختبار للنهاية عشان تطلع نتيجتك دقيقة.</li></ul></div>`;
    main().querySelectorAll("[data-t]").forEach(b => b.onclick = () => { simType = b.dataset.t; pageSim(); });
    $("simStart").onclick = () => {
      const sections = buildSections(simType === "full" ? FULL_SECTIONS : 1);
      if (!sections) { $("simErr").textContent = "لا توجد أسئلة كافية بعد."; return; }
      startExam(simType, sections);
    };
  }

  // يوزع الأسئلة على الأقسام مع خلط المواد
  function buildSections(n) {
    const bySub = {};
    shuffle(bank.slice()).forEach(q => (bySub[q.subject] ||= []).push(String(q.id)));
    const mixed = [];
    const lists = Object.values(bySub);
    for (let i = 0; lists.some(l => l.length); i++) { const l = lists[i % lists.length]; if (l.length) mixed.push(l.shift()); }
    if (!mixed.length) return null;
    const size = Math.min(SECTION_SIZE, Math.floor(mixed.length / n) || mixed.length);
    const out = [];
    for (let i = 0; i < n && mixed.length; i++) out.push({ ids: shuffle(mixed.splice(0, size)), deadline: null, done: false });
    return out;
  }

  // ---------- شاشة الاختبار ----------
  const FONT_SIZES = [16, 18, 20, 23, 26];
  const saveExam = () => localStorage.setItem(EXAM_KEY, JSON.stringify(exam));
  const sec = () => exam.sections[exam.sec];
  const curId = () => sec().ids[exam.idx];
  const answered = id => exam.answers[id] != null;
  const examTitle = () => exam.examId ? exam.title : exam.type === "full" ? "محاكي اختبار (كامل)" : "محاكي اختبار (جزئي)";
  const spq = () => (exam && exam.spq) || SECONDS_PER_Q;

  function startExam(type, sections, meta) {
    exam = { type, sections, sec: 0, idx: 0, answers: {}, seconds: {}, visited: {}, marked: {}, font: 2, phase: "instr", qStart: null, ...(meta || {}) };
    saveExam();
    resumeExam();
  }
  function resumeExam() {
    view("vExam");
    if (exam.phase === "instr") return examInstr();
    if (exam.phase === "count") return examCount();
    examRun();
  }
  function examBar(extra) {
    return `<div class="exBar"><span>${examTitle()}</span><span class="date">${todayStr()}</span><span>${extra || ""}</span></div>`;
  }
  function examInstr() {
    const total = exam.sections.reduce((n, s) => n + s.ids.length, 0);
    const mins = Math.round(exam.sections[0].ids.length * spq() / 60);
    $("vExam").className = "exam";
    $("vExam").innerHTML = examBar() + `<div class="exWrap">
      <h2>تعليمات الاختبار</h2>
      <ul>
        <li>عدد الأقسام: ${exam.sections.length}، ومجموع الأسئلة: ${total} سؤال.</li>
        <li>زمن كل قسم ${mins} دقيقة تقريبًا (${spq()} ثانية لكل سؤال)، ويظهر الوقت المتبقي أعلى اللوحة الجانبية.</li>
        <li>تستطيع التنقل بين أسئلة القسم من الأرقام الجانبية، وتمييز أي سؤال للمراجعة.</li>
        <li>عند انتهاء وقت القسم أو الضغط على «إنهاء القسم» لا يمكن الرجوع إلى أسئلته.</li>
        <li>الأسئلة غير المجاب عنها تُحسب خاطئة وتُضاف إلى ملف أخطائك.</li>
        <li>نتيجتك وتحليل مهاراتك يظهران لك وللموجه الطلابي بعد الانتهاء.</li>
      </ul>
      <p style="font-size:17px;margin-bottom:24px">بالتوفيق 🌟</p>
      <div class="row"><button class="exAgree" id="exAgree">أوافق</button><button class="btn-ghost" id="exCancel">إلغاء</button></div>
    </div>`;
    $("exAgree").onclick = () => { exam.phase = "count"; saveExam(); examCount(); };
    $("exCancel").onclick = () => { exam = null; localStorage.removeItem(EXAM_KEY); route(); };
  }
  function examCount() {
    const s = sec();
    const names = ["الأول", "الثاني", "الثالث", "الرابع", "الخامس", "السادس"];
    let n = 3;
    const draw = () => {
      $("vExam").className = "exam";
      $("vExam").innerHTML = examBar(`⏱ سيبدأ القسم خلال ${n} ثوانٍ`) + `<div class="exWrap exInfo">
        <b>القسم ${names[exam.sec] || exam.sec + 1}</b>
        <div>عدد الأسئلة: ${s.ids.length} سؤال</div>
        <div>الزمن للقسم: ${Math.round(s.ids.length * spq() / 60)} دقيقة</div></div>`;
    };
    draw();
    clearInterval(timerId);
    timerId = setInterval(() => {
      n--;
      if (n > 0) return draw();
      clearInterval(timerId);
      exam.phase = "run"; exam.idx = 0; exam.qStart = Date.now();
      if (exam.examId && exam.sec === 0) S.examStart(exam.examId).catch(() => {});
      s.deadline = Date.now() + s.ids.length * spq() * 1000;
      saveExam(); examRun();
    }, 1000);
  }
  function examRun() {
    $("vExam").className = "exam ex-run";
    $("vExam").innerHTML = examBar() + `
      <div class="exGrid">
        <main class="exMain">
          <div class="exTop" id="exTop"></div>
          <div class="exCard">
            <div class="exHead"><span id="exNo"></span>
              <div class="exFont"><button type="button" data-f="1">A+</button><button type="button" data-f="0">A</button><button type="button" data-f="-1">A-</button></div></div>
            <div class="exBody" id="exBody"><div class="exQ" id="exQ"></div><img class="qimg hidden" id="exImg" alt="صورة السؤال"/><div class="exOpts" id="exOpts"></div></div>
            <div class="exFoot">
              <button type="button" class="exBtn teal" id="exNext">حفظ والتالي</button>
              <button type="button" class="exBtn orange" id="exPrev">السابق</button>
              <span style="flex:1"></span>
              <button type="button" class="exBtn blue" id="exMark"></button>
            </div>
          </div>
        </main>
        <aside class="exSide">
          <div class="exTime"><div>الوقت المتبقي</div><div class="exClock" id="exClock">--:--</div></div>
          <div class="exPanel" id="exInfo"></div>
          <div class="exPanel exNums" id="exNums"></div>
          <div class="exPanel exActions">
            <button type="button" class="exBtn teal" id="exHelp">تعليمات الاختبار</button>
            <button type="button" class="exBtn red" id="exEnd">إنهاء القسم</button>
          </div>
        </aside>
      </div>`;
    $("exNext").onclick = () => { if (exam.idx < sec().ids.length - 1) goto(exam.idx + 1); else { leaveQ(); saveExam(); renderQ(); } };
    $("exPrev").onclick = () => goto(exam.idx - 1);
    $("exMark").onclick = () => { const id = curId(); if (exam.marked[id]) delete exam.marked[id]; else exam.marked[id] = 1; saveExam(); renderQ(); };
    document.querySelectorAll(".exFont button").forEach(b => b.onclick = () => {
      const f = Number(b.dataset.f);
      exam.font = f === 0 ? 2 : Math.min(FONT_SIZES.length - 1, Math.max(0, exam.font + f));
      saveExam(); $("exBody").style.fontSize = FONT_SIZES[exam.font] + "px";
    });
    $("exHelp").onclick = () => {
      const b = modal(`<b>تعليمات الاختبار</b><ul style="margin:10px 20px 16px 0">
        <li>اختر الإجابة ثم اضغط «حفظ والتالي».</li><li>الأرقام الخضراء أُجيب عنها، والزرقاء زرتها بدون إجابة، والبيضاء لم تزرها.</li>
        <li>«إنهاء القسم» يسلم القسم ولا يمكن الرجوع إليه.</li></ul><button id="mOk">حسنًا</button>`, true);
      b.querySelector("#mOk").onclick = closeModal;
    };
    $("exEnd").onclick = async () => {
      const ids = sec().ids, nAns = ids.filter(answered).length;
      const ok = await confirmBox(`الرجاء التأكيد على رغبتك في إنهاء ${exam.sections.length > 1 ? "القسم" : "الاختبار"}. إذا نقرت «نعم» لن تتمكن من العودة إليه.\nأجبت على ${nAns} من ${ids.length} سؤال.\n\nهل أنت متأكد؟`, "نعم", "لا", true);
      if (ok) endSection();
    };
    renderQ();
    clearInterval(timerId);
    timerId = setInterval(tick, 250);
    tick();
  }
  function leaveQ() {
    const id = curId();
    exam.seconds[id] = (exam.seconds[id] || 0) + Math.round((Date.now() - (exam.qStart || Date.now())) / 1000);
    exam.qStart = Date.now();
  }
  function goto(i) {
    if (i < 0 || i >= sec().ids.length) return;
    leaveQ(); exam.idx = i; saveExam(); renderQ();
  }
  function renderQ() {
    const ids = sec().ids, id = curId(), q = byId[id];
    exam.visited[id] = 1; saveExam();
    $("exNo").textContent = `رقم السؤال ${exam.idx + 1}`;
    $("exBody").style.fontSize = FONT_SIZES[exam.font] + "px";
    $("exQ").textContent = q.text || "";
    $("exImg").classList.toggle("hidden", !q.image_url);
    if (q.image_url) $("exImg").src = q.image_url; else $("exImg").removeAttribute("src");
    $("exOpts").innerHTML = ["a", "b", "c", "d"].filter(l => q["option_" + l] || q.image_url).map(l => `
      <label class="exOpt"><input type="radio" name="exAns" value="${l}" ${exam.answers[id] === l ? "checked" : ""}/>
        <span>${q["option_" + l] ? esc(q["option_" + l]) : T.LETTERS[l]}</span></label>`).join("");
    $("exOpts").querySelectorAll("input").forEach(r => r.onchange = () => { exam.answers[id] = r.value; saveExam(); renderSide(); });
    $("exPrev").disabled = exam.idx === 0;
    $("exNext").textContent = exam.idx === ids.length - 1 ? "حفظ" : "حفظ والتالي";
    $("exMark").classList.toggle("on", !!exam.marked[id]);
    $("exMark").textContent = exam.marked[id] ? "⚑ إلغاء التمييز" : "⚑ تمييز السؤال للمراجعة";
    renderSide();
  }
  function renderSide() {
    const ids = sec().ids;
    const nAns = ids.filter(answered).length, nVis = ids.filter(i => exam.visited[i]).length;
    const names = ["الأول", "الثاني", "الثالث", "الرابع"];
    $("exTop").textContent = `مجموع الأسئلة في القسم ${ids.length} | الأسئلة المحلولة ${nAns}`;
    $("exInfo").innerHTML = `
      <div>اسم المستخدم: ${esc(profile.full_name)}</div>
      <div>مجموع الأسئلة: ${exam.sections.reduce((n, s) => n + s.ids.length, 0)}</div>
      <div>عدد الأقسام: ${exam.sections.length}</div>
      <div>أنت في: القسم ${names[exam.sec] || exam.sec + 1}</div>
      <div class="exStats">
        <div><span class="sq green">${nAns}</span>تمت الإجابة</div>
        <div><span class="sq orange">${ids.length - nAns}</span>باقي من القسم</div>
        <div><span class="sq white">${ids.length - nVis}</span>لم تتم زيارته</div>
        <div><span class="sq blue">${ids.filter(i => exam.visited[i] && !answered(i)).length}</span>تمت زيارته</div>
      </div>`;
    $("exNums").innerHTML = ids.map((id, i) => {
      const c = answered(id) ? "green" : exam.visited[id] ? "blue" : "white";
      return `<button type="button" class="num ${c} ${i === exam.idx ? "cur" : ""} ${exam.marked[id] ? "marked" : ""}" data-i="${i}">${i + 1}</button>`;
    }).join("");
    $("exNums").querySelectorAll(".num").forEach(b => b.onclick = () => goto(Number(b.dataset.i)));
  }
  function fmt(s) { s = Math.max(0, s); return String(Math.floor(s / 60)).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0"); }
  function tick() {
    if (!exam || exam.phase !== "run") return clearInterval(timerId);
    const left = Math.ceil((sec().deadline - Date.now()) / 1000);
    const el = $("exClock"); if (!el) return;
    el.textContent = fmt(left);
    el.classList.toggle("low", left <= 60);
    if (left <= 0) { clearInterval(timerId); closeModal(); endSection(); }
  }
  function endSection() {
    leaveQ();
    sec().done = true;
    if (exam.sec < exam.sections.length - 1) {
      exam.sec++; exam.idx = 0; exam.phase = "count"; saveExam(); examCount();
    } else finishExam();
  }
  async function finishExam() {
    clearInterval(timerId);
    const ids = exam.sections.flatMap(s => s.ids);
    const answers = ids.map(id => ({ question_id: id, chosen: exam.answers[id] || null, correct: exam.answers[id] === byId[id].correct, seconds: exam.seconds[id] ?? null }));
    const title = exam.examId ? exam.title : exam.type === "full" ? "محاكي الاختبار — اختبار كامل" : "محاكي الاختبار — قسم واحد";
    const examId = exam.examId;
    exam = null; localStorage.removeItem(EXAM_KEY);
    await submitAndShow(examId ? "exam" : "mock", title, answers, examId);
  }

  async function submitAndShow(mode, title, answers, examId) {
    view("vApp");
    main().innerHTML = `<div class="card"><p class="muted">جارٍ حفظ النتيجة…</p></div>`;
    let id = null, err = null;
    try { id = examId ? await S.submitExam(examId, answers) : await S.submit(mode, title, answers); } catch (e) { err = e; }
    const right = answers.filter(a => a.correct).length;
    const rows = answers.map(a => { const q = byId[a.question_id]; return { subject: q.subject, category: T.catOf(q), skill: T.skillOf(q), answered: 1, correct: a.correct ? 1 : 0 }; });
    main().innerHTML = `
      <div class="card" style="text-align:center">
        <div class="page-title">${esc(title)}</div>
        <div class="ring lv-${T.level(pct(right, answers.length)).key}" style="width:120px;height:120px;font-size:30px;margin:16px auto">${pct(right, answers.length)}%</div>
        <div class="sumline"><div><b class="lv-strong">${right}</b>صحيحة</div><div><b class="lv-weak">${answers.length - right}</b>خاطئة أو بدون إجابة</div><div><b>${answers.length}</b>عدد الأسئلة</div></div>
        ${err ? `<p class="error">لم تُحفظ النتيجة: ${esc(err.message)}</p>` : mode === "bank"
          ? `<p class="success">تم الحفظ: ${right} سؤال انتقل إلى «تم تصحيحها»${answers.length - right ? `، و${answers.length - right} باقٍ في «تحتاج حل»` : ""}.</p>`
          : `<p class="success">تم حفظ النتيجة وإضافة الأخطاء إلى ملف أخطائك.</p>`}
        <div class="row" style="justify-content:center;margin-top:14px">
          ${id != null ? `<button id="rReview">مراجعة الإجابات وطريقة الحل</button>` : ""}
          ${mode === "bank" ? `<button class="btn-gold" id="rMist">📝 ملف أخطائي</button>` : ""}
          <button class="btn-ghost" id="rHome">الرئيسية</button>
        </div>
      </div>
      <div class="card sec">${analysisHtml(rows)}</div>`;
    const rv = $("rReview"); if (rv) rv.onclick = () => location.hash = "log/" + id;
    $("rHome").onclick = () => go("home");
    const rm = $("rMist"); if (rm) rm.onclick = () => go("mistakes");
  }

  // ---------- درّب نفسك بنفسك ----------
  const trainSel = { subjects: new Set(Object.keys(T.SUBJECTS)), books: new Set(), diffs: new Set(), category: "", count: 10, source: "all" };
  async function pageTrain() {
    loading();
    let wrong = [], stars = [];
    try { [wrong, stars] = await Promise.all([S.wrongBank(), S.stars()]); } catch (e) { return showErr(e); }
    const srcIds = { all: null, wrong: new Set(wrong), stars: new Set(stars) };
    const booksOf = sub => T.BOOKS[sub].filter(b => trainSel.books.has(b));
    const inScope = q => trainSel.subjects.has(q.subject) && (!booksOf(q.subject).length || trainSel.books.has(q.book));
    const pool = () => bank.filter(q => inScope(q) &&
      (!trainSel.diffs.size || trainSel.diffs.has(q.difficulty)) &&
      (!trainSel.category || T.catOf(q) === trainSel.category) &&
      (!srcIds[trainSel.source] || srcIds[trainSel.source].has(String(q.id))));
    const draw = () => {
      const cats = [...new Set(bank.filter(inScope).map(T.catOf))].sort();
      if (trainSel.category && !cats.includes(trainSel.category)) trainSel.category = "";
      const n = pool().length;
      const est = Math.ceil((trainSel.count || n) * SECONDS_PER_Q / 60);
      main().innerHTML = `
        <div class="page-title">درّب نفسك بنفسك</div>
        <div class="page-sub">اختر المواد والكتب التي تريد التدرب عليها، ثم اضغط «ابدأ التدريب». التصحيح فوري وطريقة الحل تظهر بعد كل سؤال.</div>
        <div class="subjGrid">${Object.entries(T.SUBJECTS).map(([k, v]) => {
          const on = trainSel.subjects.has(k), nSub = bank.filter(q => q.subject === k).length;
          return `<div class="subjCard ${on ? "on" : ""}" style="--c:${COLORS[k]}">
            <button type="button" class="subjHead" data-sub="${k}"><span class="box">${on ? "✓" : ""}</span>${v}<span class="n">${nSub} سؤال</span></button>
            <div class="books">${T.BOOKS[k].map(b => { const c = bank.filter(q => q.book === b).length;
              return `<button type="button" class="book ${trainSel.books.has(b) ? "on" : ""}" data-book="${b}" data-s="${k}">${b}<small>${c}</small></button>`; }).join("")}</div>
          </div>`; }).join("")}</div>
        <p class="muted" style="margin:8px 0 0">بدون اختيار كتاب يُدرّب على كل كتب المادة المختارة.</p>
        <div class="card sec">
          <h3>خصص تدريبك</h3>
          <div class="grid2">
            <div>
              <b>المصدر</b>
              <div class="chips" style="margin-top:8px">
                ${[["all", "كل الأسئلة", bank.length], ["wrong", "🔁 أخطائي", wrong.filter(i => byId[i]).length], ["stars", "⭐ المميزة بنجمة", stars.filter(i => byId[i]).length]]
                  .map(([k, l, c]) => `<button type="button" class="chip ${trainSel.source === k ? "on" : ""}" data-src="${k}">${l}<span class="n">(${c})</span></button>`).join("")}
              </div>
            </div>
            <div>
              <b>مستوى الصعوبة</b>
              <div class="chips" style="margin-top:8px">
                <button type="button" class="chip ${!trainSel.diffs.size ? "on" : ""}" data-diff="">الكل</button>
                ${Object.entries(T.DIFFICULTY).map(([k, v]) => `<button type="button" class="chip ${trainSel.diffs.has(k) ? "on" : ""}" data-diff="${k}">${v}<span class="n">(${bank.filter(q => q.difficulty === k).length})</span></button>`).join("")}
              </div>
            </div>
          </div>
          <div class="grid2">
            <label class="field"><span>التصنيف</span><select id="tCat"><option value="">كل التصنيفات</option>${cats.map(c => `<option ${c === trainSel.category ? "selected" : ""}>${esc(c)}</option>`).join("")}</select></label>
            <label class="field"><span>عدد الأسئلة</span><select id="tCount">${[5, 10, 20, 24, 30, 50].map(c => `<option ${c === trainSel.count ? "selected" : ""}>${c}</option>`).join("")}<option value="0" ${trainSel.count === 0 ? "selected" : ""}>كل المتاح</option></select></label>
          </div>
        </div>
        <div class="card sec row between">
          <div><b>الأسئلة المتاحة: ${n}</b><div class="muted">⏱ الزمن المتوقع ${est} دقيقة تقريبًا</div></div>
          <button class="btn-gold btn-lg" id="tStart" ${n ? "" : "disabled"}>ابدأ التدريب ←</button>
        </div>`;
      main().querySelectorAll("[data-sub]").forEach(b => b.onclick = () => {
        const k = b.dataset.sub;
        if (trainSel.subjects.has(k)) { trainSel.subjects.delete(k); T.BOOKS[k].forEach(x => trainSel.books.delete(x)); }
        else trainSel.subjects.add(k);
        draw();
      });
      main().querySelectorAll("[data-book]").forEach(b => b.onclick = () => {
        const x = b.dataset.book;
        if (trainSel.books.has(x)) trainSel.books.delete(x); else { trainSel.books.add(x); trainSel.subjects.add(b.dataset.s); }
        draw();
      });
      main().querySelectorAll("[data-src]").forEach(b => b.onclick = () => { trainSel.source = b.dataset.src; draw(); });
      main().querySelectorAll("[data-diff]").forEach(b => b.onclick = () => {
        const d = b.dataset.diff;
        if (!d) trainSel.diffs.clear(); else if (trainSel.diffs.has(d)) trainSel.diffs.delete(d); else trainSel.diffs.add(d);
        draw();
      });
      $("tCat").onchange = e => { trainSel.category = e.target.value; draw(); };
      $("tCount").onchange = e => { trainSel.count = Number(e.target.value); draw(); };
      $("tStart").onclick = () => {
        let ids = shuffle(pool().map(q => String(q.id)));
        if (trainSel.count) ids = ids.slice(0, trainSel.count);
        const parts = [...trainSel.subjects].map(k => booksOf(k).length ? booksOf(k).join("، ") : T.SUBJECTS[k]);
        const mode = trainSel.source === "wrong" ? "bank" : "practice";
        startPractice(mode, (mode === "bank" ? "تدريب على الأخطاء" : "تدريب") + " — " + parts.join(" + "), ids);
      };
    };
    draw();
  }

  // ---------- التدريب الفوري ----------
  function startPractice(mode, title, ids) {
    practice = { mode, title, ids, idx: 0, answers: {}, seconds: {}, qStart: Date.now() };
    localStorage.setItem(PRACTICE_KEY, JSON.stringify(practice));
    go("practice");
  }
  let starSet = new Set();
  async function pagePractice() {
    if (!practice) { try { practice = JSON.parse(localStorage.getItem(PRACTICE_KEY) || "null"); } catch {} }
    if (!practice || !practice.ids.every(id => byId[id])) { practice = null; location.hash = "train"; return; }
    try { starSet = new Set(await S.stars()); } catch {}
    drawPractice();
  }
  function drawPractice() {
    const p = practice, id = p.ids[p.idx], q = byId[id], picked = p.answers[id];
    const done = Object.keys(p.answers).length;
    main().innerHTML = `
      <div class="row between"><div class="page-title">${esc(p.title)}</div><button class="btn-ghost" id="pEnd">إنهاء وعرض النتيجة</button></div>
      <div class="progress"><div style="width:${done / p.ids.length * 100}%"></div></div>
      <div class="qcard">
        <div class="qhead"><div class="t"><span class="badge ${q.subject}">${q.book ? esc(q.book) : T.SUBJECTS[q.subject]}</span> سؤال ${p.idx + 1} من ${p.ids.length}${q.difficulty ? ` <span class="muted" style="font-size:13px">· ${T.DIFFICULTY[q.difficulty]}</span>` : ""}</div>${qActions(q, !!picked)}</div>
        ${q.text ? `<div class="qtext">${esc(q.text)}</div>` : ""}
        ${q.image_url ? `<img class="qimg" src="${esc(q.image_url)}" alt="صورة السؤال"/>` : ""}
        <div class="opts">${["a", "b", "c", "d"].map(l => {
          let c = "opt"; if (picked) { if (l === q.correct) c += " correct"; else if (l === picked) c += " wrong"; }
          return `<button type="button" class="${c}" data-l="${l}" ${picked ? "disabled" : ""}><span class="L">${T.LETTERS[l]}</span><span>${esc(q["option_" + l] || "")}</span></button>`;
        }).join("")}</div>
        ${picked ? `<div class="fb ${picked === q.correct ? "ok" : "bad"}">${picked === q.correct ? (p.mode === "bank" ? "إجابة صحيحة ✔ ينتقل السؤال إلى «تم تصحيحها» عند إنهاء التدريب" : "إجابة صحيحة ✔")
          : `إجابة خاطئة — الصحيحة (${T.LETTERS[q.correct]})${p.mode === "bank" ? ". يبقى في «تحتاج حل»، اقرأ طريقة الحل وجرّبه لاحقًا" : ""}`}</div>` : ""}
        <div class="sol hidden" id="sol"></div>
        <div class="row between" style="margin-top:16px">
          <button class="btn-ghost" id="pPrev" ${p.idx === 0 ? "disabled" : ""}>→ السابق</button>
          <button id="pNext">${p.idx === p.ids.length - 1 ? "عرض النتيجة" : "التالي ←"}</button>
        </div>
      </div>`;
    main().querySelectorAll(".opt").forEach(b => b.onclick = () => {
      p.answers[id] = b.dataset.l; p.seconds[id] = Math.round((Date.now() - p.qStart) / 1000);
      localStorage.setItem(PRACTICE_KEY, JSON.stringify(p)); drawPractice();
      if (q.explanation || b.dataset.l !== q.correct) showSolution(q, $("sol"), true);
    });
    bindQActions(main(), q);
    $("pPrev").onclick = () => { p.idx--; p.qStart = Date.now(); drawPractice(); };
    $("pNext").onclick = () => { if (p.idx < p.ids.length - 1) { p.idx++; p.qStart = Date.now(); localStorage.setItem(PRACTICE_KEY, JSON.stringify(p)); drawPractice(); } else finishPractice(); };
    $("pEnd").onclick = finishPractice;
  }
  async function finishPractice() {
    const p = practice; practice = null; localStorage.removeItem(PRACTICE_KEY);
    const ids = p.ids.filter(id => p.answers[id]);
    if (!ids.length) { location.hash = "train"; return; }
    const answers = ids.map(id => ({ question_id: id, chosen: p.answers[id], correct: p.answers[id] === byId[id].correct, seconds: p.seconds[id] ?? null }));
    history.replaceState(null, "", "#result");
    await submitAndShow(p.mode, p.title, answers);
  }

  // أزرار السؤال: طريقة الحل، التبليغ، النجمة
  function qActions(q, allowSolution) {
    const on = starSet.has(String(q.id));
    return `<div class="qactions">
      ${allowSolution ? `<button type="button" class="qa-sol" data-qa="sol">💡 طريقة الحل</button>` : ""}
      <button type="button" class="qa-rep" data-qa="rep">⚠️ تبليغ عن مشكلة</button>
      <button type="button" class="qa-star ${on ? "on" : ""}" data-qa="star">${on ? "★ مميز بنجمة" : "☆ تمييز بنجمة"}</button></div>`;
  }
  function showSolution(q, el, force) {
    if (!el) return;
    if (!force && !el.classList.contains("hidden")) { el.classList.add("hidden"); return; }
    el.classList.remove("hidden");
    el.innerHTML = `<b>💡 طريقة الحل:</b> الإجابة الصحيحة (${T.LETTERS[q.correct]}) ${esc(q["option_" + q.correct] || "")}
      <div style="margin-top:6px;white-space:pre-wrap">${q.explanation ? esc(q.explanation) : '<span class="muted">لم يُضف شرح لهذا السؤال بعد.</span>'}</div>`;
  }
  function bindQActions(root, q, solEl) {
    const sol = root.querySelector('[data-qa="sol"]');
    if (sol) sol.onclick = () => showSolution(q, solEl || root.querySelector(".sol"));
    root.querySelector('[data-qa="rep"]').onclick = () => {
      const b = modal(`<h3>تبليغ عن مشكلة في السؤال</h3>
        <p class="muted">صف المشكلة (خطأ في الإجابة، في نص السؤال، أو في الصورة…). يصل البلاغ لإدارة المنصة.</p>
        <textarea id="mRep" rows="4" style="margin-top:10px"></textarea><div class="error" id="mErr"></div>
        <div class="row" style="margin-top:14px"><button id="mSend" style="flex:1">إرسال</button><button class="btn-ghost" id="mCancel" style="flex:1">إلغاء</button></div>`);
      b.querySelector("#mCancel").onclick = closeModal;
      b.querySelector("#mSend").onclick = async () => {
        try { await S.report(q.id, b.querySelector("#mRep").value); modal(`<p class="success">شكرًا لك! وصل البلاغ وسنراجع السؤال.</p><button id="mOk" style="margin-top:12px">حسنًا</button>`).querySelector("#mOk").onclick = closeModal; }
        catch (e) { b.querySelector("#mErr").textContent = e.message; }
      };
    };
    const st = root.querySelector('[data-qa="star"]');
    st.onclick = async () => {
      try {
        const on = await S.toggleStar(q.id);
        if (on) starSet.add(String(q.id)); else starSet.delete(String(q.id));
        st.classList.toggle("on", on); st.textContent = on ? "★ مميز بنجمة" : "☆ تمييز بنجمة";
      } catch (e) { alert(e.message); }
    };
  }

  // ---------- سجل التدريب ----------
  function attemptCard(a) {
    const P = pct(a.correct, a.total);
    return `<div class="card att" data-att="${a.id}">
      <div class="ring lv-${T.level(P).key}">${P}%</div>
      <div><b>${esc(a.title || MODE_NAMES[a.mode])}</b><div class="muted" style="font-size:14px">📅 ${fmtDate(a.created_at)}</div></div>
      <div class="muted" style="text-align:center">✔ ${a.correct}<br>✘ ${a.total - a.correct}</div></div>`;
  }
  function bindAttemptCards() { main().querySelectorAll("[data-att]").forEach(c => c.onclick = () => location.hash = "log/" + c.dataset.att); }

  async function pageLog(arg) {
    loading();
    try {
      const atts = await S.attempts();
      if (!arg) {
        main().innerHTML = `<div class="page-title">سجل التدريب</div><div class="page-sub">تابع أداءك وتقدمك في كل التدريبات والاختبارات.</div>` +
          (atts.length ? atts.map(attemptCard).join("") : `<div class="card muted">لا يوجد تدريب بعد. ابدأ من «محاكي الاختبار» أو «درّب نفسك بنفسك».</div>`);
        return bindAttemptCards();
      }
      const a = atts.find(x => String(x.id) === String(arg));
      if (!a) { location.hash = "log"; return; }
      const [answers, stars] = await Promise.all([S.attemptAnswers(a.id), S.stars()]);
      starSet = new Set(stars);
      const list = answers.filter(x => byId[x.question_id]);
      let filter = "all";
      const subs = [...new Set(list.map(x => byId[x.question_id].subject))];
      const draw = () => {
        const shown = list.filter(x => filter === "all" || (filter === "wrong" && !x.is_correct) || (filter === "right" && x.is_correct) ||
          (filter === "star" && starSet.has(String(x.question_id))) || byId[x.question_id].subject === filter);
        main().innerHTML = `
          <div class="row between"><div><div class="page-title">سجل التدريب</div><div class="page-sub">مراجعة الإجابات وطريقة الحل</div></div><button class="btn-ghost" id="lBack">→ كل السجل</button></div>
          <div class="card">
            <div class="att" style="cursor:default;margin:0"><div class="ring lv-${T.level(pct(a.correct, a.total)).key}">${pct(a.correct, a.total)}%</div>
              <div><b>${esc(a.title || MODE_NAMES[a.mode])}</b><div class="muted" style="font-size:14px">📅 ${fmtDate(a.created_at)}</div></div><div></div></div>
            <div class="sumline"><div><b class="lv-strong">${a.correct}</b>الإجابات الصحيحة</div><div><b class="lv-weak">${a.total - a.correct}</b>الإجابات الخاطئة</div><div><b style="color:var(--navy2)">${a.total}</b>عدد الأسئلة</div></div>
          </div>
          <div class="chips sec">
            ${[["all", "الكل"], ["wrong", "خاطئة"], ["right", "صحيحة"], ["star", "⭐ المميزة"]].concat(subs.map(s => [s, T.SUBJECTS[s]]))
              .map(([k, l]) => `<button type="button" class="chip ${filter === k ? "on" : ""}" data-f="${k}">${l}</button>`).join("")}
          </div>
          <div class="qlist">${shown.length ? shown.map(x => reviewCard(x, list.indexOf(x) + 1)).join("") : `<div class="card muted sec">لا توجد أسئلة بهذا التصنيف.</div>`}</div>`;
        $("lBack").onclick = () => location.hash = "log";
        main().querySelectorAll("[data-f]").forEach(b => b.onclick = () => { filter = b.dataset.f; draw(); });
        main().querySelectorAll("[data-q]").forEach(card => bindQActions(card, byId[card.dataset.q]));
      };
      draw();
    } catch (e) { showErr(e); }
  }
  function reviewCard(x, n) {
    const q = byId[x.question_id];
    return `<div class="qcard" data-q="${x.question_id}">
      <div class="qhead"><div class="t">${T.SUBJECTS[q.subject]} ${n} ${x.is_correct ? '<span class="lv-strong">✔</span>' : '<span class="lv-weak">✘</span>'}${!x.chosen ? ' <span class="muted" style="font-size:14px">(بدون إجابة)</span>' : ""}</div>${qActions(q, true)}</div>
      ${q.text ? `<div class="qtext">${esc(q.text)}</div>` : ""}
      ${q.image_url ? `<img class="qimg" src="${esc(q.image_url)}" alt="صورة السؤال"/>` : ""}
      <div class="opts">${["a", "b", "c", "d"].map(l => {
        let c = "opt"; if (l === q.correct) c += " correct"; else if (l === x.chosen) c += " wrong";
        return `<button type="button" class="${c}" disabled><span class="L">${T.LETTERS[l]}</span><span>${esc(q["option_" + l] || "")}</span></button>`;
      }).join("")}</div>
      <div class="sol hidden"></div></div>`;
  }

  // ---------- تحليل النتائج ----------
  function analysisHtml(rows) {
    if (!rows.length) return `<p class="muted">لا توجد إجابات بعد.</p>`;
    const subj = T.groupStats(rows, r => r.subject);
    const cats = T.groupStats(rows, r => r.subject + "|" + r.category);
    const skills = T.groupStats(rows, r => r.subject + "|" + r.category + "|" + r.skill);
    const strong = skills.filter(g => g.pct >= 75), weak = skills.filter(g => g.pct < 50).sort((a, b) => a.pct - b.pct);
    const nm = g => { const [s, c, k] = g.key.split("|"); return `${esc(k)} <span class="muted">(${T.SUBJECTS[s]} · ${esc(c)})</span>`; };
    const tbl = (list, cols) => `<div style="overflow:auto"><table><tr>${cols.map(c => `<th>${c}</th>`).join("")}<th>الصواب</th><th>المستوى</th></tr>` +
      list.map(g => { const parts = g.key.split("|"), L = T.level(g.pct);
        return `<tr>${parts.map((p, i) => `<td>${i === 0 ? T.SUBJECTS[p] : esc(p)}</td>`).join("")}<td>${g.correct}/${g.answered} (${g.pct}%)</td><td class="lv-${L.key}" style="font-weight:900">${L.label}</td></tr>`; }).join("") + `</table></div>`;
    return `<h3>المواد</h3>
      <div class="bars">${Object.keys(T.SUBJECTS).map(k => subj.find(g => g.key === k)).filter(Boolean).map(g => `
        <div class="bar"><b>${T.SUBJECTS[g.key]}</b><div class="track"><div class="fill" style="width:${g.pct}%;background:${COLORS[g.key]}"></div></div><span>${g.pct}% (${g.correct}/${g.answered})</span></div>`).join("")}</div>
      <div class="grid2 sec">
        <div><h3 class="lv-strong">💪 المهارات القوية</h3>${strong.length ? `<ul class="skillList">${strong.map(g => `<li>${nm(g)} — ${g.pct}%</li>`).join("")}</ul>` : `<p class="muted">لا توجد بعد (75% فأكثر).</p>`}</div>
        <div><h3 class="lv-weak">🎯 مهارات تحتاج تدريب</h3>${weak.length ? `<ul class="skillList">${weak.map(g => `<li>${nm(g)} — ${g.pct}%</li>`).join("")}</ul>` : `<p class="muted">لا توجد (أقل من 50%).</p>`}</div>
      </div>
      <h3 class="sec">التصنيفات</h3>${tbl(cats, ["المادة", "التصنيف"])}
      <h3 class="sec">المهارات</h3>${tbl(skills, ["المادة", "التصنيف", "المهارة"])}`;
  }
  async function pageStats() {
    loading();
    try {
      const [rows, atts] = await Promise.all([S.stats(byId), S.attempts()]);
      const answered = rows.reduce((n, r) => n + r.answered, 0), correct = rows.reduce((n, r) => n + r.correct, 0);
      const mocks = atts.filter(a => a.mode === "mock").slice(0, 10).reverse();
      main().innerHTML = `
        <div class="page-title">تحليل النتائج</div><div class="page-sub">نتائجك في كل مادة وتصنيف ومهارة.</div>
        <div class="tiles">
          <div class="tile"><b>${answered}</b><span>سؤال أجبت عليه</span></div>
          <div class="tile"><b>${answered ? pct(correct, answered) + "%" : "—"}</b><span>نسبة الصواب</span></div>
          <div class="tile"><b>${atts.filter(a => a.mode === "mock").length}</b><span>اختبار محاكاة</span></div>
          <div class="tile"><b>${atts.filter(a => a.mode !== "mock").length}</b><span>تدريب</span></div>
        </div>
        ${mocks.length ? `<div class="card"><h3>تطور نتائج المحاكاة</h3><div class="trend">${mocks.map(m => { const P = pct(m.correct, m.total);
          return `<div style="height:${Math.max(P, 3)}%" title="${fmtDate(m.created_at)}"><span>${P}%</span></div>`; }).join("")}</div></div>` : ""}
        <div class="card sec">${analysisHtml(rows)}</div>`;
    } catch (e) { showErr(e); }
  }

  // ---------- البداية ----------
  async function init() {
    $("demoNotice").classList.toggle("hidden", T.isConfigured());
    try { bank = (await T.loadQuestions()).questions; }
    catch (e) { bank = []; $("loginErr").textContent = "تعذر تحميل الأسئلة: " + (e.message || e); }
    byId = Object.fromEntries(bank.map(q => [String(q.id), q]));
    // دخول مباشر من تمكّن: الرابط ينتهي بـ #sso=رمز مؤقت
    const sso = (location.hash.match(/^#sso=([0-9a-f-]{36})$/i) || [])[1];
    if (sso) {
      history.replaceState(null, "", location.pathname + location.search);
      const prev = S.get();
      try {
        S.logout();
        const now = await S.ssoLogin(sso);
        if (!prev || prev.national_id !== now.national_id) { localStorage.removeItem(EXAM_KEY); localStorage.removeItem(PRACTICE_KEY); }
      }
      catch (e) { view("vLogin"); $("loginErr").textContent = e.message; return; }
    }
    if (!S.get()) { view("vLogin"); return; }
    try { await afterLogin(); } catch (e) { S.logout(); view("vLogin"); $("loginErr").textContent = e.message; }
  }
  init();
})();
