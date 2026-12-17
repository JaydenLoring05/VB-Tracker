-- NextRep V69 schema (public athletic resume, P-07)
-- Run this once in the Supabase SQL Editor, after schema_v67_viewer_links.sql
-- (it reads jump_tests from v62 and performance_profiles from v24).
-- Needs the pgcrypto extension in the `extensions` schema (Supabase has it on
-- by default; schema_v67 already uses extensions.gen_random_bytes). Safe to re-run.
--
-- An athlete fills in a one-page recruiting resume (name, grad year,
-- position, club, school, a highlight video link, an optional contact email
-- and a short note) and publishes it at an unlisted link they can send to
-- college coaches. The page also shows their measurements (height, reach,
-- block touch from the performance profile) and best jumps.
--  * Unlike a P-06 viewer link, the resume is meant to be passed around, so
--    the athlete can see and copy the link again. The token is random (24 hex
--    characters) and only the functions below set it; "Unpublish" clears it
--    and the old link stops working at once. Publishing again makes a new one.
--  * Athletes under 13 can't publish (the N-03 parent-consent rule).
--  * resume_public() returns only what the page shows. It never returns pain,
--    sleep, soreness, weight, notes, the account email, or anything about the team.
--
-- Access: the athlete reads and edits their own resume row. The token and
-- published_at columns can't be written by a client.

create table if not exists public.athlete_resumes (
  athlete_id uuid primary key references auth.users (id) on delete cascade,
  full_name text check (full_name is null or char_length(full_name) between 1 and 80),
  grad_year smallint check (grad_year is null or grad_year between 2000 and 2100),
  position text check (position is null or char_length(position) between 1 and 40),
  club text check (club is null or char_length(club) between 1 and 80),
  school text check (school is null or char_length(school) between 1 and 80),
  highlight_url text check (
    highlight_url is null or (char_length(highlight_url) <= 300 and highlight_url ~* '^https?://[^\s]+$')
  ),
  contact_email text check (contact_email is null or char_length(contact_email) <= 254),
  bio text check (bio is null or char_length(bio) <= 280),
  public_token text unique,
  published_at timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.athlete_resumes enable row level security;

drop policy if exists "own resume" on public.athlete_resumes;
create policy "own resume" on public.athlete_resumes
  for select using (auth.uid() = athlete_id);

drop policy if exists "own resume insert" on public.athlete_resumes;
create policy "own resume insert" on public.athlete_resumes
  for insert with check (auth.uid() = athlete_id);

drop policy if exists "own resume update" on public.athlete_resumes;
create policy "own resume update" on public.athlete_resumes
  for update using (auth.uid() = athlete_id) with check (auth.uid() = athlete_id);

-- A client may write the resume fields but never the link token or publish time.
revoke insert, update, delete on public.athlete_resumes from anon, authenticated;
grant insert (athlete_id, full_name, grad_year, position, club, school, highlight_url, contact_email, bio, updated_at)
  on public.athlete_resumes to authenticated;
-- athlete_id is in the update list only because an upsert names every column it
-- sends; the "own resume update" policy keeps it equal to auth.uid().
grant update (athlete_id, full_name, grad_year, position, club, school, highlight_url, contact_email, bio, updated_at)
  on public.athlete_resumes to authenticated;

-- Publish (or keep publishing) the resume. Returns the token for the link.
-- Keeps the current token if already published, so links already sent still work.
create or replace function public.publish_resume()
returns text
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid uuid := auth.uid();
  v_token text;
begin
  if v_uid is null then
    raise exception 'Sign in to publish your resume.';
  end if;
  if exists (select 1 from public.profiles where user_id = v_uid and under_13 is true) then
    raise exception 'Athletes under 13 can''t publish a resume.';
  end if;

  select public_token into v_token from public.athlete_resumes where athlete_id = v_uid for update;
  if not found then
    raise exception 'Save your resume first.';
  end if;
  if v_token is not null then
    return v_token;
  end if;

  v_token := encode(extensions.gen_random_bytes(12), 'hex');
  update public.athlete_resumes
  set public_token = v_token, published_at = now()
  where athlete_id = v_uid;
  return v_token;
end;
$$;

revoke all on function public.publish_resume() from public;
grant execute on function public.publish_resume() to authenticated;

-- Stop sharing. The old link stops working at once.
create or replace function public.unpublish_resume()
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count int;
begin
  update public.athlete_resumes
  set public_token = null, published_at = null
  where athlete_id = auth.uid() and public_token is not null;
  get diagnostics v_count = row_count;
  return v_count > 0;
end;
$$;

revoke all on function public.unpublish_resume() from public;
grant execute on function public.unpublish_resume() to authenticated;

-- What the public resume page shows. Returns null for an unknown or
-- unpublished link, so a wrong token learns nothing.
create or replace function public.resume_public(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_resume public.athlete_resumes%rowtype;
  v_profile public.performance_profiles%rowtype;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{24}$' then
    return null;
  end if;

  select * into v_resume
  from public.athlete_resumes
  where public_token = p_token;
  if not found then
    return null;
  end if;

  -- An under-13 account never shows, even if it published before the rule.
  if exists (select 1 from public.profiles where user_id = v_resume.athlete_id and under_13 is true) then
    return null;
  end if;

  select * into v_profile from public.performance_profiles where user_id = v_resume.athlete_id;

  return jsonb_build_object(
    'full_name', v_resume.full_name,
    'grad_year', v_resume.grad_year,
    'position', v_resume.position,
    'club', v_resume.club,
    'school', v_resume.school,
    'highlight_url', v_resume.highlight_url,
    'contact_email', v_resume.contact_email,
    'bio', v_resume.bio,
    'updated_at', v_resume.updated_at,
    'height_in', v_profile.height_in,
    'standing_reach_in', v_profile.standing_reach_in,
    'block_touch_in', v_profile.block_touch_in,
    -- Best jumps in inches: logged jumps (v62), older stats-form values, and
    -- the performance profile's approach touch.
    'best_vertical', (
      select max(v) from (
        select max(value_in) as v from public.jump_tests where user_id = v_resume.athlete_id and kind = 'vertical'
        union all
        select max(vertical) from public.stats_history where user_id = v_resume.athlete_id and vertical > 0
      ) j
    ),
    'best_approach', (
      select max(v) from (
        select max(value_in) as v from public.jump_tests where user_id = v_resume.athlete_id and kind = 'approach'
        union all
        select max(approach) from public.stats_history where user_id = v_resume.athlete_id and approach > 0
        union all
        select v_profile.approach_touch_in
      ) j
    )
  );
end;
$$;

revoke all on function public.resume_public(text) from public;
grant execute on function public.resume_public(text) to anon, authenticated;

-- Check (should return true):
-- select to_regclass('public.athlete_resumes') is not null;
