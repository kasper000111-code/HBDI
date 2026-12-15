-- قصر منصة النجم على طلاب الثالث الثانوي (داعمة لمنصة تمكّن للقدرات)
-- شغّل هذا الملف مرة واحدة في Supabase: SQL Editor ← New query ← الصق ← Run
-- (لا يحذف أي بيانات؛ يثبّت الصف فقط)

update public.students set grade = 'الثالث الثانوي' where grade is distinct from 'الثالث الثانوي';

create or replace function public.counselor_upsert_student(p_national_id text, p_full_name text, p_class_name text)
returns table (national_id text, full_name text, class_name text, password text)
language plpgsql security definer set search_path = public, extensions as $$
declare pw text := public._random_password();
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  p_national_id := trim(p_national_id);
  if p_national_id !~ '^[0-9]{10}$' then raise exception 'رقم الهوية يجب أن يكون 10 أرقام: %', p_national_id; end if;
  insert into public.students as s (national_id, full_name, class_name, password_hash, grade)
  values (p_national_id, trim(p_full_name), nullif(trim(p_class_name), ''), crypt(pw, gen_salt('bf')), 'الثالث الثانوي')
  on conflict on constraint students_national_id_key do update
    set full_name = excluded.full_name, class_name = excluded.class_name,
        password_hash = excluded.password_hash, token = null, token_expires = null;
  return query select p_national_id, trim(p_full_name), nullif(trim(p_class_name), ''), pw;
end $$;

create or replace function public.student_update_profile(p_token uuid, p_avatar text, p_city text, p_school text, p_grade text)
returns void
language plpgsql security definer set search_path = public as $$
declare sid uuid := public._student_from_token(p_token);
begin
  if sid is null then raise exception 'انتهت الجلسة، سجّل الدخول مرة أخرى'; end if;
  update public.students set avatar = left(p_avatar, 20), city = left(p_city, 80),
         school = left(p_school, 120), grade = 'الثالث الثانوي' where id = sid;  -- المنصة للثالث الثانوي فقط
end $$;
