-- NextRep V70 schema (a parent starts the athlete's trial from their link, P-12)
-- Run this once in the Supabase SQL Editor, after schema_v69_athletic_resume.sql.
-- Safe to re-run. Until it runs, the parent page simply shows no trial button.
--
-- parent_trial_offer() turns a parent's private link into the athlete it
-- belongs to, so Stripe Checkout can be opened for that athlete. It needs the
-- billing secret, like apply_billing_update (schema_v57), so only the server
-- can call it: holding a link never reveals the athlete's id.
--
-- Returns null, meaning no offer, when the link is unknown, revoked or a
-- coach's, when the athlete is on a team (the team covers them), or when they
-- have had a plan before (one free trial per athlete, P-02).

create or replace function public.parent_trial_offer(p_secret text, p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
declare
  v_hash text;
  v_athlete uuid;
begin
  select secret_hash into v_hash from private.cron_secrets where name = 'billing';
  if v_hash is null or p_secret is null
     or encode(extensions.digest(p_secret, 'sha256'), 'hex') <> v_hash then
    raise exception 'not authorized';
  end if;

  select athlete_id into v_athlete
  from public.viewer_links
  where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex')
    and role = 'parent'
    and revoked_at is null;
  if v_athlete is null then
    return null;
  end if;

  if exists (select 1 from public.team_members where user_id = v_athlete)
     or exists (
       select 1 from public.athlete_billing
       where user_id = v_athlete and (stripe_subscription_id is not null or status <> 'none')
     ) then
    return null;
  end if;

  return jsonb_build_object(
    'athlete_id', v_athlete,
    'referred', exists (select 1 from public.referrals where referred_id = v_athlete),
    'invited', exists (select 1 from public.referrals where referrer_id = v_athlete)
  );
end;
$$;

revoke all on function public.parent_trial_offer(text, text) from public;
grant execute on function public.parent_trial_offer(text, text) to anon, authenticated;

-- Check (should return true):
-- select to_regprocedure('public.parent_trial_offer(text, text)') is not null;
