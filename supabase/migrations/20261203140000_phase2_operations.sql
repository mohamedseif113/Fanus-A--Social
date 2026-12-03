-- Phase 2 operations. Apply after 20261203120000_grant_api_privileges.sql.
-- Does not insert accounts, posts, or sample metrics.

alter table public.organizations
  add column if not exists timezone text not null default 'Europe/Istanbul';

alter table public.content_drafts drop constraint if exists content_drafts_language_check;
alter table public.content_drafts
  add constraint content_drafts_language_check check (language in ('tr', 'en', 'ar'));

alter table public.content_drafts
  add column if not exists platform text;

alter table public.content_drafts drop constraint if exists content_drafts_platform_check;
alter table public.content_drafts
  add constraint content_drafts_platform_check check (platform is null or platform in ('facebook', 'instagram', 'generic'));

create table if not exists public.draft_accounts (
  draft_id uuid not null references public.content_drafts (id) on delete cascade,
  social_account_id uuid not null references public.social_accounts (id) on delete cascade,
  primary key (draft_id, social_account_id)
);

create table if not exists public.oauth_states (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  locale text not null default 'tr' check (locale in ('tr', 'en')),
  state_hash text not null unique,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create table if not exists public.oauth_handoffs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  payload_ciphertext text not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create table if not exists public.meta_user_tokens (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null unique references public.organizations (id) on delete cascade,
  connected_by uuid references public.profiles (id) on delete set null,
  access_token_ciphertext text not null,
  expires_at timestamptz,
  updated_at timestamptz not null default now()
);

create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  social_account_id uuid not null references public.social_accounts (id) on delete cascade,
  external_thread_id text not null,
  channel text not null check (channel in ('instagram_dm', 'page_message', 'comment')),
  participant_name text,
  status text not null default 'open' check (status in ('open', 'pending', 'closed')),
  assignee_id uuid references public.profiles (id) on delete set null,
  last_message_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, external_thread_id)
);

create table if not exists public.conversation_messages (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  direction text not null check (direction in ('inbound', 'outbound')),
  body text not null,
  external_message_id text,
  created_at timestamptz not null default now(),
  unique (conversation_id, external_message_id)
);

create table if not exists public.social_comments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  social_account_id uuid not null references public.social_accounts (id) on delete cascade,
  post_id uuid references public.posts (id) on delete set null,
  external_comment_id text not null,
  author_name text,
  body text not null,
  created_at timestamptz not null default now(),
  unique (organization_id, external_comment_id)
);

create table if not exists public.automation_rules (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  social_account_id uuid references public.social_accounts (id) on delete cascade,
  name text not null,
  enabled boolean not null default false,
  trigger_kind text not null check (trigger_kind in ('keyword_comment', 'keyword_dm')),
  keywords text[] not null default '{}',
  reply_text text not null,
  send_private_reply boolean not null default false,
  capture_lead boolean not null default false,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.automation_executions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  rule_id uuid not null references public.automation_rules (id) on delete cascade,
  source_external_id text not null,
  status text not null check (status in ('succeeded', 'failed', 'skipped')),
  error text,
  created_at timestamptz not null default now(),
  unique (rule_id, source_external_id)
);

create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  conversation_id uuid references public.conversations (id) on delete set null,
  name text,
  contact text,
  source text not null,
  note text,
  created_at timestamptz not null default now()
);

create table if not exists public.webhook_events (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  external_id text not null,
  received_at timestamptz not null default now(),
  unique (provider, external_id)
);

create index if not exists publish_jobs_due_idx on public.publish_jobs (status, next_retry_at);
create unique index if not exists publish_jobs_active_target_idx
  on public.publish_jobs (post_id, social_account_id)
  where status in ('queued', 'running');
create index if not exists conversations_org_idx on public.conversations (organization_id, last_message_at desc);
create index if not exists social_comments_org_idx on public.social_comments (organization_id, created_at desc);

create or replace function public.block_client_publish()
returns trigger
language plpgsql
as $$
begin
  if coalesce(auth.role(), '') <> 'authenticated' then
    return new;
  end if;
  if tg_op = 'UPDATE' and new.external_post_id is distinct from old.external_post_id then
    raise exception 'external ids are recorded by the server';
  end if;
  if new.status in ('published', 'publishing') then
    raise exception 'publishing is performed by the server';
  end if;
  return new;
end;
$$;

drop trigger if exists posts_block_client_publish on public.posts;
create trigger posts_block_client_publish
  before insert or update on public.posts
  for each row execute function public.block_client_publish();

create or replace function public.block_client_account_connect()
returns trigger
language plpgsql
as $$
begin
  if coalesce(auth.role(), '') <> 'authenticated' then
    return new;
  end if;
  if tg_op = 'INSERT' or new.status = 'connected' then
    raise exception 'accounts are connected by the server';
  end if;
  return new;
end;
$$;

drop trigger if exists social_accounts_block_client_connect on public.social_accounts;
create trigger social_accounts_block_client_connect
  before insert or update on public.social_accounts
  for each row execute function public.block_client_account_connect();

revoke all on function public.block_client_publish() from public, anon, authenticated;
revoke all on function public.block_client_account_connect() from public, anon, authenticated;

alter table public.draft_accounts enable row level security;
alter table public.oauth_states enable row level security;
alter table public.oauth_handoffs enable row level security;
alter table public.meta_user_tokens enable row level security;
alter table public.conversations enable row level security;
alter table public.conversation_messages enable row level security;
alter table public.social_comments enable row level security;
alter table public.automation_rules enable row level security;
alter table public.automation_executions enable row level security;
alter table public.leads enable row level security;
alter table public.webhook_events enable row level security;

create policy draft_accounts_select on public.draft_accounts
  for select to authenticated
  using (exists (
    select 1 from public.content_drafts draft
    where draft.id = draft_id and public.same_org(draft.organization_id)
  ));

create policy draft_accounts_write on public.draft_accounts
  for all to authenticated
  using (exists (
    select 1 from public.content_drafts draft
    where draft.id = draft_id and public.same_org(draft.organization_id) and public.can_edit_content()
  ))
  with check (exists (
    select 1 from public.content_drafts draft
    where draft.id = draft_id and public.same_org(draft.organization_id) and public.can_edit_content()
  ));

create policy oauth_states_own on public.oauth_states
  for all to authenticated
  using (public.same_org(organization_id) and user_id = auth.uid())
  with check (public.same_org(organization_id) and user_id = auth.uid() and public.can_manage_members());

create policy oauth_handoffs_own on public.oauth_handoffs
  for all to authenticated
  using (public.same_org(organization_id) and user_id = auth.uid())
  with check (public.same_org(organization_id) and user_id = auth.uid() and public.can_manage_members());

create policy conversations_select on public.conversations
  for select to authenticated
  using (public.same_org(organization_id));

create policy conversations_write on public.conversations
  for update to authenticated
  using (public.same_org(organization_id) and public.can_edit_content())
  with check (public.same_org(organization_id));

create policy messages_select on public.conversation_messages
  for select to authenticated
  using (public.same_org(organization_id));

create policy comments_select on public.social_comments
  for select to authenticated
  using (public.same_org(organization_id));

create policy automation_rules_select on public.automation_rules
  for select to authenticated
  using (public.same_org(organization_id));

create policy automation_rules_write on public.automation_rules
  for all to authenticated
  using (public.same_org(organization_id) and public.can_manage_members())
  with check (public.same_org(organization_id) and public.can_manage_members());

create policy automation_executions_select on public.automation_executions
  for select to authenticated
  using (public.same_org(organization_id));

create policy leads_select on public.leads
  for select to authenticated
  using (public.same_org(organization_id));

revoke all on table public.meta_user_tokens from public, anon, authenticated;
revoke all on table public.webhook_events from public, anon, authenticated;
revoke all on table public.social_account_secrets from public, anon, authenticated;

grant select, insert, update, delete on table public.draft_accounts to authenticated, service_role;
grant select, insert, update, delete on table public.oauth_states to authenticated, service_role;
grant select, insert, update, delete on table public.oauth_handoffs to authenticated, service_role;
grant select, insert, update, delete on table public.conversations to service_role;
grant select, update on table public.conversations to authenticated;
grant select on table public.conversation_messages to authenticated;
grant select, insert, update, delete on table public.conversation_messages to service_role;
grant select on table public.social_comments to authenticated;
grant select, insert, update, delete on table public.social_comments to service_role;
grant select, insert, update, delete on table public.automation_rules to authenticated, service_role;
grant select on table public.automation_executions to authenticated;
grant select, insert, update, delete on table public.automation_executions to service_role;
grant select on table public.leads to authenticated;
grant select, insert, update, delete on table public.leads to service_role;
grant insert, update on table public.publish_jobs to authenticated;

create policy publish_jobs_insert on public.publish_jobs
  for insert to authenticated
  with check (exists (
    select 1 from public.posts post
    where post.id = post_id and public.same_org(post.organization_id) and public.can_edit_content()
  ));

create policy publish_jobs_update on public.publish_jobs
  for update to authenticated
  using (exists (
    select 1 from public.posts post
    where post.id = post_id and public.same_org(post.organization_id) and public.can_edit_content()
  ))
  with check (exists (
    select 1 from public.posts post
    where post.id = post_id and public.same_org(post.organization_id) and public.can_edit_content()
  ));
grant select, insert, update, delete on table public.meta_user_tokens to service_role;
grant select, insert, update, delete on table public.webhook_events to service_role;
grant insert on table public.activity_events to authenticated;
grant select, insert, update, delete on table public.social_account_secrets to service_role;

create policy activity_insert on public.activity_events
  for insert to authenticated
  with check (public.same_org(organization_id) and actor_id = auth.uid());
