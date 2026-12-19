# Demo de anclaje · guia de ejecucion

Recorrido completo para mostrar una licencia real emitida en la app y su sello
verde **ANCLADO EN CADENA**. El anclaje ya quedo probado de punta a punta contra
Base Sepolia; lo que falta aqui es pasar una licencia por el flujo de
consentimiento colectivo en lugar de hojas sinteticas.

Las **muestras** (`sample`) no se anclan a proposito: no representan
consentimiento real. Por eso la demo exige el flujo completo y **tres cuentas
distintas**. La base lo impone, no la interfaz:

- `two_keys` rechaza que el comprador sea autor o representante (`separate_buyer`).
- `approve_quote` exige `representante <> autor`.
- `author_reply` exige `autor <> representante`.

## 0 · Apuntar la app al proyecto de prueba

La app no arranca sin saber a que base apunta: si faltan las variables
muestra una pantalla diciendo cuales. Antes caia al proyecto de produccion
por omision, y un despliegue mal configurado escribia en los datos reales
sin avisar. Para la demo:

```sh
cp .env.example .env.local
```

y rellenar con los datos de **Supabase > Project Settings > API Keys** del
proyecto de pruebas:

```
VITE_SUPABASE_URL=https://bdkzkvnufwfjalndbjdt.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

`.env.local` esta en `.gitignore`. No hace falta tocar codigo ni desplegar la
funcion `register`: las cuentas se crean a mano en el paso 1.

```sh
npm run dev
```

## 1 · Crear las tres cuentas

En **Supabase > Authentication > Users > Add user**, con *Auto Confirm User*
activado:

| Cuenta | Correo sugerido | Rol en la app |
| --- | --- | --- |
| REP | `rep@example.com` | Representante |
| ART | `art@example.com` | Artesano |
| EMP | `emp@example.com` | Empresa |

Cada cuenta elige su rol dentro de la app en **Mi cuenta > Guardar perfil**. No
se crean desde el formulario de registro.

## 2 · REP crea el colectivo

1. Entrar como REP y poner el rol **Representante**.
2. **Crear comunidad**, modalidad **Demostración · Activación inmediata**.
3. La base genera un nombre tipo `Demo · Taller del río · 1a2b3c4d`.
   Copiarlo entero, con los espacios y los puntos: ART lo necesita exacto.

La modalidad demo inserta a REP como delegado en el acto. La modalidad *Real*
queda pendiente de validacion manual y no sirve para la demo.

## 3 · ART entra al colectivo y publica una obra

1. Entrar como ART, rol **Artesano**, y solicitar ingreso con el nombre exacto.
2. Como REP, aprobar la solicitud en **Integrantes y solicitudes**.
3. Como ART, crear la obra en el estudio (material ficticio) y enviarla al
   colectivo con **Autorización colectiva**.
4. Como REP, aprobar la obra. Queda en `approved` y aparece en el catalogo.

La foto no necesita ningun bucket de Storage: viaja como JPEG en base64 dentro
de la propia columna `designs.photo`. El editor reconvierte a JPEG cualquier
imagen que elijas, asi que el formato de origen da igual.

`communities.direct` viene en `false`, asi que la obra no se auto-aprueba. Para
saltarse este paso en demos repetidas, REP puede activar la politica de
publicacion directa del colectivo.

## 3b · REP revisa la propuesta con la ficha PDF

Desde el 19/12 el consejo ya no es un cuadro emergente: al entrar como REP la
pagina entera es el panel, por secciones (propuestas de las disenadoras, usos
comerciales, colectivo, reglas, obras publicadas).

1. En **Propuestas de las disenadoras** pulsar **Revisar propuesta** (o abrir
   `/?revision=<id del diseno>`). Se abre a pantalla completa con la ficha PDF
   generada en el navegador (sin dependencias ni Storage) y los datos de la obra.
2. Decidir: **Autorizar**, **Dejar en observacion** (pide una nota de hasta 600
   caracteres) o **Rechazar**. Cada boton pide confirmacion.
3. La decision la graba `review_design(target_id, verdict, note)`:
   `approved` y `rejected` pasan por `decide()` como siempre; `observed` solo
   escribe `designs.review_state / review_note / reviewed_at` y la obra sigue
   en `pending`, asi que REP puede volver a decidir mas tarde.
4. ART ve la nota del consejo en su estudio y en **Obras en tu cuenta**, y
   puede abrir la misma ficha PDF.

Para que las propuestas lleguen al consejo, `communities.direct` debe estar en
`false`; con publicacion directa la obra se aprueba sola y no hay nada que
revisar. En la base de pruebas quedaron sembradas tres propuestas de ART
(`Kene de agua alta`, `Sendero de la boa`, `Ojos del bosque`, esta ultima en
observacion) para mostrar el flujo sin tener que crear obras.

## 4 · EMP cotiza

Entrar como EMP, rol **Empresa**, abrir la obra en el catalogo y **Cotizar
diseño**. El sector debe ser **Moda y textiles**: una politica restrictiva
(`textile_requests_only`) rechaza cualquier otro.

## 5 · Doble firma

1. REP ve la solicitud y acuerda el importe. Esto firma como representante y
   graba la hoja `approval`.
2. ART ve la oferta y la acepta. Esto firma como autor, graba la hoja
   `author_reply` y pasa la solicitud a `approved`.

Si falta cualquiera de las dos firmas, el paso siguiente falla con
`two_keys_required`. Ese es el invariante central del proyecto.

## 6 · EMP simula el pago

En la pantalla de licencias, simular el pago. En esa misma transaccion
`simulate_checkout` emite el codigo y graba **dos hojas**:

- `license` — incluye el importe. La verifican comprador y colectivo.
- `license_public` — sin importe. La verifica cualquiera.

Sin hoja no hay licencia: se graban en la misma transaccion que el codigo.

## 7 · Anclar

```powershell
$h = @{ "Authorization" = "Bearer <ANCHOR_INVOKE_SECRET>"; "Content-Type" = "application/json" }
Invoke-WebRequest -Uri "https://<REF>.supabase.co/functions/v1/anchor" -Method POST -Headers $h -Body "{}" -UseBasicParsing
```

Respuesta esperada:

```json
{"anchored":2,"root":"...","tx":"0x..."}
```

`anchored` cuenta hojas, no licencias: una licencia aporta dos. Una segunda
llamada debe devolver `{"anchored":0}`.

En produccion esto lo hace `anchor-cron.sql` a las 05:00. Programarlo solo
despues de confirmar una corrida manual.

## 8 · Verificar

Abrir `/?licencia=<codigo>`. Debe aparecer el sello verde **ANCLADO EN CADENA**
con enlace a Basescan.

El sello compara la preimagen que devuelve el servidor contra la que la pagina
reconstruye en pantalla.

Para ver el caso rojo **LOS DATOS NO COINCIDEN CON LO ANCLADO**, no sirve
interceptar la respuesta desde el inspector: la pagina lee el codigo de la URL
una sola vez al cargar el modulo (main.jsx), asi que navegar dentro de la SPA no
vuelve a pedir los datos. Hay que alterar el dato en origen, que ademas es el
ataque real que esto detecta. En el SQL Editor:

```sql
update public.requests set units = 5000
 where simulated_code = '<codigo de la licencia>';
```

Recargar la pagina: el sello se pone rojo. Para dejarlo como estaba:

```sql
update public.requests set units = 250
 where simulated_code = '<codigo de la licencia>';
```

Cambiar `units` no dispara ningun trigger (`two_keys` y `sector_review` solo
escuchan `status`) ni vuelve a grabar hojas, asi que la alteracion es limpia y
reversible. Ese contraste es la parte que conviene mostrar: prueba que el sello
verifica datos y no se limita a dibujarse.

Estados posibles:

| Estado | Significado |
| --- | --- |
| verde · ANCLADO EN CADENA | la raiz esta en la cadena y los datos cuadran |
| rojo · LOS DATOS NO COINCIDEN | hay raiz, pero lo mostrado no corresponde |
| sin sello | la hoja existe y aun no entra en una raiz anclada |

## Resultado de la corrida del 18/12/2026

El recorrido se ejecuto entero contra el proyecto de prueba
`bdkzkvnufwfjalndbjdt` y quedo verificado en cadena.

| Elemento | Valor |
| --- | --- |
| Colectivo | `Demo · Taller del rio · 5d89a452` |
| Obra | `Cauce de la quebrada` · `ec987bd0-182a-4e66-b3c4-ea1c194a8ded` |
| Licencia | `3798fcc9-edb5-468e-88cd-5e292e0edbca` · S/ 4800 · 250 prendas · 12 meses |
| Hojas ancladas | 4 (`approval`, `author_reply`, `license`, `license_public`) |
| Raiz | `6b8bb5a29417f6cc2c2b82a16bd58419ca1dca4af6d26b0e490ce461eba2aee9` |
| Transaccion | `0x4fe60fcac805c42b90f809423f012deb58b73a6486993d37e5d3a7464abe3389` |
| Bloque | 73446186, Base Sepolia |
| Costo | 0.00000013368 ETH |

La calldata de la transaccion es exactamente la raiz, byte por byte. El
verificador del navegador (`verify.js`), corrido contra esa raiz, devolvio `ok`
con los 250 reales y `no-cuadra` tanto con 5000 prendas como con 24 meses.

Las dos firmas se anclan ademas de la licencia: por eso son cuatro hojas y no
dos. Queda constancia de quien aprobo y cuando, no solo del resultado.

## Limpieza

Antes de la demo, borrar las hojas sinteticas de prueba
(`prueba-de-anclaje-1/2/3`, insertadas dos veces) para que el recorrido quede
limpio.

## Que prueba y que no

El anclaje demuestra que **un registro existia y no fue alterado** desde la
fecha de la transaccion. No protege los diseños, no otorga validez legal y no
verifica que el consentimiento haya sido informado. La propia interfaz lo
rotula: **SIMULACIÓN · SIN VALIDEZ LEGAL**. Vale la pena decirlo en voz alta
durante la demo, porque es exactamente lo que el publico tiende a sobreentender.

Detalle tecnico del esquema Merkle: [ANCLAJE.md](ANCLAJE.md).
