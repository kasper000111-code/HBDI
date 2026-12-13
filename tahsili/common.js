// أدوات مشتركة بين صفحة الطالب وصفحة الإدارة
window.Tahsili = (function () {
  const SUBJECTS = {
    math: "الرياضيات",
    physics: "الفيزياء",
    chemistry: "الكيمياء",
    biology: "الأحياء"
  };
  const LETTERS = { a: "أ", b: "ب", c: "ج", d: "د" };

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

  // ---------- مستوى المهارة ----------
  function level(pct) {
    if (pct >= 75) return { key: "strong", label: "قوية", color: "#86efac" };
    if (pct >= 50) return { key: "mid", label: "متوسطة", color: "#fde047" };
    return { key: "weak", label: "ضعيفة", color: "#fca5a5" };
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
  const STUDENT_KEY = "tahsili_student_v1";
  const LOCAL_BANK = "tahsili_demo_bank_v1";
  const student = {
    get() { try { return JSON.parse(localStorage.getItem(STUDENT_KEY) || "null"); } catch { return null; } },
    async login(nid, password) {
      nid = String(nid).trim();
      const db = client();
      if (!db) {
        const s = { token: "demo", full_name: "طالب تجريبي", class_name: "", national_id: nid, demo: true };
        localStorage.setItem(STUDENT_KEY, JSON.stringify(s)); return s;
      }
      const { data, error } = await db.rpc("student_login", { p_national_id: nid, p_password: password });
      if (error) throw new Error(error.message);
      const s = { ...data[0], national_id: nid };
      localStorage.setItem(STUDENT_KEY, JSON.stringify(s));
      return s;
    },
    logout() { localStorage.removeItem(STUDENT_KEY); },
    async submit(mode, answers) {
      const s = this.get(); const db = client();
      if (!db || s.demo) {
        const bank = new Set(JSON.parse(localStorage.getItem(LOCAL_BANK) || "[]"));
        answers.forEach(a => a.correct ? bank.delete(String(a.question_id)) : bank.add(String(a.question_id)));
        localStorage.setItem(LOCAL_BANK, JSON.stringify([...bank]));
        return;
      }
      const { error } = await db.rpc("student_submit", { p_token: s.token, p_mode: mode,
        p_answers: answers.map(a => ({ question_id: Number(a.question_id), chosen: a.chosen || null, seconds: a.seconds })) });
      if (error) throw new Error(error.message);
    },
    async wrongBank() {
      const s = this.get(); const db = client();
      if (!db || s.demo) return JSON.parse(localStorage.getItem(LOCAL_BANK) || "[]");
      const { data, error } = await db.rpc("student_wrong_bank", { p_token: s.token });
      if (error) throw new Error(error.message);
      return data.map(String);
    }
  };

  return { SUBJECTS, LETTERS, normalizeSubject, normalizeAnswer, isConfigured, client, loadQuestions, escapeHtml,
           level, groupStats, catOf, skillOf, student };
})();
