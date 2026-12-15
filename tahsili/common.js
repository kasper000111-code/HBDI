// أدوات مشتركة بين صفحة الطالب وصفحة الإدارة
window.Tahsili = (function () {
  const SUBJECTS = {
    math: "الرياضيات",
    physics: "الفيزياء",
    chemistry: "الكيمياء",
    biology: "الأحياء"
  };
  const LETTERS = { a: "أ", b: "ب", c: "ج", d: "د" };
  // كتب المسار الثانوي لكل مادة (عدّلها هنا إذا تغيّرت المقررات)
  const BOOKS = {
    math: ["رياضيات 1", "رياضيات 2", "رياضيات 3"],
    physics: ["فيزياء 1", "فيزياء 2", "فيزياء 3"],
    chemistry: ["كيمياء 1", "كيمياء 2", "كيمياء 3", "كيمياء 4", "كيمياء 5"],
    biology: ["أحياء 1", "أحياء 2", "أحياء 3", "أحياء 4", "علم البيئة"]
  };
  const DIFFICULTY = { easy: "سهلة", medium: "متوسطة", hard: "صعبة" };
  function normalizeDifficulty(v) {
    const s = String(v || "").trim().toLowerCase();
    if (!s) return null;
    if (/^(سهل|سهلة|easy|1)$/.test(s)) return "easy";
    if (/^(متوسط|متوسطة|medium|2)$/.test(s)) return "medium";
    if (/^(صعب|صعبة|hard|3)$/.test(s)) return "hard";
    return null;
  }
  // يحوّل "كيمياء2" أو "الكيمياء (2)" أو "أحياء ٣" إلى اسم الكتاب المعتمد، ويعيد مادته
  function normalizeBook(v) {
    let s = String(v || "").trim().replace(/[٠-٩]/g, d => "٠١٢٣٤٥٦٧٨٩".indexOf(d)).replace(/[()\[\]]/g, " ")
      .replace(/^ال/, "").replace(/\s+/g, " ").trim();
    if (!s) return null;
    if (/بيئة/.test(s)) return { subject: "biology", book: "علم البيئة" };
    const m = s.match(/^(.+?)\s*(\d)$/);
    if (!m) return null;
    const sub = normalizeSubject(m[1]);
    if (!sub) return null;
    const book = BOOKS[sub].find(b => b.endsWith(" " + m[2]));
    return book ? { subject: sub, book } : null;
  }

  // يحوّل اسم المادة المكتوب بالعربي أو الإنجليزي إلى المفتاح الداخلي
  function normalizeSubject(v) {
    const s = String(v || "").trim().toLowerCase().replace(/^ال/, "");
    const map = {
      "رياضيات": "math", "math": "math", "mathematics": "math",
      "فيزياء": "physics", "فيزيا": "physics", "physics": "physics",
      "كيمياء": "chemistry", "كيميا": "chemistry", "chemistry": "chemistry",
      "أحياء": "biology", "احياء": "biology", "حياء": "biology", "biology": "biology"
    };
    if (map[s]) return map[s];
    for (const k of Object.keys(SUBJECTS)) if (SUBJECTS[k].replace(/^ال/, "") === s) return k;
    return null;
  }

  // يحوّل الإجابة (أ/ب/ج/د أو A-D أو 1-4) إلى a-d
  function normalizeAnswer(v) {
    const s = String(v || "").trim().toLowerCase();
    const map = { "أ": "a", "ا": "a", "إ": "a", "ب": "b", "ج": "c", "د": "d",
                  "a": "a", "b": "b", "c": "c", "d": "d", "1": "a", "2": "b", "3": "c", "4": "d" };
    return map[s] || null;
  }

  function isConfigured() {
    const c = window.TAHSILI_CONFIG || {};
    return !!(c.SUPABASE_URL && c.SUPABASE_ANON_KEY && window.supabase);
  }

  let _client = null;
  function client() {
    if (!isConfigured()) return null;
    if (!_client) {
      const c = window.TAHSILI_CONFIG;
      _client = window.supabase.createClient(c.SUPABASE_URL, c.SUPABASE_ANON_KEY);
    }
    return _client;
  }

  async function loadQuestions() {
    const db = client();
    if (!db) return { source: "sample", questions: (window.SAMPLE_QUESTIONS || []).slice() };
    const all = [];
    const page = 1000;
    for (let from = 0; ; from += page) {
      const { data, error } = await db.from("questions").select("*").order("id").range(from, from + page - 1);
      if (error) throw error;
      all.push(...data);
      if (data.length < page) break;
    }
    return { source: "db", questions: all };
  }

  function escapeHtml(s) {
    return String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  // ---------- تخمين المادة من نص السؤال ----------
  const SUBJECT_WORDS = {
    math: ["معادلة", "المعادلة", "دالة", "الدالة", "مشتقة", "اشتقاق", "تكامل", "جذر", "مثلث", "زاوية", "جا ", "جتا", "ظا ", "لوغاريتم", "لو ", "مصفوفة", "متتابعة", "متسلسلة",
      "احتمال", "نهاية", "كثيرة الحدود", "كثيرات الحدود", "المستقيم", "ميل", "مساحة", "محيط", "حجم", "الوسيط", "المنوال", "المتوسط", "الانحراف المعياري", "√", "π", "س²", "س^", "متباينة",
      "أوجد قيمة", "قيمة س", "عدد صحيح", "الأعداد", "كسر", "قطر", "دائرة", "مربع", "مستطيل", "إحداثي", "التمثيل البياني", "رأس القطع", "قطع مكافئ", "مجال", "مدى"],
    physics: ["قوة", "نيوتن", "تسارع", "سرعة", "السرعة", "كتلة", "طاقة حركية", "طاقة وضع", "الشغل", "شغل", "قدرة", "جول", "واط", "تيار", "مقاومة", "جهد", "فولت", "أمبير", "مغناطيس",
      "موجة", "موجات", "تردد", "عدسة", "مرآة", "ضوء", "الضوء", "انكسار", "انعكاس", "ضغط", "كثافة", "زخم", "دفع", "جاذبية", "شحنة", "كولوم", "مكثف", "فوتون", "بندول", "م/ث", "كجم",
      "إزاحة", "مقذوف", "احتكاك", "الصوت", "دائرة كهربائية", "المجال الكهربائي", "المجال المغناطيسي", "كهرو", "حرارة نوعية", "الفيزياء"],
    chemistry: ["ذرة", "الذرة", "عنصر", "العنصر", "مركب", "المركب", "جزيء", "أيون", "تكافؤ", "رابطة", "حمض", "الحمض", "قاعدة", "pH", "محلول", "المحلول", "تركيز", "مول", "مولارية",
      "أكسدة", "اختزال", "تفاعل", "التفاعل", "الجدول الدوري", "إلكترون", "الإلكترونات", "بروتون", "نيوترون", "غاز", "هيدروكربون", "ألكان", "ألكين", "ألكاين", "كحول", "إستر", "بوليمر",
      "الهيدروجين", "الأكسجين", "الكربون", "الصوديوم", "الكلور", "NaCl", "H2O", "CO2", "H₂O", "عضوي", "هكسان", "ميثيل", "إيثيل", "اتزان", "حرارة التفاعل", "الكيمياء", "كيميائي", "عدد ذري", "كتلة مولية"],
    biology: ["خلية", "الخلية", "نواة", "النواة", "ميتوكوندريا", "بلاستيد", "كروموسوم", "جين", "الجينات", "DNA", "RNA", "بروتين", "إنزيم", "هرمون", "نبات", "النبات", "حيوان", "بكتيريا",
      "فيروس", "فطريات", "التنفس", "هضم", "الدم", "القلب", "الكلية", "عصب", "العصبي", "الدماغ", "وراثة", "الوراثة", "طفرة", "انقسام", "ميوزي", "ميتوزي", "بيئة", "البيئي", "سلسلة غذائية",
      "فقاريات", "لافقاريات", "جهاز", "مناعة", "المناعة", "البناء الضوئي", "الأحياء", "كائن", "الكائنات", "عضية", "أنسجة", "نسيج", "الهرمونات", "الغدة", "الجهاز الهضمي", "تكاثر"]
  };
  function guessSubject(text) {
    const t = " " + String(text || "") + " ";
    let best = null, bestScore = 0, second = 0;
    for (const [sub, words] of Object.entries(SUBJECT_WORDS)) {
      const score = words.reduce((n, w) => n + (t.includes(w) ? 1 : 0), 0);
      if (score > bestScore) { second = bestScore; bestScore = score; best = sub; }
      else if (score > second) second = score;
    }
    return bestScore > 0 && bestScore > second ? best : null;
  }

  // ---------- تحويل نص منسوخ (مثل تيليجرام) إلى أسئلة ----------
  // يتعرف على: رقم السؤال، الخيارات أ/ب/ج/د، سطر "الإجابة: ب" أو علامة ✅ بجانب الخيار، سطر "الشرح:"،
  // وسطر عنوان المادة (مثل: كيمياء) ليطبقها على الأسئلة التالية.
  function parseQuestionText(raw) {
    const out = [];
    let cur = null, subjectHint = null;
    const OPT = /^\s*[\(\[]?\s*(أ|ا|إ|ب|ج|د|[a-dA-D])\s*[\)\]\-\.:\/ـ]\s*(.*)$/;
    const ANS = /^\s*(?:ال)?(?:إجابة|اجابة|جواب|حل|answer)\s*(?:الصحيحة|الصحيح|الصح)?\s*(?:هي|هو)?\s*[:：\-=]?\s*[\(\[]?\s*(أ|ا|إ|ب|ج|د|[a-dA-D1-4])(?![a-zA-Z])/i;
    const EXP = /^\s*(?:الشرح|التوضيح|التعليل|التفسير|explanation)\s*[:：\-]?\s*(.*)$/i;
    const QNUM = /^\s*(?:س\s*)?(?:سؤال\s*)?\(?\d{1,4}\s*[\)\-\.:ـ]\s*/;
    const MARK = /\s*(✅|✔️|✔|☑️|\(صح\)|\(صحيح\)|✓)\s*/g;
    const finish = () => { if (cur && (cur.text || cur.options.length)) out.push(cur); cur = null; };
    let bookHint = null, diffHint = null;
    const DIFF = /^\s*(?:الصعوبة|مستوى الصعوبة|المستوى|difficulty)\s*[:：\-]?\s*(.+)$/i;
    const start = text => { finish(); cur = { text: text || "", options: [], correct: null, explanation: "", subject: subjectHint, book: bookHint, difficulty: diffHint }; };
    const lines = String(raw || "").replace(/\r/g, "").split("\n")
      .map(l => l.replace(/^\[[^\]]{0,40}\]\s*[^:]{0,40}:\s*/, "").trim());   // إزالة "[التاريخ] الاسم:" من نسخ تيليجرام
    for (const line of lines) {
      if (!line) { if (cur && cur.options.length >= 4) finish(); continue; }
      const head = line.replace(/^[#\-\*•\s]+|[:\-\s]+$/g, "");
      const bk = head.length < 22 ? normalizeBook(head) : null;
      if (bk) { finish(); subjectHint = bk.subject; bookHint = bk.book; continue; }
      const sub = normalizeSubject(head);
      if (sub && line.length < 20) { finish(); subjectHint = sub; bookHint = null; continue; }
      let m;
      if ((m = line.match(DIFF)) && normalizeDifficulty(m[1])) { if (cur) cur.difficulty = normalizeDifficulty(m[1]); else diffHint = normalizeDifficulty(m[1]); continue; }
      if ((m = line.match(ANS)) && cur) { cur.correct = normalizeAnswer(m[1]); continue; }
      if ((m = line.match(EXP)) && cur) { cur.explanation = m[1]; continue; }
      if ((m = line.match(OPT)) && cur && cur.text && cur.options.length < 4) {
        const marked = MARK.test(m[2]); MARK.lastIndex = 0;
        const letter = normalizeAnswer(m[1]);
        cur.options.push(m[2].replace(MARK, " ").trim());
        if (marked) cur.correct = letter || "abcd"[cur.options.length - 1];
        continue;
      }
      if (!cur || cur.options.length >= 4 || QNUM.test(line) && cur.options.length) { start(line.replace(QNUM, "")); continue; }
      if (!cur.options.length) cur.text = (cur.text ? cur.text + "\n" : "") + line.replace(QNUM, "");
      else if (cur.explanation) cur.explanation += "\n" + line;
      else cur.options[cur.options.length - 1] += " " + line;
    }
    finish();
    return out.map(c => { const g = c.book ? null : guessSubject(c.text + " " + c.options.join(" ")); const subj = g && g !== c.subject ? g : (c.subject || g); return {
      // عنوان المادة/الكتاب يُطبق، إلا إذا دلّ نص السؤال بوضوح على مادة أخرى (يُعلَّم للمراجعة)
      subject: subj, guessed: !c.subject || (!!g && g !== c.subject),
      book: c.book && subj === c.subject ? c.book : null, difficulty: c.difficulty || null,
      text: c.text.trim(), option_a: c.options[0] || null, option_b: c.options[1] || null, option_c: c.options[2] || null, option_d: c.options[3] || null,
      correct: c.correct, explanation: c.explanation.trim() || null
    }; });
  }

  // ---------- مستوى المهارة ----------
  function level(pct) {
    if (pct >= 75) return { key: "strong", label: "قوية", color: "#16a34a" };
    if (pct >= 50) return { key: "mid", label: "متوسطة", color: "#a16207" };
    return { key: "weak", label: "ضعيفة", color: "#dc2626" };
  }

  // يجمع صفوف {subject, category, skill, answered, correct} حسب مفتاح
  function groupStats(rows, keyFn) {
    const m = new Map();
    for (const r of rows) {
      const k = keyFn(r);
      const g = m.get(k) || { key: k, subject: r.subject, answered: 0, correct: 0 };
      g.answered += r.answered; g.correct += r.correct;
      m.set(k, g);
    }
    return [...m.values()].map(g => ({ ...g, pct: g.answered ? Math.round(g.correct / g.answered * 100) : 0 }))
      .sort((a, b) => b.pct - a.pct);
  }
  const catOf = q => (q.category || "").trim() || "غير مصنف";
  const skillOf = q => (q.skill || "").trim() || "غير محددة";

  // ---------- حساب الطالب ----------
  // يعمل مع Supabase، أو محليًا في وضع التجربة إذا لم تُربط القاعدة
  const STUDENT_KEY = "najm_student_v1";
  const DEMO_KEY = "najm_demo_data_v1";
  const demo = {
    load() { try { return JSON.parse(localStorage.getItem(DEMO_KEY)) || {}; } catch { return {}; } },
    save(d) { localStorage.setItem(DEMO_KEY, JSON.stringify(d)); }
  };
  function demoData() {
    const d = demo.load();
    d.profile ||= { full_name: "طالب تجريبي", class_name: "" };
    d.attempts ||= []; d.bank ||= []; d.stars ||= []; d.reports ||= [];
    return d;
  }
  function useDemo() { const s = student.get(); return !client() || !s || s.demo; }
  async function rpc(name, args) {
    const { data, error } = await client().rpc(name, { p_token: student.get().token, ...args });
    if (error) {
      if (/الجلسة/.test(error.message)) { student.logout(); location.reload(); }
      throw new Error(error.message);
    }
    return data;
  }

  const student = {
    get() { try { return JSON.parse(localStorage.getItem(STUDENT_KEY) || "null"); } catch { return null; } },
    async login(nid, password) {
      nid = String(nid).trim();
      const db = client();
      if (!db) {
        const s = { token: "demo", national_id: nid, demo: true };
        localStorage.setItem(STUDENT_KEY, JSON.stringify(s)); return s;
      }
      const { data, error } = await db.rpc("student_login", { p_national_id: nid, p_password: password });
      if (error) throw new Error(error.message);
      const s = { token: data[0].token, national_id: nid };
      localStorage.setItem(STUDENT_KEY, JSON.stringify(s));
      return s;
    },
    // رمز مؤقت يرسله موقع تمكّن بعد دخول الطالب هناك
    async ssoLogin(code) {
      const db = client();
      if (!db) throw new Error("قاعدة البيانات غير مربوطة.");
      const { data, error } = await db.rpc("student_sso_login", { p_code: code });
      if (error || !data || !data.length) throw new Error("انتهت صلاحية رابط الدخول. ارجع إلى تمكّن واختر التحصيلي مرة ثانية.");
      const s = { token: data[0].token, national_id: data[0].national_id, via: "tamakkon" };
      localStorage.setItem(STUDENT_KEY, JSON.stringify(s));
      return s;
    },
    logout() { localStorage.removeItem(STUDENT_KEY); },

    async profile() {
      if (useDemo()) return demoData().profile;
      return (await rpc("student_profile"))[0];
    },
    async updateProfile(p) {
      if (useDemo()) { const d = demoData(); Object.assign(d.profile, p); demo.save(d); return; }
      await rpc("student_update_profile", { p_avatar: p.avatar, p_city: p.city, p_school: p.school, p_grade: p.grade });
    },

    // answers: [{question_id, chosen, correct, seconds}]
    async submit(mode, title, answers) {
      if (useDemo()) {
        const d = demoData();
        const bank = new Set(d.bank.map(String));
        d.corrected = d.corrected || [];
        answers.forEach(a => {
          const id = String(a.question_id);
          if (a.correct) { if (bank.delete(id)) { d.corrected = d.corrected.filter(c => c.question_id !== id); d.corrected.unshift({ question_id: id, corrected_at: new Date().toISOString() }); } }
          else { bank.add(id); d.corrected = d.corrected.filter(c => c.question_id !== id); }
        });
        d.bank = [...bank];
        d.attempts.unshift({ id: Date.now(), mode, title, total: answers.length, correct: answers.filter(a => a.correct).length,
          created_at: new Date().toISOString(),
          answers: answers.map(a => ({ question_id: String(a.question_id), chosen: a.chosen, is_correct: a.correct, seconds: a.seconds })) });
        d.attempts = d.attempts.slice(0, 100);
        demo.save(d); return d.attempts[0].id;
      }
      return await rpc("student_submit", { p_mode: mode, p_title: title,
        p_answers: answers.map(a => ({ question_id: Number(a.question_id), chosen: a.chosen || null, seconds: a.seconds })) });
    },
    // اختبارات الموجه المفتوحة الآن (اختبار الأسبوع وغيره)
    async exams() {
      if (useDemo()) return [];
      return (await rpc("student_exams")).map(e => ({ ...e, question_ids: (e.question_ids || []).map(String) }));
    },
    async examStart(examId) {
      if (useDemo()) return;
      await rpc("student_exam_start", { p_exam_id: Number(examId) });
    },
    async submitExam(examId, answers) {
      return await rpc("student_submit_exam", { p_exam_id: Number(examId),
        p_answers: answers.map(a => ({ question_id: Number(a.question_id), chosen: a.chosen || null, seconds: a.seconds })) });
    },
    // أوائل آخر اختبارات الصف
    async leaderboard() {
      if (useDemo()) return [];
      try { return await rpc("student_leaderboard"); }
      catch (e) { if (/student_leaderboard/.test(e.message || "")) return []; throw e; }
    },
    // 🔥 عدد الأسابيع المتتالية التي تدرّب فيها
    async streak() {
      if (useDemo()) return 0;
      try { return Number(await rpc("student_streak")) || 0; }
      catch (e) { return 0; }
    },
    // إعدادات عامة من الموجه (مثل موعد اختبار التحصيلي)
    async settings() {
      const db = client(); if (!db) return {};
      const { data, error } = await db.from("app_settings").select("key,value");
      if (error) return {};
      return Object.fromEntries((data || []).map(r => [r.key, r.value]));
    },
    // شهادات الطالب التي نشرها الموجه + تصميم الشهادة المعتمد
    async certificates() {
      if (useDemo()) return [];
      try { return await rpc("student_certificates"); }
      catch (e) { if (/student_certificates/.test(e.message || "")) return []; throw e; }
    },
    async certDesign() {
      if (useDemo()) return null;
      const r = (await rpc("student_cert_design"))[0];
      const d = r && r.design;
      return typeof d === "string" ? JSON.parse(d) : (d || null);
    },
    // الأسئلة التي أخطأ فيها ثم حلّها صحيحًا
    async corrected() {
      if (useDemo()) return (demoData().corrected || []);
      try { return (await rpc("student_corrected")).map(c => ({ ...c, question_id: String(c.question_id) })); }
      catch (e) { if (/student_corrected/.test(e.message || "")) return []; throw e; }
    },
    async wrongBank() {
      if (useDemo()) return demoData().bank.map(String);
      return (await rpc("student_wrong_bank")).map(String);
    },
    async attempts() {
      if (useDemo()) return demoData().attempts.map(({ answers, ...a }) => a);
      return await rpc("student_attempts");
    },
    async attemptAnswers(id) {
      if (useDemo()) return (demoData().attempts.find(a => a.id === id) || { answers: [] }).answers;
      return (await rpc("student_attempt_answers", { p_attempt_id: id })).map(a => ({ ...a, question_id: String(a.question_id) }));
    },
    // صفوف {subject, category, skill, answered, correct} لتحليلات الطالب
    async stats(byId) {
      if (useDemo()) {
        const rows = [];
        for (const at of demoData().attempts) for (const a of at.answers) {
          const q = byId[a.question_id]; if (!q) continue;
          rows.push({ subject: q.subject, category: catOf(q), skill: skillOf(q), answered: 1, correct: a.is_correct ? 1 : 0 });
        }
        return rows;
      }
      return await rpc("student_stats");
    },
    async stars() {
      if (useDemo()) return demoData().stars.map(String);
      return (await rpc("student_stars")).map(String);
    },
    async toggleStar(qid) {
      if (useDemo()) {
        const d = demoData(); const i = d.stars.indexOf(String(qid));
        if (i >= 0) d.stars.splice(i, 1); else d.stars.push(String(qid));
        demo.save(d); return i < 0;
      }
      return await rpc("student_toggle_star", { p_question_id: Number(qid) });
    },
    async report(qid, message) {
      if (!String(message || "").trim()) throw new Error("اكتب وصف المشكلة");
      if (useDemo()) { const d = demoData(); d.reports.push({ qid, message }); demo.save(d); return; }
      await rpc("student_report", { p_question_id: Number(qid), p_message: message });
    }
  };

  return { SUBJECTS, LETTERS, BOOKS, DIFFICULTY, normalizeDifficulty, normalizeBook, normalizeSubject, normalizeAnswer, isConfigured, client, loadQuestions, escapeHtml, guessSubject, parseQuestionText,
           level, groupStats, catOf, skillOf, student };
})();
