# Encargo 03 · Registro y verificación de marcas

**Ola A · se puede empezar ya · no depende de nadie · incluye migración**

## Objetivo

Del lado de la comunidad, SHINAN ya pide un expediente serio: seis secciones,
tres niveles, firmas. Del lado del comprador no pide nada. Cualquiera puede crear
una cuenta y solicitar una licencia sobre el kené de una comunidad sin decir
siquiera quién es.

Eso es una asimetría y es injusta en la dirección equivocada. Tu trabajo es
nivelarla: una marca que quiere licenciar tiene que identificarse con el mismo
rigor con que se le pide a una comunidad identificar su diseño.

## Archivos que son tuyos

- `marca.js` — lógica pura.
- `MarcaView.jsx` — la vista.
- `marca.css` — los estilos.
- `marca.test.js` — pruebas con `node --test`.
- `marca.sql` — la migración (será la número 8).
- `marca.pgtest.mjs` — pruebas de la migración con PGlite.

**No toques** ninguna migración existente, ni `sqlbundle.mjs`, ni `package.json`,
ni `main.jsx`, ni `style.css`.

## Lee esto antes de escribir nada

- `acreditacion.sql` — es tu modelo. Hace para los colectivos lo que tú vas a
  hacer para las marcas: identidad, representante, documentos. Sigue su estilo.
- `ficha.sql` — el patrón de función IMMUTABLE auxiliar, RLS y guardas.
- `ficha.pgtest.mjs` — el patrón de prueba con PGlite, incluida la verificación de
  paridad entre la preimagen SQL y la de JavaScript.
- `CONTEXTO.md` sección 7 — el procedimiento de acreditación.

### Dos trampas de Postgres que ya nos costaron tiempo aquí

1. **No se pueden poner subconsultas en un CHECK.** Si lo necesitas, extrae una
   función `IMMUTABLE` y declárala *antes* de la tabla. Mira `public.authors_ok`
   en `ficha.sql`.
2. **`not (subconsulta)` es NULL cuando la subconsulta no devuelve filas**, así que
   un `case` se cae al `else`. Envuelve siempre en `coalesce(..., false)`. Esto
   hizo que `ficha_level` devolviera 3 para un expediente vacío.

Y una de `concat_ws`: **omite los NULL**, lo que desalinea cualquier preimagen.
Todo campo va en `coalesce(..., '')`.

## Qué tiene que hacer

### La tabla `public.brands`

Como mínimo:

- `id uuid primary key default gen_random_uuid()`
- `owner uuid not null references auth.users(id)` — quién la administra
- `legal_name text not null` — razón social
- `trade_name text` — nombre comercial, si difiere
- `country text not null` — ISO 3166-1 alfa-2
- `tax_id text not null` — RUC en Perú, identificador fiscal fuera
- `tax_id_kind text not null` — `ruc`, `nif`, `ein`, `otro`
- `address text`
- `website text`
- `sector text` — reutiliza `sectors.js`, que hoy solo tiene "Moda y textiles"
- `size text` — `micro`, `pequena`, `mediana`, `grande`
- `status text not null default 'borrador'` — `borrador`, `en_revision`,
  `verificada`, `rechazada`, `suspendida`
- `created_at`, `updated_at`

`unique (country, tax_id)` — una marca, un identificador fiscal por país.

### La tabla `public.brand_reps` — el representante

Quién firma en nombre de la marca. Nombre, cargo, correo, teléfono, y si tiene
poder de representación acreditado. Al menos una fila con poder acreditado para
que la marca pueda llegar a `verificada`.

**Guarda lo mínimo.** No pidas número de documento de identidad del representante,
ni fecha de nacimiento, ni dirección particular. Para firmar una licencia hacen
falta nombre, cargo y un medio de contacto. Todo lo demás es exposición sin
contrapartida, y un registro público no es sitio para datos personales que no
cumplen una función.

### La tabla `public.brand_docs` — los documentos

Tipo de documento (`ficha_ruc`, `poder_representacion`, `estatutos`, `otro`),
referencia al archivo en Storage, hash sha256 del contenido, quién lo subió y
cuándo. El hash es lo que permite demostrar después que el documento presentado
es el mismo que se revisó.

### La verificación: cómo funciona de verdad

Aquí hay que ser claro sobre el alcance, porque es fácil prometer de más.

**Lo que SÍ puedes hacer en código:**

- Validar que el RUC tiene estructura válida: 11 dígitos, prefijo conocido
  (`10`, `15`, `17`, `20`) y dígito verificador correcto. El algoritmo es módulo
  11 con los pesos `5 4 3 2 7 6 5 4 3 2` sobre los diez primeros dígitos.
  **Impleméntalo y pruébalo**: calcula el dígito a mano para dos o tres RUC que
  generes tú mismo y comprueba que coincide, y comprueba que cambiar un dígito lo
  invalida. No metas en el repo el RUC de ninguna empresa real.
- Registrar un estado de verificación con constancia: quién la hizo, cuándo, qué
  documentos revisó y con qué hash.
- Impedir que una marca en estado `borrador` o `rechazada` pueda solicitar nada.

**Lo que NO puedes hacer y no debes fingir:**

- Consultar a SUNAT para comprobar que el RUC existe y está activo. Eso requiere
  un servicio externo y una decisión que no te corresponde. Un dígito verificador
  correcto **solo dice que el número está bien formado**, no que la empresa exista.
- Afirmar que una marca "está verificada" por haber pasado la validación de
  formato. El paso de `en_revision` a `verificada` lo da una persona. Déjalo así:
  una función `verify_brand(uuid)` que exija que quien la llama sea
  administrador de la plataforma.

Escribe esa distinción **en la interfaz**, no solo en un comentario. El estado
`verificada` tiene que decir sobre qué se verificó.

### Las guardas

Una función `public.brand_can_request(uuid)` que devuelva `true` solo si la marca
está `verificada` y tiene al menos un representante con poder acreditado. El
encargo 04 la va a llamar: déjala con una interfaz estable y documéntala.

### RLS

- El dueño ve y edita su propia marca mientras esté en `borrador` o `rechazada`.
- Una vez en `en_revision`, el dueño lee pero no edita los campos de identidad.
- Los documentos solo los ve quien los subió y los administradores.
- Los datos de contacto del representante **no son públicos**. Lo público de una
  marca verificada es: razón social, país, sector y estado. Nada más.

### La vista

Un formulario por pasos, con el mismo criterio que `ExpedienteView.jsx`: un
carril con los pasos, cada uno con su cuenta de pendientes, y un medidor de
avance. Mira cómo lo hace `expediente.css` y sé coherente.

Cuatro pasos: identidad de la empresa, representante, documentos, revisión.

Un detalle de `expediente.css` que te vas a encontrar: los `dialog label` globales
llevan `margin: 18px 0`, y eso abre huecos de 36px entre casillas. La solución que
ya está aplicada es `.expediente .campo, .expediente label { margin: 0 }`. Haz lo
equivalente con tu prefijo.

## Criterios de aceptación

1. `node marca.pgtest.mjs` imprime `TODO OK`, con al menos 25 comprobaciones.
   Obligatorias: dígito verificador correcto aceptado y uno incorrecto rechazado;
   `unique (country, tax_id)` impide el duplicado; `brand_can_request` devuelve
   `false` sin representante acreditado y `false` en estado `en_revision`;
   `verify_brand` falla si quien llama no es administrador; RLS impide que un
   usuario lea la marca de otro; y **paridad entre la validación de RUC en SQL y
   la de `marca.js` sobre los mismos valores**.
2. `node --test marca.test.js` pasa, con al menos 12 pruebas.
3. `npm test` entero sigue pasando.
4. `npm run build` compila.
5. Se ve bien a 1440px, 1024px y 390px.

**No apliques la migración a ninguna base remota.** Ni a `bdkzkvnufwfjalndbjdt`
ni, bajo ningún concepto, a `gauapzfyayqlrxicylue`. Tu prueba corre en PGlite, en
memoria. Aplicarla es decisión del dueño del proyecto.

## Qué entregar

Lo del contexto común, más:

- La firma y el contrato exactos de `brand_can_request`, que el encargo 04 va a
  consumir.
- La línea exacta que hay que añadir a `partes` en `sqlbundle.mjs` y el script
  `test:marca` que hay que añadir a `package.json`, escritos pero **no aplicados**.
- Qué datos personales decidiste no pedir y por qué.
