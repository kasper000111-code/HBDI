-- =====================================================================
-- ربط منصة النجم (التحصيلي) بمنصة تمكّن للقدرات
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
