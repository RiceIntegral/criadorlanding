-- ============================================================================
-- Migration 0001: Initial schema for the landing page builder SaaS
-- Includes: profiles (with quotas), sites, site_versions, chat_messages,
-- waitlist, usage_events, scenes_3d, site_assets, templates.
-- All tables use RLS keyed on auth.uid().
-- ============================================================================

create extension if not exists "pgcrypto";

-- ----------------------------------------------------------------------------
-- profiles: one row per auth user, holds quotas + plan + kill switch
-- ----------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  plan_tier text not null default 'free' check (plan_tier in ('free','pro','business','admin')),
  stripe_customer_id text,
  messages_used_today int not null default 0,
  tokens_used_today bigint not null default 0,
  messages_quota_daily int not null default 10,
  sites_quota int not null default 1,
  quota_reset_at timestamptz not null default (now() + interval '1 day'),
  is_blocked boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "profiles_self_read"
  on public.profiles for select
  using (auth.uid() = id);

create policy "profiles_self_update"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- Auto-create profile on signup
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, email) values (new.id, new.email);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ----------------------------------------------------------------------------
-- waitlist: gating signup until invite codes are issued
-- ----------------------------------------------------------------------------
create table public.waitlist (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  invite_code text unique,
  invited_at timestamptz,
  used_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.waitlist enable row level security;
-- No client policies — waitlist is written only via server actions w/ service role.

-- ----------------------------------------------------------------------------
-- sites: one row per landing page owned by a user
-- ----------------------------------------------------------------------------
create table public.sites (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  slug text not null unique,
  status text not null default 'draft' check (status in ('draft','published','archived')),
  current_version_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index sites_owner_idx on public.sites(owner_id);
create index sites_slug_idx on public.sites(slug);

alter table public.sites enable row level security;

create policy "sites_owner_all"
  on public.sites for all
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

-- ----------------------------------------------------------------------------
-- site_versions: history of generated/edited HTML/CSS/JS for each site
-- ----------------------------------------------------------------------------
create table public.site_versions (
  id uuid primary key default gen_random_uuid(),
  site_id uuid not null references public.sites(id) on delete cascade,
  html text not null default '',
  css text not null default '',
  js text not null default '',
  assets_manifest jsonb not null default '[]'::jsonb,
  source text not null default 'generate' check (source in ('generate','edit_chat','edit_code','template_clone')),
  prompt text,
  created_at timestamptz not null default now()
);

create index site_versions_site_idx on public.site_versions(site_id, created_at desc);

alter table public.site_versions enable row level security;

create policy "site_versions_owner_all"
  on public.site_versions for all
  using (exists (select 1 from public.sites s where s.id = site_id and s.owner_id = auth.uid()))
  with check (exists (select 1 from public.sites s where s.id = site_id and s.owner_id = auth.uid()));

-- ----------------------------------------------------------------------------
-- chat_messages: conversation history with Claude per site
-- ----------------------------------------------------------------------------
create table public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  site_id uuid not null references public.sites(id) on delete cascade,
  role text not null check (role in ('user','assistant')),
  content text not null,
  tokens_input int,
  tokens_output int,
  created_at timestamptz not null default now()
);

create index chat_messages_site_idx on public.chat_messages(site_id, created_at);

alter table public.chat_messages enable row level security;

create policy "chat_messages_owner_all"
  on public.chat_messages for all
  using (exists (select 1 from public.sites s where s.id = site_id and s.owner_id = auth.uid()))
  with check (exists (select 1 from public.sites s where s.id = site_id and s.owner_id = auth.uid()));

-- ----------------------------------------------------------------------------
-- site_assets: images / fonts / 3D files uploaded per site
-- ----------------------------------------------------------------------------
create table public.site_assets (
  id uuid primary key default gen_random_uuid(),
  site_id uuid not null references public.sites(id) on delete cascade,
  storage_path text not null,
  filename text not null,
  type text not null check (type in ('image','font','splinecode','glb','rive','lottie')),
  size_bytes int not null,
  created_at timestamptz not null default now()
);

create index site_assets_site_idx on public.site_assets(site_id);

alter table public.site_assets enable row level security;

create policy "site_assets_owner_all"
  on public.site_assets for all
  using (exists (select 1 from public.sites s where s.id = site_id and s.owner_id = auth.uid()))
  with check (exists (select 1 from public.sites s where s.id = site_id and s.owner_id = auth.uid()));

-- ----------------------------------------------------------------------------
-- scenes_3d: curated 3D scenes gallery (public read for picker)
-- ----------------------------------------------------------------------------
create table public.scenes_3d (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  type text not null check (type in ('spline','three_snippet')),
  storage_path text not null,
  thumbnail_url text,
  category text not null,
  tags text[] not null default '{}',
  snippet_code text,
  created_at timestamptz not null default now()
);

alter table public.scenes_3d enable row level security;

create policy "scenes_3d_public_read"
  on public.scenes_3d for select
  using (true);

-- ----------------------------------------------------------------------------
-- templates: curated starter LPs (public read)
-- ----------------------------------------------------------------------------
create table public.templates (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  category text not null,
  thumbnail_url text,
  html text not null,
  css text not null default '',
  js text not null default '',
  created_at timestamptz not null default now()
);

alter table public.templates enable row level security;

create policy "templates_public_read"
  on public.templates for select
  using (true);

-- ----------------------------------------------------------------------------
-- usage_events: per-call telemetry of Claude usage and cost
-- ----------------------------------------------------------------------------
create table public.usage_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  site_id uuid references public.sites(id) on delete set null,
  kind text not null check (kind in ('generate','chat_edit','export','asset_upload')),
  tokens_input int not null default 0,
  tokens_output int not null default 0,
  tokens_cache_read int not null default 0,
  tokens_cache_create int not null default 0,
  cost_cents int not null default 0,
  model text,
  created_at timestamptz not null default now()
);

create index usage_events_user_idx on public.usage_events(user_id, created_at desc);

alter table public.usage_events enable row level security;

create policy "usage_events_self_read"
  on public.usage_events for select
  using (auth.uid() = user_id);
-- Inserts done via service role from server routes only.

-- ----------------------------------------------------------------------------
-- Quota helper RPC: atomically check + increment messages_used_today
-- Returns true if allowed, false if blocked or over quota.
-- Resets counter automatically if quota_reset_at is past.
-- ----------------------------------------------------------------------------
create or replace function public.check_and_increment_quota(p_user_id uuid)
returns boolean
language plpgsql
security definer set search_path = public
as $$
declare
  v_allowed boolean;
begin
  -- Reset counter if past midnight window
  update public.profiles
  set messages_used_today = 0,
      tokens_used_today = 0,
      quota_reset_at = now() + interval '1 day'
  where id = p_user_id and quota_reset_at < now();

  -- Atomic check + increment
  update public.profiles
  set messages_used_today = messages_used_today + 1
  where id = p_user_id
    and is_blocked = false
    and messages_used_today < messages_quota_daily
  returning true into v_allowed;

  return coalesce(v_allowed, false);
end;
$$;

revoke all on function public.check_and_increment_quota(uuid) from public;
grant execute on function public.check_and_increment_quota(uuid) to authenticated, service_role;
