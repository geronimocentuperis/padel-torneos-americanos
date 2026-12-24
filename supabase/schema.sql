-- ============================================================================
-- PÁDEL PRO — ESQUEMA SUPABASE (Login Organizador + Link en Vivo / QR)
-- Pegá todo este archivo en: Supabase Dashboard -> SQL Editor -> Run
-- ============================================================================

create schema if not exists private;

-- 1. Tabla de perfiles de organizadores (acá controlás quién pagó)
create table if not exists public.profiles (
    id uuid primary key references auth.users (id) on delete cascade,
    email text not null,
    club_name text default '',
    active boolean not null default false,
    expires_at timestamptz default null,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

-- 2. Trigger en esquema privado: al registrarse se crea perfil con active = false
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
    insert into public.profiles (id, email, club_name, active)
    values (
        new.id,
        coalesce(new.email, ''),
        coalesce(new.raw_user_meta_data ->> 'club_name', ''),
        false
    )
    on conflict (id) do nothing;
    return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
    after insert on auth.users
    for each row execute procedure private.handle_new_user();

revoke all on function private.handle_new_user() from public, anon, authenticated;

-- 3. Función helper privada: verifica si un usuario tiene cuenta activa y no vencida
create or replace function private.is_active_organizer(uid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
    select exists (
        select 1
        from public.profiles p
        where p.id = uid
          and p.active = true
          and (p.expires_at is null or p.expires_at > now())
    );
$$;

grant usage on schema private to anon, authenticated;
revoke all on function private.is_active_organizer(uuid) from public, anon;
grant execute on function private.is_active_organizer(uuid) to authenticated;

-- 4. Tabla de torneos (para organizadores con sesión iniciada)
create table if not exists public.tournaments (
    id uuid primary key default gen_random_uuid(),
    owner_id uuid not null references auth.users (id) on delete cascade,
    share_code text not null unique,
    title text not null default '',
    mode text not null default 'individual' check (mode in ('individual', 'doubles')),
    is_public boolean not null default true,
    data jsonb not null,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create index if not exists idx_tournaments_owner on public.tournaments (owner_id, updated_at desc);
create index if not exists idx_tournaments_share_code on public.tournaments (share_code);

-- Actualización automática de updated_at con search_path fijo
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
    new.updated_at = now();
    return new;
end;
$$;

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
    before update on public.profiles
    for each row execute procedure public.touch_updated_at();

drop trigger if exists trg_tournaments_updated_at on public.tournaments;
create trigger trg_tournaments_updated_at
    before update on public.tournaments
    for each row execute procedure public.touch_updated_at();

-- ============================================================================
-- 5. TABLA LIVE_SHARES (Link en vivo / QR en modo libre sin inicio de sesión)
-- ============================================================================
create table if not exists public.live_shares (
    share_code text primary key,
    edit_token text not null check (char_length(edit_token) >= 24),
    title text not null default '',
    mode text not null default 'individual' check (mode in ('individual', 'doubles')),
    is_public boolean not null default true,
    data jsonb not null,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

drop trigger if exists trg_live_shares_updated_at on public.live_shares;
create trigger trg_live_shares_updated_at
    before update on public.live_shares
    for each row execute procedure public.touch_updated_at();

create or replace function private.verify_live_share_token(p_share_code text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
    select exists (
        select 1
        from public.live_shares ls
        where ls.share_code = p_share_code
          and ls.edit_token = coalesce(
              (current_setting('request.headers', true)::json ->> 'x-edit-token'),
              ''
          )
    );
$$;

grant execute on function private.verify_live_share_token(text) to anon, authenticated;

-- ============================================================================
-- 6. PERMISOS DE ROLES API (GRANT) Y SEGURIDAD (RLS)
-- ============================================================================
grant usage on schema public to anon, authenticated;

revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;

revoke all on public.tournaments from anon, authenticated;
grant select on public.tournaments to anon;
grant select, insert, update, delete on public.tournaments to authenticated;

revoke all on public.live_shares from anon, authenticated;
grant select (share_code, title, mode, is_public, data, created_at, updated_at) on public.live_shares to anon, authenticated;
grant insert (share_code, edit_token, title, mode, is_public, data) on public.live_shares to anon, authenticated;
grant update (title, mode, is_public, data) on public.live_shares to anon, authenticated;

alter table public.profiles enable row level security;
alter table public.tournaments enable row level security;
alter table public.live_shares enable row level security;

-- Perfiles: cada organizador solo puede VER su propio perfil.
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own"
    on public.profiles for select
    to authenticated
    using ((select auth.uid()) = id);

-- Torneos (modo cuenta): lectura pública si is_public = true
drop policy if exists "tournaments_select_public" on public.tournaments;
create policy "tournaments_select_public"
    on public.tournaments for select
    using (is_public = true);

-- Torneos (modo cuenta): el dueño siempre ve los suyos
drop policy if exists "tournaments_select_own" on public.tournaments;
create policy "tournaments_select_own"
    on public.tournaments for select
    to authenticated
    using ((select auth.uid()) = owner_id);

drop policy if exists "tournaments_insert_active" on public.tournaments;
create policy "tournaments_insert_active"
    on public.tournaments for insert
    to authenticated
    with check (
        (select auth.uid()) = owner_id
        and private.is_active_organizer((select auth.uid()))
    );

drop policy if exists "tournaments_update_active" on public.tournaments;
create policy "tournaments_update_active"
    on public.tournaments for update
    to authenticated
    using (
        (select auth.uid()) = owner_id
        and private.is_active_organizer((select auth.uid()))
    )
    with check (
        (select auth.uid()) = owner_id
        and private.is_active_organizer((select auth.uid()))
    );

drop policy if exists "tournaments_delete_active" on public.tournaments;
create policy "tournaments_delete_active"
    on public.tournaments for delete
    to authenticated
    using (
        (select auth.uid()) = owner_id
        and private.is_active_organizer((select auth.uid()))
    );

-- Live shares (modo libre): lectura pública si is_public = true, escritura solo con x-edit-token
drop policy if exists "live_shares_select_public" on public.live_shares;
create policy "live_shares_select_public"
    on public.live_shares for select
    to anon, authenticated
    using (is_public = true or private.verify_live_share_token(share_code));

drop policy if exists "live_shares_insert_with_token" on public.live_shares;
create policy "live_shares_insert_with_token"
    on public.live_shares for insert
    to anon, authenticated
    with check (
        char_length(edit_token) >= 24
        and edit_token = coalesce(
            (current_setting('request.headers', true)::json ->> 'x-edit-token'),
            ''
        )
    );

drop policy if exists "live_shares_update_with_token" on public.live_shares;
create policy "live_shares_update_with_token"
    on public.live_shares for update
    to anon, authenticated
    using (private.verify_live_share_token(share_code))
    with check (private.verify_live_share_token(share_code));

-- ============================================================================
-- 7. REALTIME (para que el Modo TV y los celulares se actualicen en vivo)
-- ============================================================================
do $$
begin
    if not exists (
        select 1 from pg_publication_tables
        where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'tournaments'
    ) then
        alter publication supabase_realtime add table public.tournaments;
    end if;

    if not exists (
        select 1 from pg_publication_tables
        where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'live_shares'
    ) then
        alter publication supabase_realtime add table public.live_shares;
    end if;
end $$;
