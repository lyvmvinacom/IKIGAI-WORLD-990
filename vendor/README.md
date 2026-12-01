# Login dependency

`supabase-2.120.0.js` is the unchanged browser UMD bundle returned by the existing `@supabase/supabase-js@2` CDN dependency on 2026-12-01 (response `x-jsd-version: 2.120.0`).

Source: https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/dist/umd/supabase.js

Served from the application's origin, after the login markup, so a third-party CDN request cannot hold the document parser before the login screen exists. This pins the currently resolved version; it does not change authentication settings or permissions. MIT license is included in `supabase-LICENSE`.
