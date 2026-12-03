-- FANUS AI Phase 3: AI Social Media Automation & Marketing Intelligence.
-- Apply after 20261203140000_phase2_operations.sql.
-- Does not insert sample accounts, posts, or fabricated metrics.

alter table public.organizations
  add column if not exists max_social_accounts integer not null default 3 check (max_social_accounts between 1 and 25),
  add column if not exists brand_profile jsonb not null default '{}'::jsonb,
  add column if not exists require_approval boolean not null default true,
  add column if not exists auto_publish_approved boolean not null default true,
  add column if not exists weekly_strategy_enabled boolean not null default false,
  add column if not exists weekly_strategy_day integer not null default 1 check (weekly_strategy_day between 1 and 7),
  add column if not exists weekly_report_enabled boolean not null default false;

alter table public.social_accounts
  add column if not exists slot_index integer check (slot_index is null or slot_index between 1 and 25),
  add column if not exists slot_label text,
  add column if not exists brand_notes text;

alter table public.posts
  add column if not exists post_format text not null default 'feed' check (post_format in ('feed', 'story', 'reel', 'carousel'));

alter table public.post_metric_snapshots
  add column if not exists views bigint;

alter table public.account_metric_snapshots
  add column if not exists views bigint;

alter table public.conversations
  add column if not exists participant_external_id text;

-- Allow approvers to approve and immediately move approved posts to scheduled when auto-publish is enabled,
-- while continuing to block client publishing or external_post_id tampering.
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
    if new.approved_by is not null and not public.can_approve() then
      raise exception 'approval requires an approver';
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
       and not (
         new.status is distinct from old.status
         and (
           new.status in ('approved', 'rejected')
           or (old.status = 'pending_approval' and new.status = 'scheduled' and public.can_approve())
         )
       ) then
      raise exception 'approver cannot be changed by a user';
    end if;
    if new.status is distinct from old.status and (
      new.status in ('approved', 'rejected')
      or (old.status = 'pending_approval' and new.status = 'scheduled' and public.can_approve())
    ) then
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
    or new.post_format is distinct from old.post_format
  ) then
    raise exception 'this role can change status only';
  end if;

  if new.status is distinct from old.status then
    if coalesce(auth.role(), '') = 'authenticated' then
      if new.status in ('approved', 'rejected') then
        if not public.can_approve() then
          raise exception 'approval requires an approver';
        end if;
      elsif old.status = 'pending_approval' and new.status = 'scheduled' and public.can_approve() then
        null;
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

revoke all on function public.enforce_post_rules() from public, anon, authenticated;

create table if not exists public.marketing_strategies (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  week_start date not null,
  prompt text not null,
  status text not null default 'draft' check (status in ('draft', 'approved', 'rejected', 'applied')),
  summary text not null default '',
  rationale text not null default '',
  performance_context jsonb not null default '{}'::jsonb,
  model text,
  created_by uuid references public.profiles (id) on delete set null,
  approved_by uuid references public.profiles (id) on delete set null,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists marketing_strategies_org_week_idx
  on public.marketing_strategies (organization_id, week_start desc, created_at desc);

create table if not exists public.strategy_items (
  id uuid primary key default gen_random_uuid(),
  strategy_id uuid not null references public.marketing_strategies (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  social_account_id uuid references public.social_accounts (id) on delete set null,
  day_of_week integer not null check (day_of_week between 1 and 7),
  scheduled_for timestamptz not null,
  platform text not null check (platform in ('facebook_page', 'instagram')),
  format text not null default 'feed' check (format in ('feed', 'story', 'reel', 'carousel')),
  topic text not null,
  caption text not null,
  hashtags text[] not null default '{}',
  creative_brief text not null default '',
  image_prompt text not null default '',
  media_asset_id uuid references public.media_assets (id) on delete set null,
  draft_id uuid references public.content_drafts (id) on delete set null,
  post_id uuid references public.posts (id) on delete set null,
  status text not null default 'proposed' check (status in ('proposed', 'approved', 'rejected', 'scheduled')),
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists strategy_items_strategy_idx
  on public.strategy_items (strategy_id, position asc);

create table if not exists public.performance_reports (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  period_kind text not null check (period_kind in ('weekly', 'monthly')),
  period_start date not null,
  period_end date not null,
  metrics jsonb not null default '{}'::jsonb,
  highlights jsonb not null default '{}'::jsonb,
  summary_text text not null default '',
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists performance_reports_org_period_idx
  on public.performance_reports (organization_id, period_kind, period_start desc);

create table if not exists public.workspace_notifications (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  kind text not null check (kind in ('publish_failed', 'publish_succeeded', 'strategy_ready', 'report_ready', 'account_error')),
  title text not null,
  body text not null,
  entity_type text,
  entity_id uuid,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists workspace_notifications_org_idx
  on public.workspace_notifications (organization_id, created_at desc);

drop trigger if exists marketing_strategies_updated_at on public.marketing_strategies;
create trigger marketing_strategies_updated_at
  before update on public.marketing_strategies
  for each row execute function public.set_updated_at();

drop trigger if exists strategy_items_updated_at on public.strategy_items;
create trigger strategy_items_updated_at
  before update on public.strategy_items
  for each row execute function public.set_updated_at();

alter table public.marketing_strategies enable row level security;
alter table public.strategy_items enable row level security;
alter table public.performance_reports enable row level security;
alter table public.workspace_notifications enable row level security;

create policy marketing_strategies_select on public.marketing_strategies
  for select to authenticated
  using (public.same_org(organization_id));

create policy marketing_strategies_insert on public.marketing_strategies
  for insert to authenticated
  with check (public.same_org(organization_id) and public.can_edit_content());

create policy marketing_strategies_update on public.marketing_strategies
  for update to authenticated
  using (public.same_org(organization_id) and (public.can_edit_content() or public.can_approve()))
  with check (public.same_org(organization_id) and (public.can_edit_content() or public.can_approve()));

create policy marketing_strategies_delete on public.marketing_strategies
  for delete to authenticated
  using (public.same_org(organization_id) and public.can_edit_content() and status in ('draft', 'rejected'));

create policy strategy_items_select on public.strategy_items
  for select to authenticated
  using (public.same_org(organization_id));

create policy strategy_items_write on public.strategy_items
  for all to authenticated
  using (public.same_org(organization_id) and (public.can_edit_content() or public.can_approve()))
  with check (public.same_org(organization_id) and (public.can_edit_content() or public.can_approve()));

create policy performance_reports_select on public.performance_reports
  for select to authenticated
  using (public.same_org(organization_id));

create policy performance_reports_insert on public.performance_reports
  for insert to authenticated
  with check (public.same_org(organization_id) and public.can_edit_content());

create policy workspace_notifications_select on public.workspace_notifications
  for select to authenticated
  using (public.same_org(organization_id));

create policy workspace_notifications_update on public.workspace_notifications
  for update to authenticated
  using (public.same_org(organization_id))
  with check (public.same_org(organization_id));

grant select, insert, update, delete on table public.marketing_strategies to authenticated, service_role;
grant select, insert, update, delete on table public.strategy_items to authenticated, service_role;
grant select, insert on table public.performance_reports to authenticated;
grant select, insert, update, delete on table public.performance_reports to service_role;
grant select, update on table public.workspace_notifications to authenticated;
grant select, insert, update, delete on table public.workspace_notifications to service_role;
