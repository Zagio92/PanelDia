-- Base de datos de la sincronización. Se pega entero en Supabase → SQL Editor → Run. Se puede repetir sin perder datos.
-- Cada fila es un registro cifrado en el dispositivo: aquí no se sabe qué es, ni siquiera si está borrado.
-- Nadie toca la tabla directamente: solo se entra por las funciones, que miran quién ha iniciado sesión.

create table if not exists public.registros (
  usuario   uuid        not null references auth.users (id) on delete cascade,
  app       text        not null check (app in ('comun', 'panel', 'finanzas')),
  id        text        not null check (id ~ '^[0-9a-f]{40}$'),
  contenido text        not null check (length(contenido) <= 200000),
  version   bigint      not null default 1,
  serie     bigint      not null,
  creado    timestamptz not null default now(),
  cambiado  timestamptz not null default now(),
  primary key (usuario, app, id)
);
create index if not exists registros_novedades on public.registros (usuario, app, serie);
create sequence if not exists public.registros_serie;

alter table public.registros enable row level security;
revoke all on public.registros from public, anon, authenticated;
revoke all on sequence public.registros_serie from public, anon, authenticated;

-- Lo que ha cambiado después de «p_desde»
create or replace function public.leer_registros(p_app text, p_desde bigint default 0, p_limite int default 500)
returns table (id text, contenido text, version bigint, serie bigint)
language sql stable security definer set search_path = ''
as $$
  select r.id, r.contenido, r.version, r.serie
  from public.registros r
  where r.usuario = (select auth.uid()) and r.app = p_app and r.serie > p_desde
  order by r.serie
  limit least(greatest(p_limite, 1), 500);
$$;

-- Guarda cambios: [{ id, contenido, version }]. «version» es la que tenía el dispositivo (0 si es nuevo).
-- Si otro dispositivo se ha adelantado, ese registro no se toca y vuelve con ok = false.
create or replace function public.guardar_registros(p_app text, p_cambios jsonb)
returns table (id text, ok boolean, version bigint)
language plpgsql security definer set search_path = ''
as $$
#variable_conflict use_column
declare
  yo uuid := auth.uid();
  c  record;
  v  bigint;
begin
  if yo is null then raise exception 'sin sesion' using errcode = '42501'; end if;
  if jsonb_typeof(p_cambios) <> 'array' or jsonb_array_length(p_cambios) > 200 then
    raise exception 'demasiados cambios' using errcode = '22023';
  end if;
  -- De uno en uno por persona: así «serie» nunca se salta un cambio que aún se está guardando
  perform pg_advisory_xact_lock(hashtextextended(yo::text, 0));
  if (select count(*) > 30000 or coalesce(sum(length(r.contenido)), 0) > 20000000
      from public.registros r where r.usuario = yo) then
    raise exception 'cuenta llena' using errcode = '53100';
  end if;

  for c in select x.id, x.contenido, x.version from jsonb_to_recordset(p_cambios) as x (id text, contenido text, version bigint) loop
    v := null;
    if c.version = 0 then
      insert into public.registros as r (usuario, app, id, contenido, serie)
      values (yo, p_app, c.id, c.contenido, nextval('public.registros_serie'))
      on conflict do nothing
      returning r.version into v;
    else
      update public.registros r
      set contenido = c.contenido, version = r.version + 1, serie = nextval('public.registros_serie'), cambiado = now()
      where r.usuario = yo and r.app = p_app and r.id = c.id and r.version = c.version
      returning r.version into v;
    end if;
    id := c.id; ok := v is not null; version := v;
    return next;
  end loop;
end $$;

-- Borra la cuenta y, con ella, todos sus registros
create or replace function public.borrar_mi_cuenta()
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'sin sesion' using errcode = '42501'; end if;
  delete from auth.users where id = auth.uid();
end $$;

revoke all on function public.leer_registros(text, bigint, int), public.guardar_registros(text, jsonb), public.borrar_mi_cuenta() from public, anon;
grant execute on function public.leer_registros(text, bigint, int), public.guardar_registros(text, jsonb), public.borrar_mi_cuenta() to authenticated;
