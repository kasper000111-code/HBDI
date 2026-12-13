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

  return { SUBJECTS, LETTERS, normalizeSubject, normalizeAnswer, isConfigured, client, loadQuestions, escapeHtml };
})();
