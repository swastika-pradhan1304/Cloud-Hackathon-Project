-- CampusDrive PostgreSQL Schema for Supabase
-- Run this script in the Supabase SQL Editor before starting the backend.

-- Enable pgcrypto for gen_random_uuid()
create extension if not exists "pgcrypto";

-- 1. Users table
create table if not exists public.users (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null unique,
  password_hash text not null,
  created_at timestamptz not null default now()
);

-- 2. Tenants (Clubs / Departments)
create table if not exists public.tenants (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  type text not null default 'Club',
  invite_code text not null unique,
  created_by uuid not null references public.users(id) on delete restrict,
  created_at timestamptz not null default now()
);

-- 3. Tenant Memberships (Roles: owner | member)
create table if not exists public.tenant_members (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  role text not null check (role in ('owner', 'member')),
  joined_at timestamptz not null default now(),
  unique (tenant_id, user_id)
);

-- 4. Logical Files (one row per filename per tenant)
create table if not exists public.files (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  name text not null,
  mime_type text not null,
  size_bytes bigint not null default 0,
  uploaded_by uuid not null references public.users(id) on delete restrict,
  current_version_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, name)
);

-- 5. File Versions (retains up to 3 latest versions per file)
create table if not exists public.file_versions (
  id uuid primary key default gen_random_uuid(),
  file_id uuid not null references public.files(id) on delete cascade,
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  version_number integer not null,
  storage_path text not null unique,
  size_bytes bigint not null,
  mime_type text not null,
  uploaded_by uuid not null references public.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  unique (file_id, version_number)
);

-- Link files.current_version_id to file_versions.id
alter table public.files
  drop constraint if exists fk_files_current_version;

alter table public.files
  add constraint fk_files_current_version
  foreign key (current_version_id)
  references public.file_versions(id)
  on delete set null;

-- 6. Shareable Links (expire automatically after 10 minutes)
create table if not exists public.share_links (
  id uuid primary key default gen_random_uuid(),
  file_id uuid not null references public.files(id) on delete cascade,
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  token text not null unique,
  created_by uuid not null references public.users(id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

-- 7. Activity Logs
create table if not exists public.activity_logs (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  user_id uuid references public.users(id) on delete set null,
  user_name text not null,
  user_email text not null,
  action text not null check (action in ('UPLOAD', 'DOWNLOAD', 'SHARE', 'RESTORE', 'DELETE')),
  file_id uuid,
  file_name text not null,
  details text,
  created_at timestamptz not null default now()
);

-- Helpful indexes for tenant isolation and fast lookups
create index if not exists idx_tenant_members_user on public.tenant_members(user_id);
create index if not exists idx_tenant_members_tenant on public.tenant_members(tenant_id);
create index if not exists idx_files_tenant on public.files(tenant_id);
create index if not exists idx_file_versions_file on public.file_versions(file_id);
create index if not exists idx_file_versions_tenant on public.file_versions(tenant_id);
create index if not exists idx_share_links_token on public.share_links(token);
create index if not exists idx_activity_logs_tenant_created on public.activity_logs(tenant_id, created_at desc);

-- Storage Bucket Setup (Private bucket; accessed exclusively by Express backend)
insert into storage.buckets (id, name, public)
values ('campusdrive-files', 'campusdrive-files', false)
on conflict (id) do nothing;

-- Grant backend service_role access to public schema tables & sequences
grant usage on schema public to service_role;
grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;
grant all privileges on all routines in schema public to service_role;
