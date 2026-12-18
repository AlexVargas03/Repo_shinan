# Anclaje de consentimiento

Publica en una cadena publica la prueba de que una licencia y sus
autorizaciones existieron, sin exponer datos personales ni perder la
capacidad de borrarlos.

Postgres sigue siendo la fuente de verdad. La cadena actua de notario: solo
recibe raices de Merkle de 32 bytes. Una raiz no revela que hay debajo, y
borrar una fila en Postgres no exige borrar nada en cadena, porque el ancla
unicamente prueba que *algo* existia en ese momento.

## Que se ancla

Cada solicitud produce cuatro hojas en el mismo arbol: la aprobacion del
colectivo, la respuesta de la persona autora (tanto el si como el no), y las
dos de la licencia emitida:

| Hoja | Preimagen | Quien puede verificarla |
| --- | --- | --- |
| `license` | `diseno \| importe \| meses \| codigo` | Comprador y colectivo, que conocen el importe |
| `license_public` | `diseno \| prendas \| meses \| inicio \| fin` | Cualquiera, desde `/?licencia=<codigo>` |

El importe queda comprometido en cadena sin hacerse publico. Las muestras
`demo0` a `demo5` no se anclan: no representan consentimiento real.

## Orden de despliegue

1. **Base de prueba, nunca produccion.** Aplicar `schema.sql`, `community.sql`
   y despues `anchor.sql`.

   `anchor.sql` termina con un bloque que compara `leaf_hash()` contra un
   vector fijo generado por `anchor.js`. Si Postgres produce otro hash, la
   migracion aborta. **No sigas si eso ocurre**: las pruebas que emita el
   servidor no verificarian en el navegador, y una prueba que no verifica es
   peor que ninguna.

2. **Extensiones.** En Database -> Extensions habilitar `pg_cron`, `pg_net` y
   `pgcrypto`. `pg_net` no viene activo por defecto.

3. **Wallet.** Crear una cuenta nueva, exclusiva para esto. No reutilizar una
   que tenga fondos o que firme otra cosa: su unica capacidad debe ser
   publicar raices. Fondearla con el minimo necesario.

4. **Secretos de la funcion.** En Edge Functions -> anchor -> Secrets:

   | Nombre | Valor |
   | --- | --- |
   | `ANCHOR_PRIVATE_KEY` | Clave privada de esa cuenta, con prefijo `0x` |
   | `ANCHOR_RPC_URL` | Endpoint RPC de la red |
   | `ANCHOR_CHAIN_ID` | `84532` para Base Sepolia, `8453` para Base |
   | `ANCHOR_INVOKE_SECRET` | Cadena al azar que elegis vos. Es la que autoriza a invocar la funcion |

   `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY` ya los inyecta Supabase.

   La clave privada no va al repositorio, ni a `.env`, ni a un mensaje de
   chat. Si alguna vez se expuso, rotarla antes de seguir.

5. **Desplegar.** Con --no-verify-jwt, porque el bearer no es un JWT y la
   funcion hace su propia comprobacion contra ANCHOR_INVOKE_SECRET:

   ```
   npx supabase functions deploy anchor --remote=<ref> --no-verify-jwt --yes
   ```

6. **Probar a mano antes de programar nada.** Emitir una licencia de prueba e
   invocar la funcion con la service role key. Debe responder
   `{"anchored":N,"root":"...","tx":"0x..."}`. Abrir `/?licencia=<codigo>` y
   confirmar que el sello dice **ANCLADO EN CADENA**.

7. **Programar.** Aplicar `anchor-cron.sql` tras crear los secretos del Vault
   que indica el propio archivo.

Empezar en Base Sepolia, cuyo gas sale de un faucet y no cuesta nada. Pasar a
Base solo cuando el circuito completo funcione.

## Costo

Una transaccion diaria, independientemente de cuantas licencias haya ese dia:
el arbol agrupa todas las hojas pendientes en una sola raiz. En una L2 son
centimos por transaccion.

## Estados del sello

| Estado | Significado |
| --- | --- |
| Pendiente de anclaje | La hoja existe pero su raiz aun no se publico |
| Comprobando | Verificacion en curso en el navegador |
| **Anclado en cadena** | La prueba verifica y los datos en pantalla coinciden con la preimagen |
| Los datos no coinciden | La prueba no verifica, o el servidor declaro una preimagen distinta de lo mostrado |
| Anclaje incompleto | Falta la transaccion o la prueba esta malformada |

Solo **Anclado en cadena** afirma algo. El resto es ausencia de prueba, y la
pagina lo dice sin disfrazarlo.

## Limites

El anclaje prueba que un registro existio en un momento dado y que no se
altero despues. No prueba que el consentimiento fuera informado, que quien
firmo tuviera mandato del colectivo, ni que el pago ocurriera. Esas siguen
siendo verificaciones humanas, y ninguna cadena las sustituye.

El plan gratuito de Supabase pausa el proyecto tras una semana sin actividad
y con el proyecto pausado `pg_cron` no corre, asi que los anclajes dejan de
ocurrir en silencio. Para sostener prueba frente a terceros hace falta plan
pago o un disparador externo.
