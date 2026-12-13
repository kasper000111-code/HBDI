-- إعداد قاعدة بيانات موقع التحصيلي على Supabase
-- شغّل هذا الملف مرة واحدة من: SQL Editor → New query → الصق → Run
-- غيّر البريد في آخر سطر إلى بريدك (نفس بريد حساب الموجه/الإدارة).
-- يمكن تشغيله أكثر من مرة دون أن يحذف بيانات.

create extension if not exists pgcrypto with schema extensions;

-- =====================================================================
-- 1) الأسئلة
-- =====================================================================
create table if not exists public.questions (
  id           bigint generated always as identity primary key,
  subject      text not null check (subject in ('math','physics','chemistry','biology')),
  category     text,                      -- التصنيف، مثل: جبر، ميكانيكا، كيمياء عضوية
  skill        text,                      -- المهارة، مثل: حل المعادلات، تطبيق قوانين نيوتن
  text         text,
  image_url    text,
  option_a     text,
  option_b     text,
  option_c     text,
  option_d     text,
  correct      text not null check (correct in ('a','b','c','d')),
  explanation  text,
  source       text,
  created_at   timestamptz not null default now(),
  constraint question_has_body check (coalesce(text,'') <> '' or coalesce(image_url,'') <> '')
);
alter table public.questions add column if not exists category text;
alter table public.questions add column if not exists skill text;

-- =====================================================================
-- 2) الموجهون (حسابات Supabase Auth) — يديرون الأسئلة والطلاب
-- =====================================================================
create table if not exists public.admins (
  email text primary key
);

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where lower(email) = lower(auth.jwt() ->> 'email'));
$$;

-- =====================================================================
-- 3) الطلاب ومحاولاتهم وبنك الأخطاء
--    الطالب لا يملك حساب Supabase؛ يدخل برقم الهوية وكلمة مرور عبر دوال RPC
--    وتُحفظ كلمة المرور مشفّرة (bcrypt) فقط.
-- =====================================================================
create table if not exists public.students (
  id             uuid primary key default gen_random_uuid(),
  national_id    text not null unique check (national_id ~ '^[0-9]{10}$'),
  full_name      text not null,
  class_name     text,
  password_hash  text not null,
  token          uuid,
  token_expires  timestamptz,
  created_at     timestamptz not null default now()
);

create table if not exists public.attempts (
  id           bigint generated always as identity primary key,
  student_id   uuid not null references public.students(id) on delete cascade,
  mode         text not null check (mode in ('practice','mock','bank')),
  total        int not null,
  correct      int not null,
  created_at   timestamptz not null default now()
);

create table if not exists public.attempt_answers (
  attempt_id   bigint not null references public.attempts(id) on delete cascade,
  question_id  bigint not null references public.questions(id) on delete cascade,
  chosen       text check (chosen in ('a','b','c','d')),     -- null = لم يُجب / انتهى الوقت
  is_correct   boolean not null,
  seconds      int,
  primary key (attempt_id, question_id)
);

create table if not exists public.wrong_bank (
  student_id   uuid not null references public.students(id) on delete cascade,
  question_id  bigint not null references public.questions(id) on delete cascade,
  added_at     timestamptz not null default now(),
  primary key (student_id, question_id)
);

-- =====================================================================
-- 4) الصلاحيات (RLS)
-- =====================================================================
alter table public.questions       enable row level security;
alter table public.admins          enable row level security;
alter table public.students        enable row level security;
alter table public.attempts        enable row level security;
alter table public.attempt_answers enable row level security;
alter table public.wrong_bank      enable row level security;

drop policy if exists "anyone can read questions" on public.questions;
create policy "anyone can read questions" on public.questions for select using (true);
drop policy if exists "admins insert questions" on public.questions;
create policy "admins insert questions" on public.questions for insert to authenticated with check (public.is_admin());
drop policy if exists "admins update questions" on public.questions;
create policy "admins update questions" on public.questions for update to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "admins delete questions" on public.questions;
create policy "admins delete questions" on public.questions for delete to authenticated using (public.is_admin());

-- الموجه يقرأ بيانات الطلاب ونتائجهم؛ الطالب يصل لبياناته عبر الدوال فقط
drop policy if exists "admins read students" on public.students;
create policy "admins read students" on public.students for select to authenticated using (public.is_admin());
drop policy if exists "admins update students" on public.students;
create policy "admins update students" on public.students for update to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "admins delete students" on public.students;
create policy "admins delete students" on public.students for delete to authenticated using (public.is_admin());
drop policy if exists "admins read attempts" on public.attempts;
create policy "admins read attempts" on public.attempts for select to authenticated using (public.is_admin());
drop policy if exists "admins read answers" on public.attempt_answers;
create policy "admins read answers" on public.attempt_answers for select to authenticated using (public.is_admin());
drop policy if exists "admins read wrong bank" on public.wrong_bank;
create policy "admins read wrong bank" on public.wrong_bank for select to authenticated using (public.is_admin());

-- لا تُعرض أعمدة كلمة المرور والرمز حتى للموجه
revoke all on public.students from anon, authenticated;
grant select (id, national_id, full_name, class_name, created_at) on public.students to authenticated;
grant update (full_name, class_name) on public.students to authenticated;
grant delete on public.students to authenticated;

-- =====================================================================
-- 5) دوال الموجه
-- =====================================================================
create or replace function public._random_password() returns text
language sql volatile as $$
  select lpad((floor(random() * 100000000))::bigint::text, 8, '0');
$$;

-- ينشئ طالبًا أو يحدّث اسمه وفصله، ويعيد كلمة مرور جديدة
create or replace function public.counselor_upsert_student(p_national_id text, p_full_name text, p_class_name text)
returns table (national_id text, full_name text, class_name text, password text)
language plpgsql security definer set search_path = public, extensions as $$
declare pw text := public._random_password();
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  p_national_id := trim(p_national_id);
  if p_national_id !~ '^[0-9]{10}$' then raise exception 'رقم الهوية يجب أن يكون 10 أرقام: %', p_national_id; end if;
  insert into public.students as s (national_id, full_name, class_name, password_hash)
  values (p_national_id, trim(p_full_name), nullif(trim(p_class_name), ''), crypt(pw, gen_salt('bf')))
  on conflict on constraint students_national_id_key do update
    set full_name = excluded.full_name, class_name = excluded.class_name,
        password_hash = excluded.password_hash, token = null, token_expires = null;
  return query select p_national_id, trim(p_full_name), nullif(trim(p_class_name), ''), pw;
end $$;

-- =====================================================================
-- 6) دوال الطالب (تعمل بدون حساب Supabase)
-- =====================================================================
create or replace function public._student_from_token(p_token uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select id from public.students where token = p_token and token_expires > now();
$$;

create or replace function public.student_login(p_national_id text, p_password text)
returns table (token uuid, full_name text, class_name text)
language plpgsql security definer set search_path = public, extensions as $$
declare s public.students; t uuid := gen_random_uuid();
begin
  select * into s from public.students where students.national_id = trim(p_national_id);
  if s.id is null or s.password_hash <> crypt(p_password, s.password_hash) then
    perform pg_sleep(1);  -- يبطئ محاولات التخمين
    raise exception 'رقم الهوية أو كلمة المرور غير صحيحة';
  end if;
  update public.students set token = t, token_expires = now() + interval '30 days' where id = s.id;
  return query select t, s.full_name, s.class_name;
end $$;

-- يحفظ محاولة ويحدّث بنك الأخطاء
-- p_answers: [{"question_id":1,"chosen":"a","seconds":12}, ...]
create or replace function public.student_submit(p_token uuid, p_mode text, p_answers jsonb)
returns bigint
language plpgsql security definer set search_path = public as $$
declare sid uuid := public._student_from_token(p_token); aid bigint;
begin
  if sid is null then raise exception 'انتهت الجلسة، سجّل الدخول مرة أخرى'; end if;

  insert into public.attempts (student_id, mode, total, correct)
  values (sid, p_mode, 0, 0) returning id into aid;

  insert into public.attempt_answers (attempt_id, question_id, chosen, is_correct, seconds)
  select aid, q.id, nullif(a->>'chosen', ''), coalesce(a->>'chosen', '') = q.correct, (a->>'seconds')::int
  from jsonb_array_elements(p_answers) a
  join public.questions q on q.id = (a->>'question_id')::bigint
  on conflict do nothing;

  update public.attempts set
    total   = (select count(*) from public.attempt_answers where attempt_id = aid),
    correct = (select count(*) from public.attempt_answers where attempt_id = aid and is_correct)
  where id = aid;

  -- الخاطئ يدخل البنك، والصحيح يخرج منه
  insert into public.wrong_bank (student_id, question_id)
  select sid, question_id from public.attempt_answers where attempt_id = aid and not is_correct
  on conflict do nothing;
  delete from public.wrong_bank w using public.attempt_answers aa
  where aa.attempt_id = aid and aa.is_correct and w.student_id = sid and w.question_id = aa.question_id;

  return aid;
end $$;

create or replace function public.student_wrong_bank(p_token uuid)
returns setof bigint
language plpgsql stable security definer set search_path = public as $$
declare sid uuid := public._student_from_token(p_token);
begin
  if sid is null then raise exception 'انتهت الجلسة، سجّل الدخول مرة أخرى'; end if;
  return query select question_id from public.wrong_bank where student_id = sid order by added_at;
end $$;

-- الطالب يرى ملخص نتائجه هو فقط
create or replace function public.student_history(p_token uuid)
returns table (mode text, total int, correct int, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare sid uuid := public._student_from_token(p_token);
begin
  if sid is null then raise exception 'انتهت الجلسة، سجّل الدخول مرة أخرى'; end if;
  return query select a.mode, a.total, a.correct, a.created_at
               from public.attempts a where a.student_id = sid order by a.created_at desc limit 50;
end $$;

revoke execute on function public._random_password() from public, anon, authenticated;
revoke execute on function public._student_from_token(uuid) from public, anon, authenticated;
grant execute on function public.student_login(text, text) to anon, authenticated;
grant execute on function public.student_submit(uuid, text, jsonb) to anon, authenticated;
grant execute on function public.student_wrong_bank(uuid) to anon, authenticated;
grant execute on function public.student_history(uuid) to anon, authenticated;
revoke execute on function public.counselor_upsert_student(text, text, text) from public, anon;
grant execute on function public.counselor_upsert_student(text, text, text) to authenticated;

-- =====================================================================
-- 7) تحليل النتائج للموجه: نسبة الصواب لكل طالب في كل مادة/تصنيف/مهارة
-- =====================================================================
create or replace view public.student_skill_stats with (security_invoker = true) as
select a.student_id, q.subject,
       coalesce(nullif(q.category, ''), 'غير مصنف') as category,
       coalesce(nullif(q.skill, ''), 'غير محددة')   as skill,
       count(*)::int                                 as answered,
       count(*) filter (where aa.is_correct)::int    as correct
from public.attempt_answers aa
join public.attempts a  on a.id = aa.attempt_id
join public.questions q on q.id = aa.question_id
group by 1, 2, 3, 4;

-- =====================================================================
-- 8) مخزن صور الأسئلة
-- =====================================================================
insert into storage.buckets (id, name, public)
values ('question-images', 'question-images', true)
on conflict (id) do nothing;

drop policy if exists "admins upload question images" on storage.objects;
create policy "admins upload question images" on storage.objects for insert to authenticated
  with check (bucket_id = 'question-images' and public.is_admin());
drop policy if exists "admins delete question images" on storage.objects;
create policy "admins delete question images" on storage.objects for delete to authenticated
  using (bucket_id = 'question-images' and public.is_admin());

-- =====================================================================
-- 9) أضف بريدك كموجه (غيّره قبل التشغيل)
-- =====================================================================
insert into public.admins (email) values ('your-email@example.com') on conflict do nothing;
