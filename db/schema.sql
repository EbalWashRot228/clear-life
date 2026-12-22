-- База «clear-life».
-- Таблицы лежат в схеме app и наружу не видны. Сайт может только вызвать функции схемы api.
-- Файл можно запускать повторно: существующие данные он не трогает.

create schema if not exists app;
create schema if not exists api;
revoke all on schema app from public;
revoke all on schema api from public;

create table if not exists app.users (
  id         uuid primary key default gen_random_uuid(),
  nick       text not null check (char_length(nick) between 3 and 20),
  nick_key   text not null unique,              -- ник в нижнем регистре: «Дима» и «дима» это один человек
  pass       text not null,                     -- scrypt$N$r$p$соль$хеш
  created_at timestamptz not null default now()
);

create table if not exists app.sessions (
  token_hash text primary key,                  -- sha256 от токена из cookie, сам токен не храним
  user_id    uuid not null references app.users on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index if not exists sessions_user on app.sessions (user_id);

create table if not exists app.docs (
  user_id uuid not null references app.users on delete cascade,
  id      text not null check (id ~ '^(profile|d[0-9]{1,3})$'),
  body    text not null check (octet_length(body) <= 120000),  -- зашифровано на устройстве, прочитать здесь нельзя
  at      bigint not null,                                     -- когда запись изменили, мс
  primary key (user_id, id)
);

create table if not exists app.limits (
  key   text primary key,
  hits  integer not null,
  until timestamptz not null
);

-- Чья это сессия. null, если её нет или она истекла.
create or replace function app.who(p_token text) returns uuid
language sql stable security definer set search_path = '' as $$
  select user_id from app.sessions where token_hash = p_token and expires_at > now()
$$;

create or replace function api.ping() returns text
language sql stable set search_path = '' as $$ select 'ok' $$;

-- Счётчик попыток. true, если лимит ещё не исчерпан.
create or replace function api.hit(p_key text, p_max integer, p_seconds integer) returns boolean
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  insert into app.limits as l (key, hits, until)
  values (p_key, 1, now() + make_interval(secs => p_seconds))
  on conflict (key) do update set
    hits  = case when l.until < now() then 1 else l.hits + 1 end,
    until = case when l.until < now() then excluded.until else l.until end
  returning l.hits into n;
  if random() < 0.02 then delete from app.limits where until < now(); end if;
  return n <= p_max;
end $$;

create or replace function api.register(p_nick text, p_key text, p_pass text, p_token text, p_days integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid;
begin
  insert into app.users (nick, nick_key, pass) values (p_nick, p_key, p_pass)
  on conflict (nick_key) do nothing returning id into u;
  if u is null then return jsonb_build_object('error', 'taken'); end if;
  insert into app.sessions (token_hash, user_id, expires_at) values (p_token, u, now() + make_interval(days => p_days));
  return jsonb_build_object('nick', p_nick);
end $$;

create or replace function api.account(p_key text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', id, 'nick', nick, 'pass', pass) from app.users where nick_key = p_key
$$;

create or replace function api.open_session(p_user uuid, p_token text, p_days integer) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  delete from app.sessions where user_id = p_user and (expires_at < now() or token_hash in (
    select token_hash from app.sessions where user_id = p_user order by created_at desc offset 9));
  insert into app.sessions (token_hash, user_id, expires_at) values (p_token, p_user, now() + make_interval(days => p_days));
  return true;
end $$;

create or replace function api.close_session(p_token text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  delete from app.sessions where token_hash = p_token;
  return true;
end $$;

create or replace function api.get_docs(p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare u uuid := app.who(p_token);
begin
  if u is null then return null; end if;
  return (select jsonb_build_object('nick', x.nick, 'docs', coalesce(
    (select jsonb_agg(jsonb_build_object('id', d.id, 'body', d.body, 'at', d.at)) from app.docs d where d.user_id = u), '[]'::jsonb))
    from app.users x where x.id = u);
end $$;

-- Сохраняет пачку записей. Более старая версия новую не перезаписывает.
create or replace function api.put_docs(p_token text, p_docs jsonb, p_del text[]) returns boolean
language plpgsql security definer set search_path = '' as $$
declare u uuid := app.who(p_token);
begin
  if u is null then return null; end if;
  delete from app.docs where user_id = u and id = any (p_del);
  insert into app.docs as t (user_id, id, body, at)
  select u, d ->> 'id', d ->> 'body', (d ->> 'at')::bigint from jsonb_array_elements(p_docs) d
  on conflict (user_id, id) do update set body = excluded.body, at = excluded.at where excluded.at > t.at;
  if (select coalesce(sum(octet_length(body)), 0) from app.docs where user_id = u) > 4000000 then
    raise exception 'diary is full' using errcode = '54000';
  end if;
  return true;
end $$;

create or replace function api.drop_account(p_token text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare u uuid := app.who(p_token);
begin
  if u is null then return null; end if;
  delete from app.users where id = u;           -- сессии и записи удаляются следом
  return true;
end $$;

-- Функции доступны только роли сайта, её создаёт db/role.sql.
revoke execute on all functions in schema api from public;
revoke execute on all functions in schema app from public;
