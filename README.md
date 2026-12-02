# FANUS AI

Internal social media workspace for Fanus Yazılım. Turkish is the default locale (`/tr`). English is available at `/en`.

## Phase 1

The app shell is unchanged. Supabase auth, the database schema, and row-level security are prepared.

This workspace does not include Supabase credentials, and the migration has not been executed here. Until the variables below are set and the SQL is applied, sign-in is not connected. The login screen says that explicitly.

### Setup

1. Create a Supabase project.
2. Copy `.env.example` to `.env.local` and set:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (server only; never prefix it with `NEXT_PUBLIC_`)
3. In the Supabase SQL editor, run `supabase/migrations/20261202130000_phase1_foundation.sql` as the database owner. The file has not been applied from this workspace.
4. In Authentication URL configuration, set Site URL to the app origin and allow:
   - `http://localhost:3000/tr/auth/callback`
   - `http://localhost:3000/en/auth/callback`
5. Optional: set `NEXT_PUBLIC_SITE_URL` to that same origin, then rebuild. Invite links and password-reset links use it. When it is unset, the app uses the request host.
6. Rebuild after changing `NEXT_PUBLIC_` variables. Those values are inlined at build time.

Only the first confirmed signup can create an organization, and that person becomes its owner. Later accounts join through an invitation. No sample users or posts are inserted. Browser clients cannot set a published post or read `social_account_secrets`.

### Scripts

```bash
npm install
npm run typecheck
npm run build
npm run dev
```
