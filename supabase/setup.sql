-- BAM Board: إعداد Supabase للحسابات والمزامنة
-- انسخ الملف ده كله في Supabase ← SQL Editor ← New query ← Run (مرة واحدة بس).

-- 1) جدول السبورات: سطر لكل سبورة لكل مستخدم
create table if not exists public.boards (
  user_id    uuid    not null default auth.uid() references auth.users (id) on delete cascade,
  id         text    not null,
  rev        bigint  not null default 0,      -- وقت آخر تعديل (ms)، الأحدث يكسب
  deleted    boolean not null default false,  -- اتحذفت (عشان الحذف يوصل لكل الأجهزة)
  meta       jsonb,                           -- الاسم والتاريخ وعدد الصفحات والصورة الصغيرة
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

alter table public.boards enable row level security;

-- المشاريع الجديدة على Supabase مش بتدي صلاحيات تلقائي للجداول الجديدة
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.boards to authenticated;

drop policy if exists "boards: own rows" on public.boards;
create policy "boards: own rows" on public.boards
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- 2) مكان ملفات السبورات: <user_id>/<board_id>.board (خاص، مش عام)
insert into storage.buckets (id, name, public, file_size_limit)
values ('boards', 'boards', false, 52428800)
on conflict (id) do nothing;

drop policy if exists "boards files: read own"   on storage.objects;
drop policy if exists "boards files: insert own" on storage.objects;
drop policy if exists "boards files: update own" on storage.objects;
drop policy if exists "boards files: delete own" on storage.objects;

create policy "boards files: read own" on storage.objects
  for select to authenticated
  using (bucket_id = 'boards' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "boards files: insert own" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'boards' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "boards files: update own" on storage.objects
  for update to authenticated
  using (bucket_id = 'boards' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'boards' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "boards files: delete own" on storage.objects
  for delete to authenticated
  using (bucket_id = 'boards' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- 3) حذف الحساب (مطلوب لجوجل بلاي). البرنامج بيمسح الملفات الأول من Storage،
--    وبعدين بينادي الدالة دي تمسح الحساب، والجدول بيتمسح معاه (on delete cascade).
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;
  delete from public.boards where user_id = auth.uid();
  delete from auth.users where id = auth.uid();
end;
$$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
