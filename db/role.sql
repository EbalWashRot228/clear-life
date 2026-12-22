-- Роль сайта. Её имя должно совпадать с id проекта на Vercel (Settings → General → Project ID).
-- Vercel подписывает каждому запросу короткий токен с этим id, Neon Data API проверяет подпись
-- и включает роль с таким именем. Поэтому пароля от базы у сайта нет.
--
-- Замени prj_XXXX на свой id и запусти после schema.sql и включения Data API.

create role "prj_XXXX" nologin;
grant usage on schema api to "prj_XXXX";
grant execute on all functions in schema api to "prj_XXXX";
grant "prj_XXXX" to authenticator;
