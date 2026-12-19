# Entrega del módulo 05 · Cotización y negociación

Hecho. Pruebas verdes. Hay **una colisión con el módulo 04** que alguien tiene
que resolver antes de aplicar nada: está al final.

## Archivos creados

| Archivo | Líneas | Qué es |
|---|---|---|
| `cotizacion.js` | 283 | Lógica pura: estados, turnos, plazos, validación, diferencias |
| `cotizacion.sql` | 344 | Migración: rondas, mensajes, caducidad, guardas |
| `cotizacion.pgtest.mjs` | 213 | 67 comprobaciones contra Postgres real (PGlite) |
| `cotizacion.test.js` | 196 | 26 pruebas unitarias |
| `CotizacionView.jsx` | 425 | La vista, servida a los dos lados de la mesa |
| `cotizacion.css` | 559 | Estilos, todos prefijados con `.cotizacion` |

## Archivos modificados

- `sqlbundle.mjs` — `cotizacion.sql` al final del orden; "siete" → "ocho".
- `package.json` — `cotizacion.test.js` añadido a `test`; nuevo `test:cotizacion`.

Son dos de los cuatro archivos compartidos. Se tocaron a propósito, como pasada
de integración de este módulo, porque no había ningún otro agente escribiendo en
ellos en ese momento. **Si otro agente los edita también, uno de los dos pierde
su cambio.**

No se tocó `main.jsx` ni `style.css`.

## Lo que se decidió, y por qué

### No se creó una entidad nueva

`requests` ya era la solicitud. Se le añadió el historial encima en lugar de
abrir una tabla `quotes` paralela, que habría dejado el importe en dos sitios.

### La negociación no se ancla en cadena

Es la decisión de fondo. Anclar el ida y vuelta publicaría para siempre hasta
dónde estuvo dispuesto a ceder el colectivo, y eso lo deja en peor posición en la
negociación siguiente. Lo que se ancla sigue siendo el consentimiento del final,
con las hojas `approval` y `author_reply` que ya existían. **No se añadió un
noveno tipo de hoja.** Más prueba no es siempre más justicia.

### Los plazos se cuentan en semanas

Cuatro semanas para el colectivo, dos para el comprador, en `quote_terms_default()`
y en `PLAZOS`, con una prueba que falla si alguien baja el del colectivo por
debajo de tres semanas. Una asamblea se reúne cuando se reúne; un plazo de 48
horas solo consigue que todo caduque sin respuesta y que la culpa parezca de la
comunidad. El comprador ve la fecha límite **al enviar**, no después.

### Aceptar condiciones no es consentir

`accept_round` escribe el alcance en `requests` y deja `agreed_fee` **en null** a
propósito. La firma formal sigue siendo `approve_quote` y después `author_reply`:
dos firmas, dos personas distintas. Un trigger (`quote_fee_match`) obliga a que
el importe firmado sea exactamente el de la ronda aceptada.

Se ató con trigger y no reescribiendo `approve_quote` porque su cuerpo ya se
duplicó una vez entre `anchor.sql` y `acreditacion.sql`, y `comision.sql` dejó
escrito adónde lleva eso. El trigger además vale si mañana se firma desde otro
sitio.

## Un fallo de integridad que había antes y ahora está tapado

`public_payload` —la preimagen de la hoja `license_public`— lee `units` y
`months` de la fila viva de `requests`. Nada impedía cambiarlos después de
emitida la licencia, y hacerlo rompía la prueba de un sello ya publicado sin
que nada avisara.

El trigger `license_terms_frozen` lo impide: con `accepted_at` puesto, `design_id`,
`units` y `months` dejan de poder cambiar. Hay dos pruebas que lo verifican.

No es una función de este módulo; es un agujero que la negociación habría hecho
fácil de pisar y que convenía cerrar aquí.

## Dos trampas de Postgres que aparecieron al probar

**`array_length` de un arreglo vacío devuelve NULL, no 0.** El CHECK
`array_length(supports,1) between 1 and 6` se daba por cumplido y `ARRAY[]::text[]`
entraba: se podía guardar una ronda sin ningún soporte. Está arreglado con
`coalesce(array_length(supports,1),0)`. Es el mismo error de familia que
`not (subquery)` en `ficha_level`: en Postgres, lo vacío no es cero.

**La lógica y la base discrepaban en quién puede cerrar.** `quote_move` dejaba al
colectivo rechazar fuera de turno —correcto: si la asamblea decidió, decidió— pero
`puede()` en JavaScript lo exigía. Se arregló el JavaScript, que era el que estaba
mal, y se añadió una prueba en los dos lados para que no se separen otra vez.

## Verificación

```
node --test cotizacion.test.js     26 de 26
npm run test:cotizacion            TODO OK, 67 comprobaciones
npm test                           74 de 74
npm run test:sql                   exit 0
npm run test:acreditacion          exit 0
npm run test:registro              exit 0
npm run test:comision              exit 0
npm run test:ficha                 exit 0
npm run build                      verde
```

La vista se comprobó aparte con un render de servidor sobre cinco estados
—sin rondas, turno del comprador, dos rondas con los cambios marcados, aceptada
y caducada—, verificando que el estado se anuncia con `role="status"` y que una
cotización caducada no ofrece aceptar ni proponer.

**La migración no se aplicó a ninguna base remota.** Todo corrió en PGlite, en
memoria.

---

# COLISIÓN con el módulo 04 · hay que resolverla antes de aplicar

`niveles.sql` añade a `requests`:

```sql
add column territory_scope text check(territory_scope in ('local','nacional','andino','global'))
```

Y `requests` ya tenía `territory`, texto libre, que este módulo reutiliza con el
vocabulario `('peru','andina','america','mundo')`.

Resultado: **dos columnas de territorio con dos vocabularios distintos** sobre la
misma tabla. Las dos migraciones se aplican sin error —comprobado, las nueve en
orden— pero eso es peor, no mejor: nada falla y nadie se entera de cuál manda.

No lo resuelvo yo porque es una decisión, no un arreglo:

- **Si manda `territory_scope`**, hay que cambiar el vocabulario de
  `quote_rounds.territory`, de `TERMINOS.territorio` y de `ETIQUETAS`, y
  `accept_round` tiene que escribir en esa columna. Son cuatro sitios.
- **Si manda `territory`**, hay que quitar `territory_scope` de `niveles.sql`.

Mi recomendación es la segunda: `territory` ya existía, ya está en el `grant
insert` de `schema.sql` y ya la rellenan las solicitudes que hay. Añadir una
columna al lado de otra que hace lo mismo es la clase de duplicado que a los seis
meses nadie recuerda cuál es el bueno.

Quien lo decida, que lo escriba en un comentario de la migración ganadora.

---

# COLISIÓN RESUELTA · 2026-12-19

Resuelta de acuerdo con las tres sesiones que trabajaban en paralelo. Queda
**una sola columna de territorio** en `public.requests`.

## Quién era quién

La colisión no era con quien yo creía. El reparto real resultó ser:

| Sesión | Encargo | Archivos |
|---|---|---|
| `Md de graphify y contexto [4acfd7]` | 03 · marcas | `marca.*` |
| `Md de graphify en Proyect_amazonia [3bf6ef]` | 04 · niveles | `niveles.*`, `licencia.*`, `LicenciaView.jsx` |
| `Proyecto Shinan ESE Amazonia [2a882c]` | 07 y 08 · paneles | `panelcolectivo.*`, `panelmarca.*` |
| `Proyecto Shinan [5c1fe8]` | 05 · cotización e integración | `cotizacion.*` |

## Qué se decidió

**Gana `requests.territory`**, la columna que ya existía desde `schema.sql`.
`territory_scope` se eliminó de `niveles.sql`.

**Gana el vocabulario de `niveles.sql`**: `local`, `nacional`, `andino`,
`global`. El módulo 05 cedió el suyo (`peru`, `andina`, `america`, `mundo`) y
cambió entero. Dos razones: está estrictamente anidado —`local` ⊂ `nacional` ⊂
`andino` ⊂ `global`—, que es lo que la comparación de alcances necesita, e
incluye `local`, un caso real para estas comunidades que el otro omitía.

**El vocabulario cerrado NO va como `check` sobre `requests.territory`.** Esa
columna es texto libre desde `schema.sql` y la base de pruebas puede tener filas
con texto libre; un `add constraint` valida las filas existentes y la migración
fallaría al aplicarse. El vocabulario se cierra donde se escribe:
`quote_rounds.territory`, que es tabla nueva y no hereda filas, y
`territory_rank`, que es quien compara.

## El fallo que el colapso destapó

`territory_rank()` no tiene `ELSE`, así que devuelve NULL para lo que no
reconoce. Con `territory` admitiendo texto libre heredado, la comparación

```sql
territory_rank(new.territory) > territory_rank(t.territory)
```

daba **NULL, no TRUE**: el `if` no entraba y `needs_assembly` no se marcaba
nunca. Una solicitud que excedía el alcance territorial pasaba como si cupiera,
sin error y sin aviso. Lo contrario de la regla del repo, que dice que lo que
sale del marco se marca, no se rechaza.

Cerrado por arriba, en `check_tier`:

```sql
if new.territory is not null
 and coalesce(public.territory_rank(new.territory)>public.territory_rank(t.territory), true)
 then new.needs_assembly:=true; end if;
```

Lo que no se puede comparar va a la asamblea. Es el mismo fallo de familia que
`not (subquery)` en `ficha_level` y que `array_length` de un arreglo vacío, y
aquí el coste de equivocarse lo paga la comunidad. La sesión del 07/08 llegó a
la misma conclusión por su cuenta, y la del 04 la espejó en `licencia.js`.

## Cambios aplicados

**`niveles.sql`** (siete puntos): el `alter table`, el `grant insert`,
`check_tier()`, `tier_frozen()` y la lista de columnas de su trigger, la
preimagen de la hoja privada `license` y `license_scope()`.

**Módulo 05**: `cotizacion.sql`, `cotizacion.js`, `CotizacionView.jsx`,
`cotizacion.pgtest.mjs` y `cotizacion.test.js`, todos al vocabulario nuevo.

**La prueba de paridad dejó de repetir la lista.** Antes comparaba el
vocabulario contra una lista escrita a mano en los dos archivos. Ahora comprueba
que `territory_rank` sepa ordenar los cuatro valores de `TERMINOS.territorio`
**y** que el orden del arreglo en JavaScript coincida con el rango (1<2<3<4).
Una lista repetida se desincroniza en silencio; una función compartida, no.

**`License.jsx`**: imprimía `r.territory` en prosa, así que con el vocabulario
cerrado habría puesto «nacional» donde antes ponía «Perú». Ahora importa
`TERRITORIOS` de `licencia.js` y traduce. Las solicitudes antiguas con texto
libre se imprimen tal cual, que es lo correcto: es lo que de verdad se autorizó.

## Integración cerrada en la misma pasada

**`sqlbundle.mjs`** — `partes` tenía solo siete archivos más el mío; faltaban
`marca.sql` y `niveles.sql`. Ahora están los diez en orden, con una nota de por
qué `niveles.sql` va antes que `cotizacion.sql`.

**`package.json`** — seis suites pasaban y estaban sueltas. Cableadas:
`catalogo` (23), `obra` (27), `marca` (24), `licencia` (18), `panelcolectivo`
(32), `panelmarca` (42). Más `test:marca` y `test:niveles`.

## Nota para quien venga después

`license_terms_frozen` (cotización) y `tier_frozen` (niveles) son dos triggers
`BEFORE UPDATE` sobre `requests` que congelan campos distintos de la misma
licencia. No chocan. **Si hace falta congelar un campo más, va dentro de uno de
los dos, no como tercer trigger.** Y ojo con el nombre: los triggers de una
tabla corren en orden alfabético, y `coherencia_nivel` se llama así a propósito
para correr antes que `framework_guard`, que cierra con
`within_framework := not needs_assembly`.

## Verificación

```
las diez migraciones en PGlite              aplican limpias
columnas '%territor%' en requests           territory          (una sola)
test:sql · acreditacion · registro ·
comision · ficha · cotizacion               exit 0
marca.pgtest.mjs · niveles.pgtest.mjs       exit 0
npm test                                    240 de 240
npm run build                               verde
```

Nada se aplicó a ninguna base remota. Todo en PGlite, en memoria.

---

# Qué queda abierto · no es código, es diseño

Lo deja planteado la sesión del encargo 04 al cerrar, y conviene que no se
pierda porque es el único punto de la ola que sigue sin decidir.

## El nivel de licencia se puede leer pero no verificar

`niveles.sql` mete el nivel en la preimagen de la hoja **privada** `license`:

```sql
concat_ws('|', r.design_id, fee, r.months, code,
  case when r.tier is null then null
   else concat_ws('|', r.tier, r.units, coalesce(r.territory,''), sell_off_until) end)
```

pero la hoja **pública** `license_public` sigue usando `public_payload(r)`, que
solo lleva `design_id|units|months|accepted_at|expires_at`. Comprobado: el nivel
no está ahí.

Consecuencia: un comprador puede **leer** en la plataforma que su licencia es de
nivel «colección» con alcance andino, y puede verificar que la licencia existe y
cuándo se autorizó, pero **no puede probar el nivel** contra la cadena. Para eso
tendría que confiar en lo que le dice la base de datos, que es justo lo que el
anclaje existe para no tener que hacer.

## Por qué no se arregló aquí

Extenderlo tocaría `public_payload`, `PassportView.jsx` y `anchor.test.js`, y
**mal hecho invalida los sellos ya emitidos**: `anchor.test.js` fija la preimagen
pública como contrato, y hay licencias ancladas con ella. No es un cambio que
se pueda meter al final de una ola.

El camino limpio, si se decide hacerlo, es **una hoja nueva** —`license_tier`,
la novena— con su propia preimagen, en vez de tocar `public_payload`. Añadir un
tipo de hoja es seguro; cambiar una preimagen anclada no lo es. Es la misma
decisión que tomó `comision.sql` con el reglamento y la misma que tomó este
módulo al no anclar la negociación.

La pregunta de fondo no es técnica: **¿necesita el comprador poder probar el
nivel ante un tercero?** Si lo que va a enseñar a su auditoría o a su cliente es
«tengo autorización vigente de esta comunidad», lo que ya hay le basta. Si lo que
tiene que acreditar es «tengo autorización para producir 5.000 unidades en el
mercado andino», entonces no, y hace falta la hoja nueva. Eso lo contesta el
dueño del proyecto, no el código.
