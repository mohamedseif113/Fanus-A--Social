-- The Data API roles need table privileges before row level security is evaluated.
-- Policies stay in place. This does not grant access to anon, and it does not grant
-- social_account_secrets to authenticated users.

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
