// أسئلة تجريبية (من إعداد الموقع) تُستخدم فقط عندما لا تكون قاعدة البيانات مربوطة
window.SAMPLE_QUESTIONS = [
  { id: "s1", subject: "math", text: "ما حل المعادلة 2س + 6 = 14 ؟", option_a: "س = 3", option_b: "س = 4", option_c: "س = 5", option_d: "س = 10", correct: "b", explanation: "2س = 14 − 6 = 8، إذن س = 4." },
  { id: "s2", subject: "math", text: "مشتقة الدالة ص = س³ هي:", option_a: "3س²", option_b: "س²", option_c: "3س", option_d: "س⁴ ÷ 4", correct: "a", explanation: "مشتقة سⁿ هي ن·سⁿ⁻¹، إذن 3س²." },
  { id: "s3", subject: "math", text: "قيمة جا 30° تساوي:", option_a: "1", option_b: "√3 ÷ 2", option_c: "½", option_d: "0", correct: "c", explanation: "جا 30° = ½." },
  { id: "s4", subject: "physics", text: "وحدة قياس القوة في النظام الدولي هي:", option_a: "الجول", option_b: "الواط", option_c: "النيوتن", option_d: "الباسكال", correct: "c", explanation: "القوة تقاس بالنيوتن (كجم·م/ث²)." },
  { id: "s5", subject: "physics", text: "جسم كتلته 2 كجم يتحرك بتسارع 3 م/ث². ما القوة المؤثرة عليه؟", option_a: "1.5 نيوتن", option_b: "5 نيوتن", option_c: "6 نيوتن", option_d: "9 نيوتن", correct: "c", explanation: "ق = ك × ت = 2 × 3 = 6 نيوتن." },
  { id: "s6", subject: "physics", text: "سرعة الضوء في الفراغ تقريبًا:", option_a: "3 × 10⁸ م/ث", option_b: "3 × 10⁵ م/ث", option_c: "340 م/ث", option_d: "3 × 10⁶ م/ث", correct: "a", explanation: "سرعة الضوء في الفراغ ≈ 3 × 10⁸ م/ث." },
  { id: "s7", subject: "chemistry", text: "العدد الذري لعنصر الكربون هو:", option_a: "12", option_b: "6", option_c: "8", option_d: "14", correct: "b", explanation: "الكربون عدده الذري 6 وعدده الكتلي الشائع 12." },
  { id: "s8", subject: "chemistry", text: "محلول رقمه الهيدروجيني (pH) يساوي 3 يكون:", option_a: "قاعديًا", option_b: "متعادلًا", option_c: "حمضيًا", option_d: "ملحيًا", correct: "c", explanation: "pH أقل من 7 يعني أن المحلول حمضي." },
  { id: "s9", subject: "chemistry", text: "نوع الرابطة في جزيء كلوريد الصوديوم NaCl:", option_a: "أيونية", option_b: "تساهمية", option_c: "فلزية", option_d: "هيدروجينية", correct: "a", explanation: "تنتقل الإلكترونات من الصوديوم إلى الكلور فتتكون رابطة أيونية." },
  { id: "s10", subject: "biology", text: "العضية المسؤولة عن إنتاج الطاقة في الخلية:", option_a: "الرايبوسوم", option_b: "جهاز جولجي", option_c: "الميتوكوندريا", option_d: "الفجوة", correct: "c", explanation: "الميتوكوندريا تنتج ATP بعملية التنفس الخلوي." },
  { id: "s11", subject: "biology", text: "عدد الكروموسومات في الخلية الجسمية للإنسان:", option_a: "23", option_b: "46", option_c: "44", option_d: "92", correct: "b", explanation: "الخلية الجسمية تحتوي 46 كروموسومًا (23 زوجًا)." },
  { id: "s12", subject: "biology", text: "تحدث عملية البناء الضوئي في:", option_a: "البلاستيدات الخضراء", option_b: "النواة", option_c: "الجدار الخلوي", option_d: "الميتوكوندريا", correct: "a", explanation: "البلاستيدات الخضراء تحتوي الكلوروفيل الذي يمتص الضوء." }
];
