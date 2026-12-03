-- FANUS AI phase 1 foundation.
-- Apply this in the Supabase SQL editor, or with the Supabase CLI.
-- It does not insert users, organizations, accounts, or posts.

create extension if not exists pgcrypto;

create type public.app_role as enum ('owner', 'admin', 'editor', 'approver', 'viewer');

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create or replace function public.slugify(value text)
returns text
language sql
immutable
as $$
  select trim(both '-' from regexp_replace(
    lower(translate(coalesce(value, ''), 'çğıöşüÇĞİÖŞÜ', 'cgiosuCGIOSU')),
    '[^a-z0-9]+',
    '-',
    'g'
  ));
$$;

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 2 and 120),
  slug text not null unique check (char_length(slug) between 2 and 80),
  default_locale text not null default 'tr' check (default_locale in ('tr', 'en')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  full_name text not null check (char_length(btrim(full_name)) between 1 and 120),
  role public.app_role not null,
  locale text not null default 'tr' check (locale in ('tr', 'en')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index profiles_organization_id_idx on public.profiles (organization_id);

create table public.organization_invites (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  email text not null check (position('@' in email) > 1),
  role public.app_role not null check (role <> 'owner'),
  token_hash text not null unique,
  invited_by uuid not null references public.profiles (id) on delete cascade,
  expires_at timestamptz not null,
  accepted_at timestamptz,
  created_at timestamptz not null default now()
);

create unique index organization_invites_pending_email_idx
  on public.organization_invites (organization_id, email)
  where accepted_at is null;

create table public.social_accounts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  provider text not null check (provider in ('facebook_page', 'instagram')),
  external_id text not null,
  name text not null,
  username text,
  avatar_url text,
  status text not null default 'disconnected' check (status in ('connected', 'expired', 'error', 'disconnected')),
  scopes text[] not null default '{}',
  token_expires_at timestamptz,
  metadata jsonb not null default '{}'::jsonb,
  connected_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, provider, external_id)
);

create table public.social_account_secrets (
  social_account_id uuid primary key references public.social_accounts (id) on delete cascade,
  access_token_ciphertext text not null,
  key_version integer not null default 1,
  updated_at timestamptz not null default now()
);

create table public.content_drafts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete restrict,
  title text,
  body text not null default '',
  language text not null default 'tr' check (language in ('tr', 'en')),
  tone text,
  audience text,
  hashtags text[] not null default '{}',
  cta text,
  status text not null default 'draft' check (status in ('draft', 'ready')),
  source text not null default 'manual' check (source in ('manual', 'ai')),
  ai_prompt jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.media_assets (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  created_by uuid references public.profiles (id) on delete set null,
  storage_path text not null,
  mime_type text,
  width integer,
  height integer,
  format text check (format in ('square_1_1', 'portrait_4_5', 'story_9_16', 'landscape_1_91_1')),
  prompt text,
  provider text,
  created_at timestamptz not null default now()
);

create table public.posts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  social_account_id uuid references public.social_accounts (id) on delete set null,
  draft_id uuid references public.content_drafts (id) on delete set null,
  body text not null default '',
  status text not null default 'draft' check (status in (
    'draft', 'pending_approval', 'approved', 'scheduled', 'queued', 'publishing', 'published', 'failed', 'rejected'
  )),
  scheduled_at timestamptz,
  published_at timestamptz,
  external_post_id text,
  failure_reason text,
  failure_code text,
  created_by uuid references public.profiles (id) on delete set null,
  approved_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint posts_published_requires_external_id check (
    status <> 'published' or (external_post_id is not null and char_length(btrim(external_post_id)) > 0)
  )
);

create table public.post_media (
  post_id uuid not null references public.posts (id) on delete cascade,
  media_asset_id uuid not null references public.media_assets (id) on delete cascade,
  position integer not null check (position >= 0),
  primary key (post_id, media_asset_id)
);

create table public.publish_jobs (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts (id) on delete cascade,
  social_account_id uuid not null references public.social_accounts (id) on delete cascade,
  status text not null default 'queued' check (status in ('queued', 'running', 'succeeded', 'failed')),
  attempt_count integer not null default 0 check (attempt_count >= 0),
  max_attempts integer not null default 3 check (max_attempts > 0),
  next_retry_at timestamptz,
  last_error text,
  started_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.publish_job_steps (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.publish_jobs (id) on delete cascade,
  step text not null,
  status text not null check (status in ('queued', 'running', 'succeeded', 'failed')),
  provider_ref text,
  error text,
  created_at timestamptz not null default now()
);

create table public.post_metric_snapshots (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts (id) on delete cascade,
  social_account_id uuid not null references public.social_accounts (id) on delete cascade,
  captured_at timestamptz not null default now(),
  reach bigint,
  impressions bigint,
  engagement bigint,
  likes bigint,
  comments bigint,
  shares bigint,
  saves bigint,
  raw jsonb
);

create table public.account_metric_snapshots (
  id uuid primary key default gen_random_uuid(),
  social_account_id uuid not null references public.social_accounts (id) on delete cascade,
  captured_at timestamptz not null default now(),
  followers bigint,
  reach bigint,
  impressions bigint,
  engagement bigint
);

create table public.activity_events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  actor_id uuid references public.profiles (id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id uuid,
  created_at timestamptz not null default now()
);

create index activity_events_organization_created_idx
  on public.activity_events (organization_id, created_at desc);

create table public.ai_generations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  user_id uuid references public.profiles (id) on delete set null,
  kind text not null,
  model text,
  status text not null check (status in ('succeeded', 'failed')),
  error text,
  input_tokens integer,
  output_tokens integer,
  created_at timestamptz not null default now()
);

create index posts_organization_status_idx on public.posts (organization_id, status);
create index social_accounts_organization_idx on public.social_accounts (organization_id);
create index content_drafts_organization_id_idx on public.content_drafts (organization_id);
create index media_assets_organization_id_idx on public.media_assets (organization_id);
create index organization_invites_organization_id_idx on public.organization_invites (organization_id);
create index ai_generations_organization_id_idx on public.ai_generations (organization_id);
create index publish_jobs_post_id_idx on public.publish_jobs (post_id);
create index post_metric_snapshots_post_id_idx on public.post_metric_snapshots (post_id);
create index account_metric_snapshots_account_id_idx on public.account_metric_snapshots (social_account_id);

create trigger organizations_updated_at
  before update on public.organizations
  for each row execute function public.set_updated_at();

create trigger profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

create trigger social_accounts_updated_at
  before update on public.social_accounts
  for each row execute function public.set_updated_at();

create trigger content_drafts_updated_at
  before update on public.content_drafts
  for each row execute function public.set_updated_at();

create trigger posts_updated_at
  before update on public.posts
  for each row execute function public.set_updated_at();

create or replace function public.current_org()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select organization_id from public.profiles where id = auth.uid()
$$;

create or replace function public.current_role()
returns public.app_role
language sql
stable
security definer
set search_path = public
as $$
  select role from public.profiles where id = auth.uid()
$$;

create or replace function public.can_manage_members()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.current_role() in ('owner', 'admin')
$$;

create or replace function public.can_edit_content()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.current_role() in ('owner', 'admin', 'editor')
$$;

create or replace function public.can_approve()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.current_role() in ('owner', 'admin', 'approver')
$$;

create or replace function public.same_org(target uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select target is not null and target = public.current_org()
$$;

revoke all on function public.current_org() from public;
revoke all on function public.current_role() from public;
revoke all on function public.can_manage_members() from public;
revoke all on function public.can_edit_content() from public;
revoke all on function public.can_approve() from public;
revoke all on function public.same_org(uuid) from public;
grant execute on function public.current_org() to authenticated;
grant execute on function public.current_role() to authenticated;
grant execute on function public.can_manage_members() to authenticated;
grant execute on function public.can_edit_content() to authenticated;
grant execute on function public.can_approve() to authenticated;
grant execute on function public.same_org(uuid) to authenticated;

revoke all on function public.current_org() from anon;
revoke all on function public.current_role() from anon;
revoke all on function public.can_manage_members() from anon;
revoke all on function public.can_edit_content() from anon;
revoke all on function public.can_approve() from anon;
revoke all on function public.same_org(uuid) from anon;
revoke all on function public.slugify(text) from public, anon, authenticated;
revoke all on function public.set_updated_at() from public, anon, authenticated;

create or replace function public.protect_profile_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.id is distinct from old.id or new.organization_id is distinct from old.organization_id then
    raise exception 'profile identity cannot change';
  end if;

  if old.id is distinct from auth.uid() then
    if auth.uid() is null or not public.can_manage_members() then
      raise exception 'cannot edit another profile';
    end if;
    if public.current_role() <> 'owner' and old.role = 'owner' then
      raise exception 'cannot edit the owner profile';
    end if;
  end if;

  if new.role is not distinct from old.role then
    return new;
  end if;

  if auth.uid() is null or not public.can_manage_members() or old.id = auth.uid() then
    raise exception 'role change is not allowed';
  end if;

  if public.current_role() = 'admin'
     and (old.role in ('owner', 'admin') or new.role in ('owner', 'admin')) then
    raise exception 'admin cannot assign this role';
  end if;

  if old.role = 'owner' and new.role <> 'owner' then
    if (
      select count(*)
      from public.profiles
      where organization_id = old.organization_id and role = 'owner'
    ) < 2 then
      raise exception 'the last owner cannot be removed';
    end if;
  end if;

  return new;
end;
$$;

create trigger profiles_protect_update
  before update on public.profiles
  for each row execute function public.protect_profile_update();

create or replace function public.enforce_post_rules()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if coalesce(auth.role(), '') = 'authenticated' and tg_op = 'INSERT' then
    new.created_by := auth.uid();
    if new.status in ('queued', 'publishing', 'published') then
      raise exception 'publishing status cannot be set by a user';
    end if;
    if new.external_post_id is not null then
      raise exception 'external post id cannot be set by a user';
    end if;
  end if;

  if coalesce(auth.role(), '') = 'authenticated' and tg_op = 'UPDATE' then
    if new.status in ('queued', 'publishing', 'published')
       and new.status is distinct from old.status then
      raise exception 'publishing status cannot be set by a user';
    end if;
    if new.external_post_id is distinct from old.external_post_id then
      raise exception 'external post id cannot be changed by a user';
    end if;
    if new.created_by is distinct from old.created_by
       or new.published_at is distinct from old.published_at
       or new.failure_reason is distinct from old.failure_reason
       or new.failure_code is distinct from old.failure_code then
      raise exception 'publish result cannot be changed by a user';
    end if;
    if new.approved_by is distinct from old.approved_by
       and not (new.status is distinct from old.status and new.status in ('approved', 'rejected')) then
      raise exception 'approver cannot be changed by a user';
    end if;
    if new.status is distinct from old.status and new.status in ('approved', 'rejected') then
      new.approved_by := auth.uid();
    end if;
  end if;

  if new.social_account_id is not null and not exists (
    select 1 from public.social_accounts account
    where account.id = new.social_account_id
      and account.organization_id = new.organization_id
  ) then
    raise exception 'account is outside the workspace';
  end if;

  if new.draft_id is not null and not exists (
    select 1 from public.content_drafts draft
    where draft.id = new.draft_id
      and draft.organization_id = new.organization_id
  ) then
    raise exception 'draft is outside the workspace';
  end if;

  if new.created_by is not null and not exists (
    select 1 from public.profiles profile
    where profile.id = new.created_by
      and profile.organization_id = new.organization_id
  ) then
    raise exception 'author is outside the workspace';
  end if;

  if new.approved_by is not null and not exists (
    select 1 from public.profiles profile
    where profile.id = new.approved_by
      and profile.organization_id = new.organization_id
  ) then
    raise exception 'approver is outside the workspace';
  end if;

  if tg_op = 'INSERT' then
    if coalesce(auth.role(), '') = 'authenticated'
       and new.organization_id is distinct from public.current_org() then
      raise exception 'post is outside the workspace';
    end if;
    if new.status in ('approved', 'rejected') and not public.can_approve() then
      raise exception 'approval requires an approver';
    end if;
    return new;
  end if;

  if new.organization_id is distinct from old.organization_id then
    raise exception 'post workspace cannot change';
  end if;

  if coalesce(auth.role(), '') = 'authenticated' and not public.can_edit_content() and (
    new.body is distinct from old.body
    or new.scheduled_at is distinct from old.scheduled_at
    or new.social_account_id is distinct from old.social_account_id
    or new.draft_id is distinct from old.draft_id
    or new.external_post_id is distinct from old.external_post_id
  ) then
    raise exception 'this role can change status only';
  end if;

  if new.status is distinct from old.status then
    if coalesce(auth.role(), '') = 'authenticated' then
      if new.status in ('approved', 'rejected') then
        if not public.can_approve() then
          raise exception 'approval requires an approver';
        end if;
      elsif not public.can_edit_content() then
        raise exception 'this role cannot change that status';
      end if;
    end if;
    if new.status = 'published' and (
      new.external_post_id is null or char_length(btrim(new.external_post_id)) = 0
    ) then
      raise exception 'published posts require an external id';
    end if;
  end if;

  return new;
end;
$$;

create trigger posts_enforce_rules
  before insert or update on public.posts
  for each row execute function public.enforce_post_rules();

create or replace function public.provision_user(user_id uuid, user_email text, meta jsonb)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  org_name text;
  person_name text;
  org_id uuid;
  org_slug text;
  invite_role public.app_role;
  invite_id uuid;
  suffix text;
begin
  if exists (select 1 from public.profiles where id = user_id) then
    return;
  end if;

  if not exists (
    select 1 from auth.users
    where id = user_id and email_confirmed_at is not null
  ) then
    return;
  end if;

  person_name := nullif(btrim(coalesce(meta ->> 'full_name', '')), '');
  if person_name is null then
    person_name := split_part(coalesce(user_email, 'user'), '@', 1);
  end if;

  if nullif(btrim(coalesce(meta ->> 'invite_token', '')), '') is not null then
    select i.id, i.organization_id, i.role
      into invite_id, org_id, invite_role
    from public.organization_invites i
    where i.token_hash = encode(digest(meta ->> 'invite_token', 'sha256'), 'hex')
      and i.accepted_at is null
      and i.expires_at > now()
      and lower(i.email) = lower(coalesce(user_email, ''))
    limit 1
    for update;

    if invite_id is not null and invite_role <> 'owner' then
      insert into public.profiles (id, organization_id, full_name, role)
      values (user_id, org_id, person_name, invite_role);
      update public.organization_invites set accepted_at = now() where id = invite_id;
      insert into public.activity_events (organization_id, actor_id, action, entity_type, entity_id)
      values (org_id, user_id, 'member_joined', 'profile', user_id);
      update auth.users
      set raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb) - 'invite_token'
      where id = user_id;
      return;
    end if;
  end if;

  update auth.users
  set raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb) - 'invite_token'
  where id = user_id;

  perform pg_advisory_xact_lock(hashtext('fanus-workspace-creation'));
  if exists (select 1 from public.organizations) then
    return;
  end if;

  org_name := nullif(btrim(coalesce(meta ->> 'organization_name', '')), '');
  if org_name is null then
    return;
  end if;

  org_slug := public.slugify(org_name);
  if org_slug is null or char_length(org_slug) < 2 then
    org_slug := 'workspace';
  end if;
  suffix := substr(replace(gen_random_uuid()::text, '-', ''), 1, 6);
  if exists (select 1 from public.organizations where slug = org_slug) then
    org_slug := left(org_slug, 70) || '-' || suffix;
  end if;

  insert into public.organizations (name, slug)
  values (org_name, org_slug)
  returning id into org_id;

  insert into public.profiles (id, organization_id, full_name, role)
  values (user_id, org_id, person_name, 'owner');

  insert into public.activity_events (organization_id, actor_id, action, entity_type, entity_id)
  values (org_id, user_id, 'workspace_created', 'organization', org_id);
end;
$$;

revoke all on function public.provision_user(uuid, text, jsonb) from public, anon, authenticated;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.email_confirmed_at is not null then
    perform public.provision_user(new.id, new.email, new.raw_user_meta_data);
  end if;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.handle_user_confirmed()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.email_confirmed_at is not null and old.email_confirmed_at is null then
    perform public.provision_user(new.id, new.email, new.raw_user_meta_data);
  end if;
  return new;
end;
$$;

create trigger on_auth_user_confirmed
  after update of email_confirmed_at on auth.users
  for each row execute function public.handle_user_confirmed();

revoke all on function public.handle_user_confirmed() from public, anon, authenticated;

create or replace function public.bootstrap_workspace(org_name text, full_name text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  org_id uuid;
  org_slug text;
  suffix text;
  person_name text;
begin
  if auth.uid() is null then
    raise exception 'not authenticated';
  end if;
  if exists (select 1 from public.profiles where id = auth.uid()) then
    raise exception 'profile already exists';
  end if;
  if not exists (
    select 1 from auth.users
    where id = auth.uid() and email_confirmed_at is not null
  ) then
    raise exception 'email is not confirmed';
  end if;
  perform pg_advisory_xact_lock(hashtext('fanus-workspace-creation'));
  if exists (select 1 from public.organizations) then
    raise exception 'workspace already exists';
  end if;
  if org_name is null or char_length(btrim(org_name)) < 2 then
    raise exception 'organization name is required';
  end if;

  person_name := nullif(btrim(coalesce(full_name, '')), '');
  if person_name is null then
    raise exception 'name is required';
  end if;

  org_slug := public.slugify(org_name);
  if org_slug is null or char_length(org_slug) < 2 then
    org_slug := 'workspace';
  end if;
  suffix := substr(replace(gen_random_uuid()::text, '-', ''), 1, 6);
  if exists (select 1 from public.organizations where slug = org_slug) then
    org_slug := left(org_slug, 70) || '-' || suffix;
  end if;

  insert into public.organizations (name, slug)
  values (btrim(org_name), org_slug)
  returning id into org_id;

  insert into public.profiles (id, organization_id, full_name, role)
  values (auth.uid(), org_id, person_name, 'owner');

  insert into public.activity_events (organization_id, actor_id, action, entity_type, entity_id)
  values (org_id, auth.uid(), 'workspace_created', 'organization', org_id);

  return org_id;
end;
$$;

revoke all on function public.bootstrap_workspace(text, text) from public, anon;
grant execute on function public.bootstrap_workspace(text, text) to authenticated;

create or replace function public.enforce_invite()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.email := lower(btrim(new.email));
  if new.token_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'invite hash is invalid';
  end if;
  if new.expires_at <= now() or new.expires_at > now() + interval '14 days' then
    raise exception 'invite expiry is out of range';
  end if;
  if new.role = 'owner' then
    raise exception 'owner invites are not allowed';
  end if;
  if public.current_role() = 'admin' and new.role = 'admin' then
    raise exception 'admin cannot invite an admin';
  end if;
  if new.invited_by is distinct from auth.uid() then
    raise exception 'invite actor mismatch';
  end if;
  return new;
end;
$$;

create trigger organization_invites_enforce
  before insert on public.organization_invites
  for each row execute function public.enforce_invite();

create or replace function public.enforce_draft_scope()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if coalesce(auth.role(), '') = 'authenticated' and tg_op = 'INSERT' then
    new.author_id := auth.uid();
  end if;
  if coalesce(auth.role(), '') = 'authenticated'
     and new.organization_id is distinct from public.current_org() then
    raise exception 'draft is outside the workspace';
  end if;
  if new.author_id is not null and not exists (
    select 1 from public.profiles profile
    where profile.id = new.author_id
      and profile.organization_id = new.organization_id
  ) then
    raise exception 'author is outside the workspace';
  end if;
  return new;
end;
$$;

create trigger content_drafts_scope
  before insert or update on public.content_drafts
  for each row execute function public.enforce_draft_scope();

create or replace function public.enforce_asset_scope()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if coalesce(auth.role(), '') = 'authenticated' and tg_op = 'INSERT' then
    new.created_by := auth.uid();
  end if;
  if coalesce(auth.role(), '') = 'authenticated'
     and new.organization_id is distinct from public.current_org() then
    raise exception 'asset is outside the workspace';
  end if;
  if new.created_by is not null and not exists (
    select 1 from public.profiles profile
    where profile.id = new.created_by
      and profile.organization_id = new.organization_id
  ) then
    raise exception 'creator is outside the workspace';
  end if;
  return new;
end;
$$;

create trigger media_assets_scope
  before insert or update on public.media_assets
  for each row execute function public.enforce_asset_scope();

create or replace function public.enforce_post_media_scope()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  post_org uuid;
  asset_org uuid;
begin
  select organization_id into post_org from public.posts where id = new.post_id;
  select organization_id into asset_org from public.media_assets where id = new.media_asset_id;
  if post_org is null or asset_org is null or post_org is distinct from asset_org then
    raise exception 'media is outside the post workspace';
  end if;
  if coalesce(auth.role(), '') = 'authenticated' and post_org is distinct from public.current_org() then
    raise exception 'media is outside the workspace';
  end if;
  return new;
end;
$$;

create trigger post_media_scope
  before insert or update on public.post_media
  for each row execute function public.enforce_post_media_scope();

create or replace function public.enforce_publish_job_scope()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  post_org uuid;
  account_org uuid;
begin
  select organization_id into post_org from public.posts where id = new.post_id;
  select organization_id into account_org from public.social_accounts where id = new.social_account_id;
  if post_org is null or account_org is null or post_org is distinct from account_org then
    raise exception 'publish job crosses workspaces';
  end if;
  return new;
end;
$$;

create trigger publish_jobs_scope
  before insert or update on public.publish_jobs
  for each row execute function public.enforce_publish_job_scope();

create or replace function public.enforce_social_account()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if coalesce(auth.role(), '') = 'authenticated' and tg_op = 'INSERT' then
    new.connected_by := auth.uid();
  end if;
  if coalesce(auth.role(), '') = 'authenticated'
     and new.organization_id is distinct from public.current_org() then
    raise exception 'account is outside the workspace';
  end if;
  if new.metadata ?| array['access_token', 'refresh_token', 'token', 'secret', 'access_token_ciphertext'] then
    raise exception 'tokens belong in social_account_secrets';
  end if;
  if new.connected_by is not null and not exists (
    select 1 from public.profiles profile
    where profile.id = new.connected_by
      and profile.organization_id = new.organization_id
  ) then
    raise exception 'account owner is outside the workspace';
  end if;
  return new;
end;
$$;

create trigger social_accounts_scope
  before insert or update on public.social_accounts
  for each row execute function public.enforce_social_account();

create or replace function public.enforce_metric_scope()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  post_org uuid;
  account_org uuid;
begin
  if tg_table_name = 'post_metric_snapshots' then
    select organization_id into post_org from public.posts where id = new.post_id;
    select organization_id into account_org from public.social_accounts where id = new.social_account_id;
    if post_org is null or account_org is null or post_org is distinct from account_org then
      raise exception 'metrics cross workspaces';
    end if;
  else
    if not exists (select 1 from public.social_accounts where id = new.social_account_id) then
      raise exception 'metrics account is missing';
    end if;
  end if;
  return new;
end;
$$;

create trigger post_metrics_scope
  before insert or update on public.post_metric_snapshots
  for each row execute function public.enforce_metric_scope();

create trigger account_metrics_scope
  before insert or update on public.account_metric_snapshots
  for each row execute function public.enforce_metric_scope();

revoke all on function public.enforce_social_account() from public, anon, authenticated;
revoke all on function public.enforce_metric_scope() from public, anon, authenticated;

revoke all on function public.enforce_invite() from public, anon, authenticated;
revoke all on function public.enforce_draft_scope() from public, anon, authenticated;
revoke all on function public.enforce_asset_scope() from public, anon, authenticated;
revoke all on function public.enforce_post_media_scope() from public, anon, authenticated;
revoke all on function public.enforce_publish_job_scope() from public, anon, authenticated;
revoke all on function public.protect_profile_update() from public, anon, authenticated;
revoke all on function public.enforce_post_rules() from public, anon, authenticated;
revoke all on function public.handle_new_user() from public, anon, authenticated;

create or replace function public.lookup_invite(token text)
returns table (organization_name text, role public.app_role)
language sql
stable
security definer
set search_path = public, extensions
as $$
  select o.name, i.role
  from public.organization_invites i
  join public.organizations o on o.id = i.organization_id
  where token is not null
    and i.token_hash = encode(digest(token, 'sha256'), 'hex')
    and i.accepted_at is null
    and i.expires_at > now()
$$;

revoke all on function public.lookup_invite(text) from public;
grant execute on function public.lookup_invite(text) to anon, authenticated;

alter table public.organizations enable row level security;
alter table public.profiles enable row level security;
alter table public.organization_invites enable row level security;
alter table public.social_accounts enable row level security;
alter table public.social_account_secrets enable row level security;
alter table public.content_drafts enable row level security;
alter table public.media_assets enable row level security;
alter table public.posts enable row level security;
alter table public.post_media enable row level security;
alter table public.publish_jobs enable row level security;
alter table public.publish_job_steps enable row level security;
alter table public.post_metric_snapshots enable row level security;
alter table public.account_metric_snapshots enable row level security;
alter table public.activity_events enable row level security;
alter table public.ai_generations enable row level security;

create policy organizations_select on public.organizations
  for select to authenticated
  using (id = public.current_org());

create policy organizations_update on public.organizations
  for update to authenticated
  using (id = public.current_org() and public.can_manage_members())
  with check (id = public.current_org() and public.can_manage_members());

create policy profiles_select on public.profiles
  for select to authenticated
  using (organization_id = public.current_org());

create policy profiles_update on public.profiles
  for update to authenticated
  using (
    organization_id = public.current_org()
    and (id = auth.uid() or public.can_manage_members())
  )
  with check (organization_id = public.current_org());

create policy invites_select on public.organization_invites
  for select to authenticated
  using (organization_id = public.current_org() and public.can_manage_members());

create policy invites_insert on public.organization_invites
  for insert to authenticated
  with check (
    organization_id = public.current_org()
    and public.can_manage_members()
    and invited_by = auth.uid()
  );

create policy invites_delete on public.organization_invites
  for delete to authenticated
  using (organization_id = public.current_org() and public.can_manage_members() and accepted_at is null);

create policy social_accounts_select on public.social_accounts
  for select to authenticated
  using (public.same_org(organization_id));

create policy social_accounts_write on public.social_accounts
  for all to authenticated
  using (public.same_org(organization_id) and public.can_manage_members())
  with check (public.same_org(organization_id) and public.can_manage_members());

create policy content_drafts_select on public.content_drafts
  for select to authenticated
  using (public.same_org(organization_id));

create policy content_drafts_write on public.content_drafts
  for all to authenticated
  using (public.same_org(organization_id) and public.can_edit_content())
  with check (public.same_org(organization_id) and public.can_edit_content());

create policy media_assets_select on public.media_assets
  for select to authenticated
  using (public.same_org(organization_id));

create policy media_assets_write on public.media_assets
  for all to authenticated
  using (public.same_org(organization_id) and public.can_edit_content())
  with check (public.same_org(organization_id) and public.can_edit_content());

create policy posts_select on public.posts
  for select to authenticated
  using (public.same_org(organization_id));

create policy posts_insert on public.posts
  for insert to authenticated
  with check (public.same_org(organization_id) and public.can_edit_content());

create policy posts_update on public.posts
  for update to authenticated
  using (
    public.same_org(organization_id)
    and (public.can_edit_content() or public.can_approve())
  )
  with check (public.same_org(organization_id));

create policy posts_delete on public.posts
  for delete to authenticated
  using (
    public.same_org(organization_id)
    and public.can_edit_content()
    and status in ('draft', 'rejected', 'failed')
  );

create policy post_media_select on public.post_media
  for select to authenticated
  using (exists (
    select 1 from public.posts p
    where p.id = post_id and public.same_org(p.organization_id)
  ));

create policy post_media_write on public.post_media
  for all to authenticated
  using (
    public.can_edit_content()
    and exists (
      select 1 from public.posts p
      where p.id = post_id and public.same_org(p.organization_id)
    )
  )
  with check (
    public.can_edit_content()
    and exists (
      select 1 from public.posts p
      where p.id = post_id and public.same_org(p.organization_id)
    )
  );

create policy publish_jobs_select on public.publish_jobs
  for select to authenticated
  using (exists (
    select 1 from public.posts p
    where p.id = post_id and public.same_org(p.organization_id)
  ));

create policy publish_job_steps_select on public.publish_job_steps
  for select to authenticated
  using (exists (
    select 1
    from public.publish_jobs j
    join public.posts p on p.id = j.post_id
    where j.id = job_id and public.same_org(p.organization_id)
  ));

create policy post_metrics_select on public.post_metric_snapshots
  for select to authenticated
  using (exists (
    select 1 from public.posts p
    where p.id = post_id and public.same_org(p.organization_id)
  ));

create policy account_metrics_select on public.account_metric_snapshots
  for select to authenticated
  using (exists (
    select 1 from public.social_accounts a
    where a.id = social_account_id and public.same_org(a.organization_id)
  ));

create policy activity_select on public.activity_events
  for select to authenticated
  using (public.same_org(organization_id));

create policy ai_generations_select on public.ai_generations
  for select to authenticated
  using (public.same_org(organization_id));

create policy ai_generations_insert on public.ai_generations
  for insert to authenticated
  with check (public.same_org(organization_id) and public.can_edit_content() and user_id = auth.uid());

revoke all on table public.social_account_secrets from public, anon, authenticated;
revoke all on table public.organization_invites from public;

revoke all on table public.organization_invites from anon, authenticated;
grant insert, delete on table public.organization_invites to authenticated;
grant select (
  id, organization_id, email, role, invited_by, expires_at, accepted_at, created_at
) on table public.organization_invites to authenticated;

insert into storage.buckets (id, name, public)
values ('media', 'media', false)
on conflict (id) do nothing;

create policy media_objects_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'media'
    and (storage.foldername(name))[1] = public.current_org()::text
  );

create policy media_objects_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'media'
    and public.can_edit_content()
    and (storage.foldername(name))[1] = public.current_org()::text
  );

create policy media_objects_update on storage.objects
  for update to authenticated
  using (
    bucket_id = 'media'
    and public.can_edit_content()
    and (storage.foldername(name))[1] = public.current_org()::text
  )
  with check (
    bucket_id = 'media'
    and (storage.foldername(name))[1] = public.current_org()::text
  );

create policy media_objects_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'media'
    and public.can_manage_members()
    and (storage.foldername(name))[1] = public.current_org()::text
  );

grant select, update on table public.organizations to authenticated;
grant select, insert, update, delete on table public.organizations to service_role;

grant select, update on table public.profiles to authenticated;
grant select, insert, update, delete on table public.profiles to service_role;

grant select, insert, update, delete on table public.organization_invites to service_role;

grant select, insert, update, delete on table public.social_accounts to authenticated, service_role;
grant select, insert, update, delete on table public.content_drafts to authenticated, service_role;
grant select, insert, update, delete on table public.media_assets to authenticated, service_role;
grant select, insert, update, delete on table public.posts to authenticated, service_role;
grant select, insert, update, delete on table public.post_media to authenticated, service_role;

grant select on table public.publish_jobs to authenticated;
grant select, insert, update, delete on table public.publish_jobs to service_role;

grant select on table public.publish_job_steps to authenticated;
grant select, insert, update, delete on table public.publish_job_steps to service_role;

grant select on table public.post_metric_snapshots to authenticated;
grant select, insert, update, delete on table public.post_metric_snapshots to service_role;

grant select on table public.account_metric_snapshots to authenticated;
grant select, insert, update, delete on table public.account_metric_snapshots to service_role;

grant select on table public.activity_events to authenticated;
grant select, insert, update, delete on table public.activity_events to service_role;

grant select, insert on table public.ai_generations to authenticated;
grant select, insert, update, delete on table public.ai_generations to service_role;

grant select, insert, update, delete on table public.social_account_secrets to service_role;
