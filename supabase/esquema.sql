-- =====================================================================================================
--  Pares de color · nube con Supabase
--  Pega TODO este archivo en Supabase → SQL Editor → New query → Run (se puede ejecutar más de una vez).
--
--  Qué crea:
--   · jugadores  → un registro por nombre: contraseña (guardada con bcrypt, nunca en claro), nivel máximo,
--                  niveles totales, puntaje máximo y récords por modo/dificultad.
--   · sesiones   → una sesión por dispositivo (solo se guarda el hash del token).
--   · funciones  → registrar, entrar, sincronizar, cerrar_sesion, clasificacion y clasificacion_modo.
--  Las tablas NO se pueden leer ni escribir directamente con la clave pública: todo pasa por las funciones.
--  No usa Supabase Auth, así que no hace falta tocar ningún ajuste de correo.
-- =====================================================================================================

create extension if not exists pgcrypto with schema extensions;

create table if not exists public.jugadores (
  id              uuid primary key default gen_random_uuid(),
  nombre          text not null,
  nombre_norm     text not null unique,            -- nombre en minúsculas: «Ana» y «ana» son el mismo
  clave           text not null,                   -- hash bcrypt
  niv             integer not null default 0,      -- nivel máximo alcanzado
  tot             integer not null default 0,      -- niveles pasados en total
  pts             bigint  not null default 0,      -- puntaje máximo
  records         jsonb   not null default '{}'::jsonb,   -- {"clasico:facil": 1200, "reaccion:normal": 900, ...}
  intentos        integer not null default 0,      -- contraseñas falladas seguidas
  bloqueado_hasta timestamptz,
  creado          timestamptz not null default now(),
  actualizado     timestamptz not null default now()
);

create table if not exists public.sesiones (
  token_hash  text primary key,                    -- sha256 del token que guarda el dispositivo
  jugador_id  uuid not null references public.jugadores(id) on delete cascade,
  creado      timestamptz not null default now()
);

alter table public.jugadores enable row level security;
alter table public.sesiones  enable row level security;
-- Sin políticas = nadie accede directamente con la clave pública.
revoke all on public.jugadores from anon, authenticated;
revoke all on public.sesiones  from anon, authenticated;

-- ---------- utilidades internas ----------
create or replace function public.limpiar_records(p jsonb) returns jsonb
language sql immutable set search_path = public as $$
  select coalesce(jsonb_object_agg(t.k, least(greatest(t.v::numeric, 0), 1000000000000)), '{}'::jsonb)
  from (
    select key as k, value as v
    from jsonb_each(case when jsonb_typeof(p) = 'object' then p else '{}'::jsonb end)
    where key ~ '^[a-z]{1,12}:[a-z]{1,12}$' and jsonb_typeof(value) = 'number'
    limit 200   -- 6 modos x 3 dificultades x 3 datos (puntaje, su nivel y récord de nivel) ya son 54
  ) t
$$;

create or replace function public.mezclar_records(a jsonb, b jsonb) returns jsonb
language sql immutable set search_path = public as $$
  select coalesce(jsonb_object_agg(y.k, y.m), '{}'::jsonb)
  from (
    select x.k, max(x.v) as m
    from (
      select key as k, value::numeric as v from jsonb_each(coalesce(a, '{}'::jsonb))
      union all
      select key, value::numeric from jsonb_each(coalesce(b, '{}'::jsonb))
    ) x
    group by x.k
  ) y
$$;

-- ---------- crear cuenta ----------
create or replace function public.registrar(
  p_nombre text, p_clave text,
  p_niv integer default 0, p_tot integer default 0, p_pts bigint default 0, p_records jsonb default '{}'::jsonb
) returns json
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_nombre text; v_norm text; v_id uuid; v_token text; j public.jugadores%rowtype;
begin
  v_nombre := btrim(regexp_replace(coalesce(p_nombre, ''), '\s+', ' ', 'g'));
  if v_nombre !~ '^[[:alnum:] _.-]{3,16}$' then return json_build_object('error', 'nombre_invalido'); end if;
  if p_clave is null or length(p_clave) < 6 or length(p_clave) > 72 then return json_build_object('error', 'clave_invalida'); end if;
  v_norm := lower(v_nombre);
  if exists (select 1 from public.jugadores where nombre_norm = v_norm) then return json_build_object('error', 'nombre_en_uso'); end if;
  begin
    insert into public.jugadores (nombre, nombre_norm, clave, niv, tot, pts, records)
    values (
      v_nombre, v_norm, crypt(p_clave, gen_salt('bf', 10)),
      least(greatest(coalesce(p_niv, 0), 0), 100000),
      least(greatest(coalesce(p_tot, 0), 0), 10000000),
      least(greatest(coalesce(p_pts, 0), 0), 1000000000000),
      public.limpiar_records(p_records)
    ) returning * into j;
  exception when unique_violation then
    return json_build_object('error', 'nombre_en_uso');
  end;
  v_token := encode(gen_random_bytes(32), 'hex');
  insert into public.sesiones (token_hash, jugador_id) values (encode(digest(v_token, 'sha256'), 'hex'), j.id);
  return json_build_object('token', v_token, 'nombre', j.nombre, 'niv', j.niv, 'tot', j.tot, 'pts', j.pts, 'records', j.records);
end $$;

-- ---------- entrar con nombre y contraseña (5 fallos seguidos = 15 minutos bloqueado) ----------
create or replace function public.entrar(p_nombre text, p_clave text) returns json
language plpgsql security definer set search_path = public, extensions as $$
declare
  j public.jugadores%rowtype; v_token text; v_norm text;
begin
  v_norm := lower(btrim(regexp_replace(coalesce(p_nombre, ''), '\s+', ' ', 'g')));
  select * into j from public.jugadores where nombre_norm = v_norm for update;
  if not found then
    perform crypt(coalesce(p_clave, ''), gen_salt('bf', 10));          -- mismo tiempo de respuesta que una cuenta real
    return json_build_object('error', 'datos_incorrectos');
  end if;
  if j.bloqueado_hasta is not null and j.bloqueado_hasta > now() then return json_build_object('error', 'bloqueado'); end if;
  if j.clave = crypt(coalesce(p_clave, ''), j.clave) then
    update public.jugadores set intentos = 0, bloqueado_hasta = null where id = j.id;
    v_token := encode(gen_random_bytes(32), 'hex');
    insert into public.sesiones (token_hash, jugador_id) values (encode(digest(v_token, 'sha256'), 'hex'), j.id);
    return json_build_object('token', v_token, 'nombre', j.nombre, 'niv', j.niv, 'tot', j.tot, 'pts', j.pts, 'records', j.records);
  end if;
  update public.jugadores
     set bloqueado_hasta = case when intentos + 1 >= 5 then now() + interval '15 minutes' else null end,
         intentos        = case when intentos + 1 >= 5 then 0 else intentos + 1 end
   where id = j.id;
  return json_build_object('error', 'datos_incorrectos');
end $$;

-- ---------- guardar progreso (solo sube: nunca baja un valor ya guardado) ----------
create or replace function public.sincronizar(
  p_token text, p_niv integer, p_tot integer, p_pts bigint, p_records jsonb default '{}'::jsonb
) returns json
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_id uuid; j public.jugadores%rowtype;
begin
  select s.jugador_id into v_id from public.sesiones s
   where s.token_hash = encode(digest(coalesce(p_token, ''), 'sha256'), 'hex') and s.creado > now() - interval '180 days';
  if v_id is null then return json_build_object('error', 'sesion'); end if;
  update public.jugadores set
    niv = greatest(niv, least(greatest(coalesce(p_niv, 0), 0), 100000)),
    tot = greatest(tot, least(greatest(coalesce(p_tot, 0), 0), 10000000)),
    pts = greatest(pts, least(greatest(coalesce(p_pts, 0), 0), 1000000000000)),
    records = public.mezclar_records(records, public.limpiar_records(p_records)),
    actualizado = now()
  where id = v_id returning * into j;
  return json_build_object('nombre', j.nombre, 'niv', j.niv, 'tot', j.tot, 'pts', j.pts, 'records', j.records);
end $$;

create or replace function public.cerrar_sesion(p_token text) returns json
language plpgsql security definer set search_path = public, extensions as $$
begin
  delete from public.sesiones where token_hash = encode(digest(coalesce(p_token, ''), 'sha256'), 'hex');
  return json_build_object('ok', true);
end $$;

-- ---------- tabla de clasificación (pública, para cuando la hagas) ----------
create or replace function public.clasificacion(p_limite integer default 50) returns json
language sql security definer set search_path = public as $$
  select coalesce(json_agg(t), '[]'::json)
  from (
    select nombre, niv, tot, pts from public.jugadores
    order by pts desc, niv desc, tot desc
    limit least(greatest(coalesce(p_limite, 50), 1), 200)
  ) t
$$;

-- ---------- clasificación por modo y dificultad (p_clave = 'clasico:facil', 'reaccion:normal', ...) ----------
create or replace function public.clasificacion_modo(p_clave text, p_limite integer default 50) returns json
language sql security definer set search_path = public as $$
  select coalesce(json_agg(t), '[]'::json)
  from (
    -- niv: nivel del récord. 'n'||clave guarda puntos*100000+nivel; solo vale si corresponde a ese puntaje.
    select nombre, (records ->> p_clave)::numeric as pts,
      case when floor((records ->> ('n' || p_clave))::numeric / 100000) = (records ->> p_clave)::numeric
           then mod((records ->> ('n' || p_clave))::numeric, 100000) end as niv
    from public.jugadores
    where p_clave ~ '^[a-z]{1,12}:[a-z]{1,12}$' and coalesce((records ->> p_clave)::numeric, 0) > 0
    order by (records ->> p_clave)::numeric desc, actualizado asc
    limit least(greatest(coalesce(p_limite, 50), 1), 200)
  ) t
$$;

-- ---------- permisos: solo las funciones públicas son llamables con la clave pública ----------
revoke all on function public.limpiar_records(jsonb) from public, anon, authenticated;
revoke all on function public.mezclar_records(jsonb, jsonb) from public, anon, authenticated;
revoke all on function public.registrar(text, text, integer, integer, bigint, jsonb) from public;
revoke all on function public.entrar(text, text) from public;
revoke all on function public.sincronizar(text, integer, integer, bigint, jsonb) from public;
revoke all on function public.cerrar_sesion(text) from public;
revoke all on function public.clasificacion(integer) from public;
revoke all on function public.clasificacion_modo(text, integer) from public;
grant execute on function public.registrar(text, text, integer, integer, bigint, jsonb) to anon, authenticated;
grant execute on function public.entrar(text, text) to anon, authenticated;
grant execute on function public.sincronizar(text, integer, integer, bigint, jsonb) to anon, authenticated;
grant execute on function public.cerrar_sesion(text) to anon, authenticated;
grant execute on function public.clasificacion(integer) to anon, authenticated;
grant execute on function public.clasificacion_modo(text, integer) to anon, authenticated;

-- ---------- reto diario: un tiempo por jugador y día (el primero que llega es el que vale) ----------
create table if not exists public.retos (
  fecha       date not null,
  jugador_id  uuid not null references public.jugadores(id) on delete cascade,
  ms          integer not null,
  creado      timestamptz not null default now(),
  primary key (fecha, jugador_id)
);
alter table public.retos enable row level security;
revoke all on public.retos from anon, authenticated;

create or replace function public.reto_guardar(p_token text, p_fecha date, p_ms integer) returns json
language plpgsql security definer set search_path = public, extensions as $$
declare v_id uuid;
begin
  select s.jugador_id into v_id from public.sesiones s
   where s.token_hash = encode(digest(coalesce(p_token, ''), 'sha256'), 'hex') and s.creado > now() - interval '180 days';
  if v_id is null then return json_build_object('error', 'sesion'); end if;
  -- la fecha es la del teléfono: se admite un día de diferencia por los husos horarios
  if p_fecha is null or p_ms is null or abs(p_fecha - (now() at time zone 'utc')::date) > 1 or p_ms < 8000 or p_ms > 200000 then
    return json_build_object('error', 'datos');
  end if;
  insert into public.retos (fecha, jugador_id, ms) values (p_fecha, v_id, p_ms) on conflict do nothing;
  return json_build_object('ok', true);
end $$;

create or replace function public.reto_tabla(p_fecha date, p_limite integer default 20) returns json
language sql security definer set search_path = public as $$
  select coalesce(json_agg(t), '[]'::json)
  from (
    select j.nombre, r.ms from public.retos r join public.jugadores j on j.id = r.jugador_id
    where r.fecha = p_fecha
    order by r.ms asc, r.creado asc
    limit least(greatest(coalesce(p_limite, 20), 1), 100)
  ) t
$$;

revoke all on function public.reto_guardar(text, date, integer) from public;
revoke all on function public.reto_tabla(date, integer) from public;
grant execute on function public.reto_guardar(text, date, integer) to anon, authenticated;
grant execute on function public.reto_tabla(date, integer) to anon, authenticated;

-- ---------- monedas y diamantes por cuenta ----------
alter table public.jugadores add column if not exists monedas bigint not null default 0;
alter table public.jugadores add column if not exists diamantes bigint not null default 0;
alter table public.sesiones  add column if not exists ultima_op text;

-- p_c y p_g son la diferencia desde la última vez (negativa si se gastó). p_primera: primera vez de ese teléfono
-- con la cuenta; entonces p_c/p_g son su saldo y se queda el mayor. p_op evita sumar dos veces un reintento.
create or replace function public.sincronizar_monedero(p_token text, p_op text, p_primera boolean, p_c bigint, p_g bigint) returns json
language plpgsql security definer set search_path = public, extensions as $$
declare
  s public.sesiones%rowtype; j public.jugadores%rowtype;
  tope constant bigint := 1000000000;
  c bigint := least(greatest(coalesce(p_c, 0), -tope), tope);
  g bigint := least(greatest(coalesce(p_g, 0), -tope), tope);
begin
  select * into s from public.sesiones
   where token_hash = encode(digest(coalesce(p_token, ''), 'sha256'), 'hex') and creado > now() - interval '180 days' for update;
  if not found then return json_build_object('error', 'sesion'); end if;
  select * into j from public.jugadores where id = s.jugador_id for update;
  if s.ultima_op is distinct from left(coalesce(p_op, ''), 40) then
    update public.jugadores set
      monedas   = case when p_primera then greatest(monedas, c)   else greatest(monedas + c, 0) end,
      diamantes = case when p_primera then greatest(diamantes, g) else greatest(diamantes + g, 0) end,
      actualizado = actualizado
    where id = j.id returning * into j;
    update public.sesiones set ultima_op = left(coalesce(p_op, ''), 40) where token_hash = s.token_hash;
  end if;
  return json_build_object('monedas', j.monedas, 'diamantes', j.diamantes);
end $$;

revoke all on function public.sincronizar_monedero(text, text, boolean, bigint, bigint) from public;
grant execute on function public.sincronizar_monedero(text, text, boolean, bigint, bigint) to anon, authenticated;

-- ---------- mascota, estadísticas y fantasmas por cuenta ----------
-- Una parte por teléfono ({"<id>": {stats, fantasmas}}): cada uno reemplaza solo la suya, así repetir un envío no suma dos veces.
alter table public.jugadores add column if not exists progreso jsonb not null default '{}'::jsonb;

create or replace function public.sincronizar_progreso(p_token text, p_disp text, p_datos jsonb) returns json
language plpgsql security definer set search_path = public, extensions as $$
declare v_id uuid; v_todo jsonb;
begin
  select s.jugador_id into v_id from public.sesiones s
   where s.token_hash = encode(digest(coalesce(p_token, ''), 'sha256'), 'hex') and s.creado > now() - interval '180 days';
  if v_id is null then return json_build_object('error', 'sesion'); end if;
  select progreso into v_todo from public.jugadores where id = v_id for update;
  if coalesce(p_disp, '') ~ '^[a-z0-9]{6,24}$' and jsonb_typeof(p_datos) = 'object' and octet_length(p_datos::text) < 150000
     and (v_todo ? p_disp or (select count(*) from jsonb_object_keys(v_todo)) < 20) then
    v_todo := jsonb_set(v_todo, array[p_disp], p_datos);
    update public.jugadores set progreso = v_todo where id = v_id;
  end if;
  return json_build_object('progreso', v_todo);
end $$;

revoke all on function public.sincronizar_progreso(text, text, jsonb) from public;
grant execute on function public.sincronizar_progreso(text, text, jsonb) to anon, authenticated;
