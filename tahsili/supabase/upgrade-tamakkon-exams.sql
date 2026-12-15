-- =====================================================================
-- تحديث منصة النجم: ربط تمكّن + اختبارات الموجه ولوحة الأوائل
-- الطالب يدخل في تمكّن، ويختار «التحصيلي»، فيطلب خادم تمكّن رمز دخول مؤقتًا
-- (صالح دقيقتين ولمرة واحدة) وينقل الطالب إلى هنا بدون كلمة مرور ثانية.
--
-- التشغيل (مرة واحدة): Supabase ← SQL Editor ← New query ← الصق الملف كله ← Run
-- ثم شغّل في استعلام جديد:   select public.tamakkon_new_secret();
-- وانسخ الناتج إلى tamakkon-config.php في المفتاح 'tahsili_sso_secret'.
-- لا يحذف أي بيانات. تشغيله مرة ثانية آمن.
-- =====================================================================

-- أرقام هوية تمكّن قد تكون من 5 إلى 15 رقمًا
alter table public.students drop constraint if exists students_national_id_check;
alter table public.students add constraint students_national_id_check check (national_id ~ '^[0-9]{5,15}$');

-- أسرار الخادم (لا يقرؤها أحد من الموقع)
create table if not exists public.app_secrets (
  key   text primary key,
  value text not null
);
alter table public.app_secrets enable row level security;
revoke all on public.app_secrets from anon, authenticated;

-- رموز الدخول المؤقتة
create table if not exists public.sso_codes (
  code       uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  expires    timestamptz not null
);
alter table public.sso_codes enable row level security;
revoke all on public.sso_codes from anon, authenticated;

-- ينشئ سرًا جديدًا (ويلغي القديم) ويعرضه مرة واحدة لتنسخه إلى إعدادات تمكّن
create or replace function public.tamakkon_new_secret() returns text
language plpgsql volatile security definer set search_path = public, extensions as $$
declare s text := encode(gen_random_bytes(32), 'hex');
begin
  insert into public.app_secrets (key, value) values ('tamakkon_sso', encode(digest(s, 'sha256'), 'hex'))
  on conflict (key) do update set value = excluded.value;
  return s;
end $$;
revoke execute on function public.tamakkon_new_secret() from public, anon, authenticated;

-- يستدعيه خادم تمكّن فقط (بالسر): ينشئ الطالب أو يحدّث اسمه وصفه وفصله، ويعيد رمزًا مؤقتًا
create or replace function public.tamakkon_sso(p_secret text, p_national_id text, p_full_name text, p_grade text, p_class_name text)
returns uuid
language plpgsql volatile security definer set search_path = public, extensions as $$
declare sid uuid; c uuid;
begin
  if p_secret is null or not exists (select 1 from public.app_secrets
      where key = 'tamakkon_sso' and value = encode(digest(p_secret, 'sha256'), 'hex')) then
    perform pg_sleep(1);
    raise exception 'not allowed';
  end if;
  p_national_id := trim(p_national_id);
  if p_national_id !~ '^[0-9]{5,15}$' then raise exception 'رقم هوية غير صالح'; end if;

  insert into public.students as s (national_id, full_name, class_name, grade, password_hash)
  values (p_national_id, left(trim(p_full_name), 200), nullif(left(trim(p_class_name), 50), ''), nullif(left(trim(p_grade), 40), ''),
          crypt(encode(gen_random_bytes(16), 'hex'), gen_salt('bf')))
  on conflict on constraint students_national_id_key do update
    set full_name = excluded.full_name, class_name = excluded.class_name,
        grade = coalesce(excluded.grade, s.grade)
  returning s.id into sid;

  delete from public.sso_codes where expires < now();
  insert into public.sso_codes (student_id, expires) values (sid, now() + interval '2 minutes') returning code into c;
  return c;
end $$;
revoke execute on function public.tamakkon_sso(text, text, text, text, text) from public;
grant execute on function public.tamakkon_sso(text, text, text, text, text) to anon, authenticated;

-- تستدعيه صفحة الطالب: يستبدل الرمز المؤقت بجلسة دخول عادية
create or replace function public.student_sso_login(p_code uuid)
returns table (token uuid, national_id text, full_name text)
language plpgsql volatile security definer set search_path = public as $$
declare sid uuid; t uuid := gen_random_uuid();
begin
  delete from public.sso_codes where code = p_code and expires > now() returning student_id into sid;
  if sid is null then
    perform pg_sleep(1);
    raise exception 'انتهت صلاحية رابط الدخول';
  end if;
  update public.students set token = t, token_expires = now() + interval '30 days' where id = sid;
  return query select t, s.national_id, s.full_name from public.students s where s.id = sid;
end $$;
revoke execute on function public.student_sso_login(uuid) from public;
grant execute on function public.student_sso_login(uuid) to anon, authenticated;

-- الصف يُحدَّد مرة واحدة (من تمكّن أو أول دخول) ولا يغيّره الطالب
create or replace function public.student_update_profile(p_token uuid, p_avatar text, p_city text, p_school text, p_grade text)
returns void
language plpgsql security definer set search_path = public as $$
declare sid uuid := public._student_from_token(p_token);
begin
  if sid is null then raise exception 'انتهت الجلسة، سجّل الدخول مرة أخرى'; end if;
  update public.students set avatar = left(p_avatar, 20), city = left(p_city, 80),
         school = left(p_school, 120),
         grade = coalesce(nullif(grade, ''), left(p_grade, 40)) where id = sid;
end $$;

-- =====================================================================
-- اختبارات الموجه ولوحة الأوائل
-- الموجه ينشئ اختبارًا (مادة أو كل المواد، عدد أسئلة، صف، موعد فتح وإغلاق)،
-- فيأخذ كل طلاب الصف نفس الأسئلة بترتيب مختلف. الترتيب: الأعلى درجة ثم الأسرع.
-- من كرّر الاختبار يظهر بالأحمر مع عدد مرات التكرار ولا يدخل المراكز.
-- =====================================================================
create table if not exists public.exams (
  id            bigint generated always as identity primary key,
  title         text not null,
  subject       text check (subject is null or subject in ('math','physics','chemistry','biology')),  -- فارغ = كل المواد
  grade         text,                                   -- فارغ = كل الصفوف
  question_ids  bigint[] not null,
  seconds_per_q int not null default 50 check (seconds_per_q between 10 and 600),
  opens_at      timestamptz not null default now(),
  closes_at     timestamptz not null,
  is_active     boolean not null default true,
  created_at    timestamptz not null default now()
);
alter table public.exams enable row level security;
revoke all on public.exams from anon;
drop policy if exists "admins manage exams" on public.exams;
create policy "admins manage exams" on public.exams for all to authenticated using (public.is_admin()) with check (public.is_admin());
grant select, insert, update, delete on public.exams to authenticated;

alter table public.attempts drop constraint if exists attempts_mode_check;
alter table public.attempts add constraint attempts_mode_check check (mode in ('practice','mock','bank','exam'));
alter table public.attempts add column if not exists exam_id bigint references public.exams(id) on delete set null;
alter table public.attempts add column if not exists seconds int;   -- زمن الاختبار كما قاسه الخادم
create index if not exists attempts_exam_idx on public.attempts(exam_id);

-- بداية كل محاولة (لقياس الزمن من الخادم)
create table if not exists public.exam_starts (
  student_id uuid not null references public.students(id) on delete cascade,
  exam_id    bigint not null references public.exams(id) on delete cascade,
  started_at timestamptz not null default now(),
  primary key (student_id, exam_id)
);
alter table public.exam_starts enable row level security;
revoke all on public.exam_starts from anon, authenticated;

-- الاختبارات المفتوحة للطالب الآن
create or replace function public.student_exams(p_token uuid)
returns table (id bigint, title text, subject text, question_ids bigint[], seconds_per_q int, closes_at timestamptz, my_attempts int)
language plpgsql stable security definer set search_path = public as $$
declare sid uuid := public._student_from_token(p_token); g text;
begin
  if sid is null then raise exception 'انتهت الجلسة، سجّل الدخول مرة أخرى'; end if;
  select s.grade into g from public.students s where s.id = sid;
  return query
    select e.id, e.title, e.subject, e.question_ids, e.seconds_per_q, e.closes_at,
           (select count(*)::int from public.attempts a where a.exam_id = e.id and a.student_id = sid)
    from public.exams e
    where e.is_active and now() between e.opens_at and e.closes_at
      and (e.grade is null or e.grade = g)
    order by e.closes_at;
end $$;

create or replace function public._open_exam_for(sid uuid, p_exam_id bigint) returns public.exams
language plpgsql stable security definer set search_path = public as $$
declare e public.exams; g text;
begin
  select s.grade into g from public.students s where s.id = sid;
  select * into e from public.exams where id = p_exam_id;
  if e.id is null or not e.is_active or now() not between e.opens_at and e.closes_at + interval '5 minutes'
     or (e.grade is not null and e.grade is distinct from g) then
    raise exception 'هذا الاختبار غير متاح الآن';
  end if;
  return e;
end $$;
revoke execute on function public._open_exam_for(uuid, bigint) from public, anon, authenticated;

create or replace function public.student_exam_start(p_token uuid, p_exam_id bigint) returns void
language plpgsql security definer set search_path = public as $$
declare sid uuid := public._student_from_token(p_token); e public.exams;
begin
  if sid is null then raise exception 'انتهت الجلسة، سجّل الدخول مرة أخرى'; end if;
  e := public._open_exam_for(sid, p_exam_id);
  insert into public.exam_starts (student_id, exam_id) values (sid, e.id)
  on conflict (student_id, exam_id) do update set started_at = now();
end $$;

-- تسليم اختبار الموجه: تُقبل فقط أسئلة هذا الاختبار، والزمن من الخادم
create or replace function public.student_submit_exam(p_token uuid, p_exam_id bigint, p_answers jsonb) returns bigint
language plpgsql security definer set search_path = public as $$
declare sid uuid := public._student_from_token(p_token); e public.exams; aid bigint; st timestamptz; ans jsonb;
begin
  if sid is null then raise exception 'انتهت الجلسة، سجّل الدخول مرة أخرى'; end if;
  e := public._open_exam_for(sid, p_exam_id);
  -- كل أسئلة الاختبار تُسجَّل (غير المجاب عنها = خطأ)
  select coalesce(jsonb_agg(coalesce(a.v, jsonb_build_object('question_id', q.qid, 'chosen', null)) order by q.ord), '[]'::jsonb) into ans
  from unnest(e.question_ids) with ordinality as q(qid, ord)
  left join lateral (select x as v from jsonb_array_elements(p_answers) x where (x->>'question_id')::bigint = q.qid limit 1) a on true;
  aid := public.student_submit(p_token, 'exam', e.title, ans);
  select started_at into st from public.exam_starts where student_id = sid and exam_id = e.id;
  update public.attempts set exam_id = e.id,
    seconds = case when st is not null then greatest(1, extract(epoch from now() - st)::int)
                   else (select sum((x->>'seconds')::int) from jsonb_array_elements(p_answers) x) end
  where id = aid;
  delete from public.exam_starts where student_id = sid and exam_id = e.id;
  return aid;
end $$;

-- لوحة الأوائل لاختبار: سطر لكل طالب (أول محاولة + عدد المحاولات + أفضل محاولة)
create or replace function public.counselor_exam_board(p_exam_id bigint)
returns table (student_id uuid, full_name text, class_name text, grade text, attempts int,
               first_correct int, total int, first_seconds int, first_at timestamptz, best_correct int)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  return query
    with a as (
      select at.*, row_number() over (partition by at.student_id order by at.created_at) rn,
             count(*) over (partition by at.student_id) n, max(at.correct) over (partition by at.student_id) best
      from public.attempts at where at.exam_id = p_exam_id)
    select s.id, s.full_name, s.class_name, s.grade, a.n::int, a.correct, a.total, a.seconds, a.created_at, a.best
    from a join public.students s on s.id = a.student_id
    where a.rn = 1;
end $$;
revoke execute on function public.counselor_exam_board(bigint) from public, anon;
grant execute on function public.counselor_exam_board(bigint) to authenticated;

-- عدد المشاركين في كل اختبار (لقائمة الاختبارات)
create or replace function public.counselor_exam_counts()
returns table (exam_id bigint, students int, attempts int)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  return query select a.exam_id, count(distinct a.student_id)::int, count(*)::int from public.attempts a where a.exam_id is not null group by a.exam_id;
end $$;
revoke execute on function public.counselor_exam_counts() from public, anon;
grant execute on function public.counselor_exam_counts() to authenticated;

revoke execute on function public.student_exams(uuid) from public;
revoke execute on function public.student_exam_start(uuid, bigint) from public;
revoke execute on function public.student_submit_exam(uuid, bigint, jsonb) from public;
grant execute on function public.student_exams(uuid) to anon, authenticated;
grant execute on function public.student_exam_start(uuid, bigint) to anon, authenticated;
grant execute on function public.student_submit_exam(uuid, bigint, jsonb) to anon, authenticated;

-- =====================================================================
-- ملف «أخطائي»: الخطأ يدخل «تحتاج حل»، وعند حلّه صحيحًا ينتقل إلى «تم تصحيحها»
-- =====================================================================
create table if not exists public.corrected_bank (
  student_id   uuid not null references public.students(id) on delete cascade,
  question_id  bigint not null references public.questions(id) on delete cascade,
  corrected_at timestamptz not null default now(),
  primary key (student_id, question_id)
);
alter table public.corrected_bank enable row level security;
revoke all on public.corrected_bank from anon, authenticated;
drop policy if exists "admins read corrected bank" on public.corrected_bank;
create policy "admins read corrected bank" on public.corrected_bank for select to authenticated using (public.is_admin());
grant select on public.corrected_bank to authenticated;

create or replace function public.student_submit(p_token uuid, p_mode text, p_title text, p_answers jsonb)
returns bigint
language plpgsql security definer set search_path = public as $$
declare sid uuid := public._student_from_token(p_token); aid bigint;
begin
  if sid is null then raise exception 'انتهت الجلسة، سجّل الدخول مرة أخرى'; end if;

  insert into public.attempts (student_id, mode, title, total, correct)
  values (sid, p_mode, left(p_title, 200), 0, 0) returning id into aid;

  insert into public.attempt_answers (attempt_id, question_id, chosen, is_correct, seconds)
  select aid, q.id, nullif(a->>'chosen', ''), coalesce(a->>'chosen', '') = q.correct, (a->>'seconds')::int
  from jsonb_array_elements(p_answers) a
  join public.questions q on q.id = (a->>'question_id')::bigint
  on conflict do nothing;

  update public.attempts set
    total   = (select count(*) from public.attempt_answers where attempt_id = aid),
    correct = (select count(*) from public.attempt_answers where attempt_id = aid and is_correct)
  where id = aid;

  -- الخاطئ يدخل «تحتاج حل» (ويخرج من «تم تصحيحها» إن كان فيها)
  insert into public.wrong_bank (student_id, question_id)
  select sid, question_id from public.attempt_answers where attempt_id = aid and not is_correct
  on conflict do nothing;
  delete from public.corrected_bank c using public.attempt_answers aa
  where aa.attempt_id = aid and not aa.is_correct and c.student_id = sid and c.question_id = aa.question_id;

  -- الصحيح لسؤال كان في «تحتاج حل» ينتقل إلى «تم تصحيحها»
  insert into public.corrected_bank (student_id, question_id)
  select sid, w.question_id from public.wrong_bank w join public.attempt_answers aa on aa.question_id = w.question_id
  where aa.attempt_id = aid and aa.is_correct and w.student_id = sid
  on conflict (student_id, question_id) do update set corrected_at = now();
  delete from public.wrong_bank w using public.attempt_answers aa
  where aa.attempt_id = aid and aa.is_correct and w.student_id = sid and w.question_id = aa.question_id;

  return aid;
end $$;

create or replace function public.student_corrected(p_token uuid)
returns table (question_id bigint, corrected_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare sid uuid := public._student_from_token(p_token);
begin
  if sid is null then raise exception 'انتهت الجلسة، سجّل الدخول مرة أخرى'; end if;
  return query select c.question_id, c.corrected_at from public.corrected_bank c where c.student_id = sid order by c.corrected_at desc;
end $$;
revoke execute on function public.student_corrected(uuid) from public;
grant execute on function public.student_corrected(uuid) to anon, authenticated;

-- =====================================================================
-- «🏆 الأوائل» للطالب: آخر اختبارات صفه، أول 10 بالاسم + ترتيبه هو
-- الترتيب: الأعلى درجة ثم الأسرع، لمن أدّى الاختبار مرة واحدة. التساوي = نفس المركز («مكرر»).
-- =====================================================================
create or replace function public.student_leaderboard(p_token uuid)
returns table (exam_id bigint, title text, closes_at timestamptz, participants int, rnk int,
               full_name text, class_name text, correct int, total int, seconds int, attempts int, is_me boolean)
language plpgsql stable security definer set search_path = public as $$
declare sid uuid := public._student_from_token(p_token); g text;
begin
  if sid is null then raise exception 'انتهت الجلسة، سجّل الدخول مرة أخرى'; end if;
  select s.grade into g from public.students s where s.id = sid;
  return query
    with ex as (
      select e.* from public.exams e
      where e.is_active and e.opens_at <= now() and (e.grade is null or e.grade = g)
        and exists (select 1 from public.attempts a where a.exam_id = e.id)
      order by e.opens_at desc limit 6),
    a as (
      select at.exam_id, at.student_id, at.correct, at.total, at.seconds, at.created_at,
             row_number() over (partition by at.exam_id, at.student_id order by at.created_at) rn,
             count(*) over (partition by at.exam_id, at.student_id) n
      from public.attempts at where at.exam_id in (select ex.id from ex)),
    f as (select * from a where a.rn = 1),
    r as (
      select f.*, case when f.n = 1 then rank() over (partition by f.exam_id, (f.n = 1) order by f.correct desc, coalesce(f.seconds, 999999)) end as rk,
             count(*) over (partition by f.exam_id) as cnt
      from f)
    select ex.id, ex.title, ex.closes_at, r.cnt::int, r.rk::int, s.full_name, s.class_name, r.correct, r.total, r.seconds, r.n::int, r.student_id = sid
    from r join ex on ex.id = r.exam_id join public.students s on s.id = r.student_id
    where (r.rk is not null and r.rk <= 10) or r.student_id = sid
    order by ex.opens_at desc, r.rk nulls last, r.created_at;
end $$;
revoke execute on function public.student_leaderboard(uuid) from public;
grant execute on function public.student_leaderboard(uuid) to anon, authenticated;

-- =====================================================================
-- الشهادات: رمز تحقق (QR) لكل شهادة، ونشرها للطالب ليحمّلها بنفسه
-- =====================================================================
create table if not exists public.certificates (
  code        text primary key,
  k           text not null unique,              -- مفتاح منع التكرار: الطالب + الاختبار، أو الاسم + المركز + المناسبة
  student_id  uuid references public.students(id) on delete cascade,
  exam_id     bigint references public.exams(id) on delete set null,
  name        text not null,
  grade       text, cls text, place text, score text, occasion text, cert_date text,
  published   boolean not null default false,       -- ظاهرة للطالب في صفحة «الأوائل»
  issued_at   timestamptz not null default now()
);
alter table public.certificates enable row level security;
revoke all on public.certificates from anon, authenticated;
grant select, update, delete on public.certificates to authenticated;
drop policy if exists "admins manage certificates" on public.certificates;
create policy "admins manage certificates" on public.certificates for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- تصميم الشهادة المعتمد (القالب، الألوان، الشعار، التوقيعات، الختم) ليستخدمه الطالب عند التحميل
create table if not exists public.cert_design (
  id         int primary key default 1 check (id = 1),
  design     jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.cert_design enable row level security;
revoke all on public.cert_design from anon, authenticated;

-- يصدر (أو يعيد) رمز كل شهادة. p_items: [{student_id, exam_id, name, grade, cls, place, score, occasion, cert_date}]
create or replace function public.admin_issue_certificates(p_items jsonb, p_publish boolean default false)
returns table (k text, code text)
language plpgsql security definer set search_path = public as $$
declare it jsonb; kk text; sid uuid; eid bigint;
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  for it in select * from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) loop
    if coalesce(trim(it->>'name'), '') = '' then continue; end if;
    sid := nullif(it->>'student_id', '')::uuid;
    eid := nullif(it->>'exam_id', '')::bigint;
    kk := case when sid is not null and eid is not null then sid::text || ':' || eid
               else md5(lower(trim(it->>'name')) || '|' || coalesce(it->>'place', '') || '|' || coalesce(it->>'occasion', '')) end;
    insert into public.certificates as c (code, k, student_id, exam_id, name, grade, cls, place, score, occasion, cert_date, published)
    values (upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)), kk, sid, eid, left(trim(it->>'name'), 120),
            left(it->>'grade', 40), left(it->>'cls', 20), left(it->>'place', 60), left(it->>'score', 20), left(it->>'occasion', 200), left(it->>'cert_date', 60),
            coalesce(p_publish, false) and sid is not null)
    on conflict on constraint certificates_k_key do update set
      name = excluded.name, grade = excluded.grade, cls = excluded.cls, place = excluded.place, score = excluded.score,
      occasion = excluded.occasion, cert_date = excluded.cert_date, published = c.published or excluded.published;
    return query select c.k, c.code from public.certificates c where c.k = kk;
  end loop;
end $$;
revoke execute on function public.admin_issue_certificates(jsonb, boolean) from public, anon;
grant execute on function public.admin_issue_certificates(jsonb, boolean) to authenticated;

create or replace function public.admin_save_cert_design(p_design jsonb)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  insert into public.cert_design (id, design, updated_at) values (1, p_design, now())
  on conflict (id) do update set design = excluded.design, updated_at = now();
end $$;
revoke execute on function public.admin_save_cert_design(jsonb) from public, anon;
grant execute on function public.admin_save_cert_design(jsonb) to authenticated;

-- صفحة «تحقق من الشهادة» (متاحة للجميع برمز الشهادة فقط)
create or replace function public.certificate_verify(p_code text)
returns table (name text, grade text, place text, occasion text, cert_date text, issued_at timestamptz)
language sql stable security definer set search_path = public as $$
  select c.name, c.grade, c.place, c.occasion, c.cert_date, c.issued_at
  from public.certificates c where c.code = upper(trim(p_code));
$$;
revoke execute on function public.certificate_verify(text) from public;
grant execute on function public.certificate_verify(text) to anon, authenticated;

-- شهادات الطالب المنشورة + التصميم المعتمد
create or replace function public.student_certificates(p_token uuid)
returns table (code text, name text, grade text, cls text, place text, score text, occasion text, cert_date text, issued_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare sid uuid := public._student_from_token(p_token);
begin
  if sid is null then raise exception 'انتهت الجلسة، سجّل الدخول مرة أخرى'; end if;
  return query select c.code, c.name, c.grade, c.cls, c.place, c.score, c.occasion, c.cert_date, c.issued_at
    from public.certificates c where c.student_id = sid and c.published order by c.issued_at desc;
end $$;
revoke execute on function public.student_certificates(uuid) from public;
grant execute on function public.student_certificates(uuid) to anon, authenticated;

create or replace function public.student_cert_design(p_token uuid)
returns table (design jsonb)
language plpgsql stable security definer set search_path = public as $$
begin
  if public._student_from_token(p_token) is null then raise exception 'انتهت الجلسة، سجّل الدخول مرة أخرى'; end if;
  return query select d.design from public.cert_design d where d.id = 1;
end $$;
revoke execute on function public.student_cert_design(uuid) from public;
grant execute on function public.student_cert_design(uuid) to anon, authenticated;

-- =====================================================================
-- إضافات: 🔥 الأسابيع المتتالية، ⏳ موعد الاختبار، 📈 مقارنة الفصول وأكثر الأسئلة خطأً،
--         📊 ملخص التحصيلي لخادم تمكّن (لوحة المتابعة وتقرير ولي الأمر)
-- =====================================================================

-- التحقق من سر خادم تمكّن (نفس السر المستخدم للدخول الموحّد)
create or replace function public._tamakkon_secret_ok(p_secret text) returns boolean
language sql stable security definer set search_path = public, extensions as $$
  select p_secret is not null and exists (select 1 from public.app_secrets
    where key = 'tamakkon_sso' and value = encode(digest(p_secret, 'sha256'), 'hex'));
$$;
revoke execute on function public._tamakkon_secret_ok(text) from public, anon, authenticated;

-- عدد الأسابيع المتتالية (الأحد إلى السبت بتوقيت الرياض) التي تدرّب فيها الطالب مرة على الأقل.
-- الأسبوع الحالي لا يقطع السلسلة إذا لم يتدرّب فيه بعد.
create or replace function public._streak(sid uuid) returns int
language plpgsql stable security definer set search_path = public as $$
declare today date := (now() at time zone 'Asia/Riyadh')::date; w date; n int := 0;
begin
  w := today - extract(dow from today)::int;
  if not exists (select 1 from public.attempts a where a.student_id = sid and a.total > 0
                 and (a.created_at at time zone 'Asia/Riyadh')::date >= w) then w := w - 7; end if;
  loop
    exit when n >= 104 or not exists (select 1 from public.attempts a where a.student_id = sid and a.total > 0
      and (a.created_at at time zone 'Asia/Riyadh')::date >= w and (a.created_at at time zone 'Asia/Riyadh')::date < w + 7);
    n := n + 1; w := w - 7;
  end loop;
  return n;
end $$;
revoke execute on function public._streak(uuid) from public, anon, authenticated;

create or replace function public.student_streak(p_token uuid) returns int
language plpgsql stable security definer set search_path = public as $$
declare sid uuid := public._student_from_token(p_token);
begin
  if sid is null then raise exception 'انتهت الجلسة، سجّل الدخول مرة أخرى'; end if;
  return public._streak(sid);
end $$;
revoke execute on function public.student_streak(uuid) from public;
grant execute on function public.student_streak(uuid) to anon, authenticated;

-- إعدادات عامة يقرؤها الطلاب (مثل موعد اختبار التحصيلي) ويعدّلها الموجه
create table if not exists public.app_settings (
  key   text primary key,
  value text
);
alter table public.app_settings enable row level security;
revoke all on public.app_settings from anon, authenticated;
grant select on public.app_settings to anon, authenticated;
grant insert, update, delete on public.app_settings to authenticated;
drop policy if exists "anyone reads settings" on public.app_settings;
create policy "anyone reads settings" on public.app_settings for select to anon, authenticated using (true);
drop policy if exists "admins write settings" on public.app_settings;
create policy "admins write settings" on public.app_settings for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- 📈 مقارنة الفصول: لكل فصل ومادة عدد الطلاب والإجابات والصحيح
create or replace function public.counselor_class_compare(p_grade text default null)
returns table (class_name text, subject text, students int, answered int, correct int)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  return query
    select coalesce(nullif(s.class_name, ''), 'بدون فصل'), q.subject, count(distinct s.id)::int, count(*)::int, count(*) filter (where aa.is_correct)::int
    from public.attempt_answers aa
    join public.attempts a on a.id = aa.attempt_id
    join public.students s on s.id = a.student_id
    join public.questions q on q.id = aa.question_id
    where p_grade is null or p_grade = '' or s.grade = p_grade
    group by 1, 2 order by 1, 2;
end $$;
revoke execute on function public.counselor_class_compare(text) from public, anon;
grant execute on function public.counselor_class_compare(text) to authenticated;

-- ❌ أكثر الأسئلة خطأً (سؤال أُجيب 3 مرات على الأقل)، مع أكثر خيار خاطئ اختاره الطلاب
create or replace function public.counselor_most_missed(p_subject text default null, p_grade text default null, p_limit int default 20)
returns table (question_id bigint, subject text, skill text, text text, correct text, answered int, wrong int, top_wrong text, top_wrong_n int)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  return query
    with x as (
      select aa.question_id, aa.chosen, aa.is_correct
      from public.attempt_answers aa join public.attempts a on a.id = aa.attempt_id join public.students s on s.id = a.student_id
      where p_grade is null or p_grade = '' or s.grade = p_grade),
    agg as (
      select x.question_id, count(*)::int n, count(*) filter (where not x.is_correct)::int w from x group by x.question_id having count(*) >= 3),
    tw as (
      select distinct on (x.question_id) x.question_id, x.chosen, count(*) over (partition by x.question_id, x.chosen)::int c
      from x where not x.is_correct and x.chosen is not null
      order by x.question_id, count(*) over (partition by x.question_id, x.chosen) desc)
    select q.id, q.subject, q.skill, coalesce(nullif(q.text, ''), '(سؤال صورة)'), q.correct, agg.n, agg.w, tw.chosen, tw.c
    from agg join public.questions q on q.id = agg.question_id left join tw on tw.question_id = agg.question_id
    where (p_subject is null or p_subject = '' or q.subject = p_subject) and agg.w > 0
    order by agg.w::numeric / agg.n desc, agg.w desc
    limit least(greatest(coalesce(p_limit, 20), 1), 100);
end $$;
revoke execute on function public.counselor_most_missed(text, text, int) from public, anon;
grant execute on function public.counselor_most_missed(text, text, int) to authenticated;

-- 📊 ملخص التحصيلي لكل طالب، يطلبه خادم تمكّن بالسر (لوحة المتابعة وتقرير ولي الأمر)
-- subjects: {"math":[صحيح, مجاب], ...}
create or replace function public.tamakkon_tahsili_summary(p_secret text, p_national_ids text[])
returns table (national_id text, subjects jsonb, answered int, correct int, attempts int, streak int,
               open_mistakes int, weak_skill text, weak_subject text, weak_pct int, last_at timestamptz)
language plpgsql stable security definer set search_path = public, extensions as $$
begin
  if not public._tamakkon_secret_ok(p_secret) then raise exception 'not allowed'; end if;
  if coalesce(array_length(p_national_ids, 1), 0) > 3000 then raise exception 'too many'; end if;
  return query
    with st as (select s.id, s.national_id from public.students s where s.national_id = any(p_national_ids)),
    ans as (
      select st.id sid, q.subject, coalesce(nullif(q.skill, ''), 'غير محددة') skill, aa.is_correct
      from st join public.attempts a on a.student_id = st.id join public.attempt_answers aa on aa.attempt_id = a.id
      join public.questions q on q.id = aa.question_id),
    subj as (select x.sid, jsonb_object_agg(x.subject, jsonb_build_array(x.c, x.n)) j, sum(x.n)::int n, sum(x.c)::int c
             from (select ans.sid, ans.subject, count(*) filter (where ans.is_correct)::int c, count(*)::int n from ans group by 1, 2) x
             group by x.sid),
    weak as (select distinct on (y.sid) y.sid, y.skill, y.subject, round(100.0 * y.c / y.n)::int pct
             from (select ans.sid, ans.subject, ans.skill, count(*) filter (where ans.is_correct) c, count(*) n from ans group by 1, 2, 3 having count(*) >= 3) y
             where y.c::numeric / y.n < 0.75
             order by y.sid, y.c::numeric / y.n, y.n desc)
    select st.national_id, coalesce(subj.j, '{}'::jsonb), coalesce(subj.n, 0), coalesce(subj.c, 0),
           (select count(*)::int from public.attempts a where a.student_id = st.id and a.total > 0),
           public._streak(st.id),
           (select count(*)::int from public.wrong_bank w where w.student_id = st.id),
           weak.skill, weak.subject, weak.pct,
           (select max(a.created_at) from public.attempts a where a.student_id = st.id)
    from st left join subj on subj.sid = st.id left join weak on weak.sid = st.id;
end $$;
revoke execute on function public.tamakkon_tahsili_summary(text, text[]) from public;
grant execute on function public.tamakkon_tahsili_summary(text, text[]) to anon, authenticated;
