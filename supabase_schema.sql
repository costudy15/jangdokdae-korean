-- ════════════════════════════════════════════════════════════
--  장독대 국어 · Supabase 스키마 (수정본)
--  SQL Editor 에 전체를 붙여넣고 Run 하세요. 다시 실행해도 안전합니다.
-- ════════════════════════════════════════════════════════════

create extension if not exists pgcrypto with schema extensions;

-- ── 학생 테이블 (비밀번호는 해시로만 저장) ──
create table if not exists students (
  id            uuid primary key default gen_random_uuid(),
  name          text not null,
  school        text,
  grade         text not null,
  password_hash text not null,
  created_at    timestamptz default now()
);

-- ── 오답노트 테이블 ──
create table if not exists wrong_notes (
  id          uuid primary key default gen_random_uuid(),
  student_id  uuid references students(id) on delete cascade,
  area        text not null,
  topic       text not null,
  question    text not null,
  options     jsonb not null,
  answer      int  not null,
  picked      int  not null,
  explanation text,
  created_at  timestamptz default now()
);

-- ════════════════ 보안 (RLS) ════════════════
alter table students    enable row level security;
alter table wrong_notes enable row level security;

grant select, insert, delete on wrong_notes to anon;

drop policy if exists "notes_select" on wrong_notes;
drop policy if exists "notes_insert" on wrong_notes;
drop policy if exists "notes_delete" on wrong_notes;
create policy "notes_select" on wrong_notes for select to anon using (true);
create policy "notes_insert" on wrong_notes for insert to anon with check (true);
create policy "notes_delete" on wrong_notes for delete to anon using (true);

-- ════════════════ 학생 관리 함수 ════════════════
-- 핵심 수정: search_path 에 extensions 추가 → crypt / gen_salt 를 찾을 수 있음

create or replace function list_students()
returns table(id uuid, name text, school text, grade text)
language sql security definer set search_path = public, extensions as $$
  select id, name, school, grade from students order by created_at;
$$;

create or replace function create_student(p_name text, p_school text, p_grade text, p_password text)
returns uuid language plpgsql security definer set search_path = public, extensions as $$
declare new_id uuid;
begin
  insert into students(name, school, grade, password_hash)
  values (p_name, p_school, p_grade, crypt(p_password, gen_salt('bf')))
  returning id into new_id;
  return new_id;
end; $$;

create or replace function login_student(p_id uuid, p_password text)
returns boolean language sql security definer set search_path = public, extensions as $$
  select exists(
    select 1 from students
    where id = p_id and password_hash = crypt(p_password, password_hash)
  );
$$;

create or replace function delete_student(p_id uuid)
returns void language sql security definer set search_path = public, extensions as $$
  delete from students where id = p_id;
$$;

grant execute on function list_students()                     to anon;
grant execute on function create_student(text,text,text,text) to anon;
grant execute on function login_student(uuid,text)            to anon;
grant execute on function delete_student(uuid)                to anon;
