-- إعداد قاعدة بيانات موقع التحصيلي على Supabase
-- شغّل هذا الملف مرة واحدة من: SQL Editor → New query → الصق → Run
-- ثم غيّر البريد في آخر سطر إلى بريدك (نفس بريد حساب الإدارة).

-- 1) جدول الأسئلة
create table if not exists public.questions (
  id           bigint generated always as identity primary key,
  subject      text not null check (subject in ('math','physics','chemistry','biology')),
  text         text,
  image_url    text,
  option_a     text,
  option_b     text,
  option_c     text,
  option_d     text,
  correct      text not null check (correct in ('a','b','c','d')),
  explanation  text,
  source       text,                      -- مثلاً: "تجميعات 1446" أو "يدوي"
  created_at   timestamptz not null default now(),
  constraint question_has_body check (coalesce(text,'') <> '' or coalesce(image_url,'') <> '')
);

-- 2) قائمة المشرفين المسموح لهم بالإضافة والحذف
create table if not exists public.admins (
  email text primary key
);

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where lower(email) = lower(auth.jwt() ->> 'email'));
$$;

-- 3) صلاحيات الجدول: الجميع يقرأ، والمشرفون فقط يكتبون
alter table public.questions enable row level security;
alter table public.admins    enable row level security;

drop policy if exists "anyone can read questions" on public.questions;
create policy "anyone can read questions" on public.questions for select using (true);

drop policy if exists "admins insert questions" on public.questions;
create policy "admins insert questions" on public.questions for insert to authenticated with check (public.is_admin());

drop policy if exists "admins update questions" on public.questions;
create policy "admins update questions" on public.questions for update to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "admins delete questions" on public.questions;
create policy "admins delete questions" on public.questions for delete to authenticated using (public.is_admin());

-- 4) مخزن صور الأسئلة (عام للقراءة، الكتابة للمشرفين فقط)
insert into storage.buckets (id, name, public)
values ('question-images', 'question-images', true)
on conflict (id) do nothing;

drop policy if exists "admins upload question images" on storage.objects;
create policy "admins upload question images" on storage.objects for insert to authenticated
  with check (bucket_id = 'question-images' and public.is_admin());

drop policy if exists "admins delete question images" on storage.objects;
create policy "admins delete question images" on storage.objects for delete to authenticated
  using (bucket_id = 'question-images' and public.is_admin());

-- 5) أضف بريدك كمشرف (غيّره قبل التشغيل)
insert into public.admins (email) values ('your-email@example.com') on conflict do nothing;
