# SK Risk Management portal

This project preserves the existing static public website and adds a Supabase-backed client portal.

## Files

- `index.html`: existing public website
- `client-login.html` and `auth.js`: Supabase authentication
- `portal.html` and `portal.js`: client/admin/investigator portal shell
- `portal.css`: shared portal styles
- `festival-themes.js`: Asia/Kolkata public header theme resolver and calendar presets
- `supabase/migrations/202612310001_festival_themes.sql`: festival calendar, Super Admin policies, and decoration storage
- `favicon-48x48.png`, `favicon-96x96.png`, `favicon-192x192.png`, and `favicon.png`: square SK logo favicons
- `apple-touch-icon.png` and `site.webmanifest`: mobile home-screen icon and web app icon metadata
- `supabase/migrations/202612060001_portal.sql`: complete portal schema and RLS policies
- `supabase/functions/admin-create-user/index.ts`: secure server-side account creation
- `config.js`: browser-safe Supabase URL and publishable key

## Supabase setup

1. Create a Supabase project.
2. In Authentication, configure the site URL and password-reset redirect URL:
   - `https://<your-netlify-site>/`
   - `https://<your-netlify-site>/portal-reset-password`
   - Open the deployed HTTPS site when requesting a password reset; a local `file://` page cannot be used as the redirect URL.
3. In the Supabase SQL Editor, run `supabase/migrations/202612060001_portal.sql`.
4. Set `window.SK_SUPABASE_CONFIG.url` and `window.SK_SUPABASE_CONFIG.publishableKey` in `config.js`.
   - Use only the publishable key, never the service-role key.
5. Deploy the `admin-create-user` Edge Function:

```sh
supabase functions deploy admin-create-user --project-ref <project-ref>
supabase secrets set SUPABASE_ANON_KEY=<publishable-or-anon-key>
```

Supabase supplies `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` for deployed Edge Functions. Do not add or expose the service-role key in frontend files or `config.js`.

## Festival themes

After the portal schema is installed, run `supabase/migrations/202612310001_festival_themes.sql` in the Supabase SQL Editor. It creates the public-read festival calendar, Super Admin-only management policies, theme pause setting, and public decoration bucket. The public site calculates New Year automatically in Asia/Kolkata; the January 1 theme expires at 12:00 AM IST on January 8.

Other festivals are administrator-maintained calendar entries so lunar and regional dates can be entered from a verified calendar for each year. Sign in as a Super Admin, open **Festival Themes**, select a festival, and enter its verified activation and exclusive expiry dates. The default duration is seven calendar days. Higher-priority entries win overlaps, and an overridden entry does not reactivate after the overriding event begins. Visitors need no account; the calendar is read-only to them. Reduced-motion preferences disable the decorative animations.

Run the focused calendar checks with `node --test test/festival-themes.test.js`.

## Initial super administrator

Create the initial administrator only through the Supabase Dashboard or an already-protected administrative SQL workflow. After confirming the Auth user, insert or update their profile:

```sql
insert into public.profiles (id, full_name, role, active, status)
values ('<auth-user-uuid>', 'SK Risk Management Administrator', 'super_admin', true, 'Active')
on conflict (id) do update
set full_name=excluded.full_name, role='super_admin', active=true, status='Active';
```

Client and investigator accounts must then be created through the `admin-create-user` Edge Function, not by public registration.

## Private document storage

The migration creates the private `skrm-private-cases` bucket and storage policies. Files are limited to PDF, JPG, JPEG and PNG with a 10 MB maximum. Use signed URLs for authorized downloads; the database and storage RLS enforce organisation and role isolation.

## Netlify deployment

The included `netlify.toml` publishes the static website and rewrites `/client-login`, `/portal`, and `/portal-reset-password` to their HTML files. Deploy the repository root or set Netlify's publish directory to `Index.html`.

## Roles

- `super_admin`: administrates organisations, accounts, assignments, reports, billing and MIS.
- `client_user`: may initiate and view cases only for the organisation memberships in `organization_members`.
- `field_investigator`: may access and update only assigned investigation records.

Role and organisation ownership are always enforced by PostgreSQL RLS and security-definer RPC functions. Frontend navigation does not grant permissions.
