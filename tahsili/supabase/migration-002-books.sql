-- منصة النجم — تحديث: إضافة الكتاب (المقرر) ومستوى الصعوبة للأسئلة
-- شغّله مرة واحدة من SQL Editor بعد schema.sql. آمن لو شُغّل أكثر من مرة.
alter table public.questions add column if not exists book text;
alter table public.questions add column if not exists difficulty text;
alter table public.questions drop constraint if exists questions_difficulty_check;
alter table public.questions add constraint questions_difficulty_check
  check (difficulty is null or difficulty in ('easy','medium','hard'));
create index if not exists questions_subject_book_idx on public.questions (subject, book);
