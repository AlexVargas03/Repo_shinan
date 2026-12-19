<!-- LISTO PARA ENVIAR · ola A -->
<!-- Copia este archivo ENTERO (desde la linea siguiente hasta el final) y pegalo
     como primer y unico mensaje de una conversacion nueva de Claude. -->

# Contexto del proyecto · léelo entero antes de empezar

> Eres uno de varios agentes trabajando en paralelo sobre este repositorio. No ves
> las conversaciones de los demás ni la del dueño del proyecto: todo lo que
> necesitas saber está en este mensaje.


## Qué es SHINAN

Una plataforma de licencias para diseños textiles amazónicos (kené shipibo-konibo,
cushma asháninka). El modelo **no es venta de propiedad**: una asamblea comunal
**autoriza un uso concreto**, con condiciones, y esa autorización se publica en una
cadena pública como prueba de que existió y no fue alterada.

No hay NFT, no hay token, no hay contrato inteligente. Postgres es la fuente de
verdad; la cadena solo publica raíces de Merkle de 32 bytes. La cadena es **notaría**,
no mercado.

Si necesitas entender el proyecto a fondo, lee `CONTEXTO.md` en la raíz del repo.

## Stack

React 19 + Vite 6 + Supabase (Postgres). PWA con IndexedDB y cola offline.
Sin TypeScript. Sin framework de CSS. Sin router: la navegación es por query string
sobre la raíz (`/?pasaporte=UUID`, `/?licencia=UUID`).

## Reglas de convivencia entre agentes · LAS MÁS IMPORTANTES

Hay varios agentes trabajando en paralelo sobre este repo. Para que no se pisen:

1. **Solo puedes crear y editar los archivos que tu encargo lista como tuyos.**
   Si crees que necesitas tocar otro, **para y dilo en tu informe final**. No lo toques.

2. **Nunca edites `main.jsx`, `style.css`, `schema.sql`, `sqlbundle.mjs` ni
   `package.json`.** Son compartidos. Tu trabajo se integra después, en un paso
   aparte. Entrega componentes autocontenidos que se puedan importar.

3. **Tu CSS va en tu propio archivo**, importado desde tu propio `.jsx`. Así lo
   hacen `ruta.css`, `passport.css` y `expediente.css`. Nunca escribas en `style.css`.

4. **No ejecutes `git commit` ni `git push`.** Deja los cambios en el árbol de trabajo.

## Convenciones del repo · obligatorias

**Nombres de archivo.** La lógica pura va en `nombre.js` y su vista en
`NombreView.jsx`. **Nunca** crees `Nombre.jsx` junto a `nombre.js`: en Windows la
resolución de módulos ignora mayúsculas y rompe el build. Ya pasó con `Ruta.jsx`.

**Idioma.** Los comentarios del código van en castellano **sin tildes**
(`// Clave publica del proyecto`). El texto que ve el usuario va en castellano
**con tildes**. Mira cualquier archivo existente.

**Comentarios.** Explican *por qué*, no *qué*. Si una decisión tiene una
alternativa obvia que descartaste, di por qué. Mira `expediente.js` o `ficha.sql`
como referencia del tono.

**Tokens visuales.** Óxido `#ae4222` · tinta `#272620` · borde `#dcd8ce` ·
fondo `#fbf9f4` · verde `#215838` sobre `#e0f1e4` · rojo `#872a20`.
Tipografías: DM Serif Display para títulos, DM Sans para el resto (ya cargadas).
Iconos: `lucide-react`.

**Accesibilidad, no negociable.**
- El color **nunca** es la única señal: cada estado lleva además icono o texto.
- Todo control interactivo es alcanzable por teclado y tiene `:focus-visible`.
- Los cambios dinámicos importantes van en un `role="status"` o `role="alert"`.
- Las imágenes llevan `alt` real, o `alt=""` si son decorativas.

**Responsive.** Escritorio **y** móvil, los dos de verdad. Muchas comunidades
registran desde un teléfono con mala señal. Nada de una columna estrecha estirada.

## Reglas de datos · romper esto invalida pruebas ya publicadas

1. **Nunca modifiques una preimagen ya anclada.** Las funciones `*_preimage()` de
   `registro.sql`, `comision.sql` y `ficha.sql` producen la cadena exacta que se
   hashea y se publica en la cadena. Cambiar un byte invalida sellos ya emitidos.

2. **Nunca pongas `DEFAULT` en una columna que entre en una preimagen.** Escribiría
   el valor en las filas existentes y cambiaría su preimagen.

3. **Si tu encargo incluye una migración**, es un archivo `.sql` nuevo. Nunca edites
   una migración existente: ya está aplicada en bases reales.

4. **Toda preimagen nueva necesita su gemela en JavaScript** y una prueba que
   compare las dos sobre datos reales. Mira `ficha.pgtest.mjs` sección 3.

5. **Nunca apuntes a la base de producción** (`gauapzfyayqlrxicylue`). La de pruebas
   es `bdkzkvnufwfjalndbjdt`. Hoy la app no arranca sin `VITE_SUPABASE_URL` y
   `VITE_SUPABASE_PUBLISHABLE_KEY`, a propósito.

6. **`payload()` en `publication.js` filtra por lista blanca** las columnas que se
   envían a `designs`. Si añades campos al borrador local, no llegan al servidor
   solos; dilo en tu informe.

## Cómo verificar antes de entregar

```sh
npm test            # pruebas unitarias, deben pasar todas
npm run build       # debe compilar sin error
npm run dev         # servidor de desarrollo para mirarlo
```

Si tu encargo trae migración, además:

```sh
node tu-archivo.pgtest.mjs    # debe imprimir TODO OK
```

No ejecutes `npm run test:sql` ni las demás suites SQL salvo que tu encargo lo pida.

## Qué entregar en tu informe final

1. Archivos creados y archivos modificados, uno por línea.
2. Salida de `npm test` y `npm run build`.
3. Si tocaste SQL, la salida de tu `.pgtest.mjs`.
4. **Puntos de integración**: qué hay que añadir a `main.jsx`, `style.css`,
   `sqlbundle.mjs` o `package.json` para enchufar tu trabajo. Escríbelo como
   instrucción exacta; no lo hagas tú.
5. Lo que **no** hiciste y por qué.
6. Cualquier supuesto que tomaste.

---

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


---

# Tu entorno

Trabaja sobre el repositorio que ya está en este equipo:

```
c:\Users\AnDatosCom\Documents\VisualProyects\Proyect_amazonia\Shinan
```

Rama `anclaje-consentimiento`. No cambies de rama. No hagas `git commit` ni
`git push`: deja los cambios en el árbol de trabajo.

Antes de escribir código, lee los archivos que tu encargo te manda leer. No
empieces por el `.jsx`.

Si algo del encargo choca con lo que encuentres en el repo, **el repo manda**:
dilo en tu informe final y sigue adelante con lo que el código real permite.

Empieza.
