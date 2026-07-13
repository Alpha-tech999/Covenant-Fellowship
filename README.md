# Covenant Fellowship — Website

A fully responsive site built with plain HTML, CSS, and JavaScript only.
No custom server — Supabase (which you already have an account with) is used
purely as free hosted storage/database/auth, called directly from the browser.

Works out of the box in **local demo mode** (saves to your browser's
localStorage, admin password `1234`) so you can try everything before
connecting Supabase. Once you connect Supabase (below), the site
automatically switches to **real Supabase Auth** for admin login, which is
the version you should use for the live site.

---

## 1. Quick start (no setup required)

Just open `index.html` in a browser (or upload the folder to any static
host — Netlify, Vercel, GitHub Pages, Cloudflare Pages all work). Admin
password is **1234**. Uploads work immediately but only persist in *your*
browser until you connect Supabase (step 2) — good for a quick test drive,
not for the real launch.

---

## 2. Connect Supabase (real, shared storage + real admin security)

### a) Create the tables and the visit-counter function

In your Supabase project, go to **SQL Editor** and run:

```sql
create table sermons (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  preacher text not null,
  tags text,
  pdf_path text, pdf_url text,
  audio_path text, audio_url text,
  created_at timestamptz default now()
);

create table books (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  author text not null,
  pdf_path text, pdf_url text,
  created_at timestamptz default now()
);

create table team (
  id uuid primary key default gen_random_uuid(),
  role text not null,
  name text,
  photo_url text,
  sort_order int default 0
);

create table site_stats (
  day date primary key,
  visits int default 0
);

-- Runs with elevated privileges so any visitor can register a visit
-- without needing write access to the table directly.
create or replace function increment_visit(day date)
returns void as $$
begin
  insert into site_stats (day, visits) values (day, 1)
  on conflict (day) do update set visits = site_stats.visits + 1;
end;
$$ language plpgsql security definer;
```

### b) Lock the tables down with Row Level Security (the real security layer)

Still in the SQL Editor, run:

```sql
alter table sermons enable row level security;
alter table books enable row level security;
alter table team enable row level security;
alter table site_stats enable row level security;

-- Everyone can read (so visitors can see/download content)
create policy "Public read sermons" on sermons for select using (true);
create policy "Public read books" on books for select using (true);
create policy "Public read team" on team for select using (true);
create policy "Public read stats" on site_stats for select using (true);

-- Only a signed-in user (i.e. you, the admin) can write
create policy "Admin write sermons" on sermons for all
  using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');
create policy "Admin write books" on books for all
  using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');
create policy "Admin write team" on team for all
  using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');
```

(`site_stats` needs no write policy — the `increment_visit` function above
bypasses RLS safely via `security definer`.)

### c) Create your buckets, with the same public-read / admin-write rule

Go to **Storage** and create 4 **public** buckets:
`sermon-texts`, `sermon-audio`, `books`, `team-photos`.

Then in SQL Editor, run:

```sql
create policy "Public read files"
on storage.objects for select
using ( bucket_id in ('sermon-texts','sermon-audio','books','team-photos') );

create policy "Admin write files"
on storage.objects for insert
with check ( bucket_id in ('sermon-texts','sermon-audio','books','team-photos')
             and auth.role() = 'authenticated' );

create policy "Admin delete files"
on storage.objects for delete
using ( bucket_id in ('sermon-texts','sermon-audio','books','team-photos')
        and auth.role() = 'authenticated' );
```

### d) Create your own admin account (this is your real login)

Go to **Authentication → Users → Add user** in Supabase, and create a user
with your email and a strong password. This is what you'll use to log in
as admin on the live site — there is no public sign-up, so only accounts
you create yourself can ever get write access.

> Turn **off** "Enable email confirmations" under Authentication → Providers
> → Email if you'd rather your account work immediately without a
> verification email.

### e) Plug in your project keys

In `js/supabase-client.js`, replace:
```js
const SUPABASE_URL = "YOUR_SUPABASE_PROJECT_URL";
const SUPABASE_ANON_KEY = "YOUR_SUPABASE_ANON_KEY";
```
with your project's URL and **anon/public** key (Project Settings → API).
Never use the **service_role** key here — the anon key is the only one
that's safe to expose in front-end code, and it's all this site needs
because RLS above does the real enforcing.

**Once these keys are filled in, the admin login popup automatically
switches from the "1234" password box to a real email + password sign-in**
against the Supabase account you created in step (d). This is the version
that's actually secure — the database itself refuses writes from anyone
who isn't signed in as you, not just the page's UI.

---

## 3. How admin login works now

- **Not configured yet (local demo):** password only, default `1234`,
  changeable from the Dashboard. Convenience-only, as explained above.
- **Configured with Supabase:** email + password, checked against real
  Supabase Auth. "Change Admin Password" in the dashboard updates your
  actual account password. Your session is remembered securely by
  Supabase and restored automatically on refresh.

---

## 4. Raising the 50MB upload limit

Supabase Storage defaults to a 50MB per-file limit. To raise it:

1. Go to **Project Settings → Storage** and increase **"Max file size"**
   (how high you can go depends on your plan).
2. Update `MAX_MB` in `js/supabase-client.js` (`uploadFile` function) to
   match, so the site's own pre-upload check stays in sync.

No-code alternatives:
- **Compress audio** first (a 1-hour sermon at 64kbps MP3 is usually well
  under 50MB and still clear).
- **Host huge files elsewhere** (e.g. YouTube/Google Drive) and link out —
  ask if you'd like a "linked media" card type added for this.

---

## 5. What's included

- 🔥 Preloader with a flame that brightens and glows as the bar fills
- Fiery hero, ambient rising-ember background, gold accents throughout
- Auto light/dark mode (follows the phone's system setting) + manual toggle
- **Live-now / next-service badge** above the weekly services, based on the
  actual day/time (Sunday & Thursday, 4–6 PM)
- Sermon Vault: search/filter, **in-browser audio player** plus PDF/MP3
  downloads, admin upload & delete
- Book Library: PDF upload/download, admin upload & delete
- Team section (Leader, Assistant Leader, Media Head, Cook, Prayer &
  Intercession Manager, Evangelist, Outreach Manager) — names/photos
  editable from the admin dashboard
- WhatsApp + Instagram links, "back to top" button, fully responsive footer
- Visit counter that only counts once per browser session (refreshing the
  same tab never double-counts)
- Favicon + link-preview (Open Graph) tags using the 🔥 branding

---

## 6. Editing content

- **WhatsApp / Instagram links**: search `index.html` for
  `chat.whatsapp.com/your-invite-code` and `instagram.com/covenantfellowship`
  and replace with your real links.
- **Team members**: unlock Admin mode → Dashboard → edit names & photos
  directly; the 7 roles are seeded in `DataStore.DEFAULT_TEAM` in
  `js/supabase-client.js` if you ever need to change the role list itself.
- **Service times**: search for `4:00 PM — 6:00 PM` in `index.html`, and
  update the `SCHEDULE` day numbers in `js/main.js` (`nextServiceBadge`)
  if the days ever change (0=Sunday … 4=Thursday).

---

## File structure

```
covenant-fellowship/
├── index.html
├── css/style.css
├── js/
│   ├── supabase-client.js   ← data layer + your Supabase keys go here
│   ├── theme.js             ← light/dark auto-detect + toggle
│   ├── preloader.js         ← flame + loading bar animation
│   ├── admin.js             ← Supabase Auth (or local password) + dashboard
│   └── main.js              ← rendering, uploads, search, animations
└── README.md
```
