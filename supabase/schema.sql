-- ============================================================================
-- PÁDEL PRO — ESQUEMA SUPABASE (Opción 2: Login Organizador + Link en Vivo)
-- Pegá todo este archivo en: Supabase Dashboard -> SQL Editor -> Run
-- ============================================================================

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

-- 2. Trigger: cuando alguien se registra, se crea su perfil con active = false
create or replace function public.handle_new_user()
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
    for each row execute procedure public.handle_new_user();

-- 3. Función helper: verifica si un usuario tiene cuenta activa y no vencida
create or replace function public.is_active_organizer(uid uuid)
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

-- 4. Tabla de torneos (guarda el mismo snapshot JSON que usa localStorage)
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

-- Actualización automática de updated_at
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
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
-- 5. PERMISOS DE ROLES API (GRANT) Y SEGURIDAD (RLS)
-- ============================================================================
grant usage on schema public to anon, authenticated;

revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;

revoke all on public.tournaments from anon, authenticated;
grant select on public.tournaments to anon;
grant select, insert, update, delete on public.tournaments to authenticated;

grant execute on function public.is_active_organizer(uuid) to anon, authenticated;

alter table public.profiles enable row level security;
alter table public.tournaments enable row level security;

-- Perfiles: cada organizador solo puede VER su propio perfil.
-- NO puede cambiarse `active` ni `expires_at` a sí mismo.
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own"
    on public.profiles for select
    using (auth.uid() = id);

-- Torneos: lectura pública SOLO si is_public = true (para jugadores / Modo TV)
drop policy if exists "tournaments_select_public" on public.tournaments;
create policy "tournaments_select_public"
    on public.tournaments for select
    using (is_public = true);

-- Torneos: el dueño siempre puede ver sus propios torneos (incluso privados o si venció)
drop policy if exists "tournaments_select_own" on public.tournaments;
create policy "tournaments_select_own"
    on public.tournaments for select
    using (auth.uid() = owner_id);

-- Torneos: solo organizadores ACTIVOS y no vencidos pueden crear
drop policy if exists "tournaments_insert_active" on public.tournaments;
create policy "tournaments_insert_active"
    on public.tournaments for insert
    with check (
        auth.uid() = owner_id
        and public.is_active_organizer(auth.uid())
    );

-- Torneos: solo organizadores ACTIVOS y no vencidos pueden editar sus torneos
drop policy if exists "tournaments_update_active" on public.tournaments;
create policy "tournaments_update_active"
    on public.tournaments for update
    using (
        auth.uid() = owner_id
        and public.is_active_organizer(auth.uid())
    )
    with check (
        auth.uid() = owner_id
        and public.is_active_organizer(auth.uid())
    );

-- Torneos: solo el dueño activo puede borrar sus torneos
drop policy if exists "tournaments_delete_active" on public.tournaments;
create policy "tournaments_delete_active"
    on public.tournaments for delete
    using (
        auth.uid() = owner_id
        and public.is_active_organizer(auth.uid())
    );

-- ============================================================================
-- 6. REALTIME (para que el Modo TV y los celulares se actualicen en vivo)
-- ============================================================================
do $$
begin
    if not exists (
        select 1
        from pg_publication_tables
        where pubname = 'supabase_realtime'
          and schemaname = 'public'
          and tablename = 'tournaments'
    ) then
        alter publication supabase_realtime add table public.tournaments;
    end if;
end $$;

-- ============================================================================
-- EJEMPLO PARA ACTIVAR A UN CLIENTE QUE YA TE PAGÓ:
--   update public.profiles
--      set active = true,
--          expires_at = now() + interval '30 days'
--    where email = 'cliente@club.com';
--
-- EJEMPLO PARA PAUSAR A UN CLIENTE:
--   update public.profiles
--      set active = false
--    where email = 'cliente@club.com';
-- ============================================================================
