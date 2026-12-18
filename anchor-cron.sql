-- Programacion del anclaje. Aplicar despues de anchor.sql y de desplegar la
-- funcion anchor. Requiere pg_cron y pg_net habilitados en
-- Database -> Extensions, y Vault para no dejar la clave en claro.

create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

-- Los secretos van al Vault, no al comando del cron: la tabla cron.job es
-- legible y guardaria la service_role_key en texto plano para siempre.
-- Ejecutar una sola vez, sustituyendo los valores, y no versionar el
-- resultado:
--
--   select vault.create_secret('https://<proyecto>.supabase.co/functions/v1/anchor','anchor_url');
--   select vault.create_secret('<service_role_key>','anchor_key');

select cron.schedule('anclar-consentimiento','0 5 * * *',$cron$
 select net.http_post(
  url := (select decrypted_secret from vault.decrypted_secrets where name='anchor_url'),
  headers := jsonb_build_object(
   'Authorization','Bearer '||(select decrypted_secret from vault.decrypted_secrets where name='anchor_key'),
   'Content-Type','application/json'),
  body := '{}'::jsonb,
  timeout_milliseconds := 60000);
$cron$);

-- Comprobaciones utiles:
--   select id,created,status_code,content from net._http_response order by id desc limit 5;
--   select * from cron.job;
--   select * from cron.job_run_details order by start_time desc limit 10;
--   select count(*) from public.consent_leaves where anchor_id is null;  -- pendientes
--   select id,encode(root,'hex'),tx_hash,mined_at from public.anchors order by id desc limit 5;
--
-- Quitar la programacion:
--   select cron.unschedule('anclar-consentimiento');
