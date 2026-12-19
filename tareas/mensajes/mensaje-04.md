<!-- NO ENVIAR TODAVIA · espera a que termine la ola A -->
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

# Encargo 04 · Licencias por niveles · ESQUEMA

**Ola B · un agente solo · depende de 02 y 03**

> Esquema, no encargo final. Se detalla cuando la ola A entregue, contra las
> interfaces que realmente existan. Escribirlo hoy obligaría a inventar la forma de
> datos de 02 y la firma de `brand_can_request` de 03.

## Objetivo

Hoy una licencia en SHINAN es una sola cosa. En el mercado real no: una marca que
quiere estampar cien pañuelos y una que quiere una colección entera no pagan lo
mismo ni piden lo mismo. Sin niveles no hay precio defendible.

El referente útil es Patternbank, que trabaja con tres: personal no exclusiva,
comercial no exclusiva, y premium exclusiva **en la que el diseño se retira del
catálogo**. Lo importante de ese tercer nivel no es el precio: es que vender
exclusividad significa dejar de poder vender lo mismo a nadie más. Eso no es una
casilla, es una decisión del colectivo.

## Archivos propios

`licencia.js` · `LicenciaView.jsx` · `licencia.css` · `licencia.test.js` ·
`niveles.sql` (migración 9) · `niveles.pgtest.mjs`

Toca además `pricing.js`, que hoy es compartido pero pequeño. Por eso este encargo
va solo en su ola: nadie más debe escribir ahí a la vez.

## Alcance

- Tres o cuatro niveles con alcance explícito: territorio, duración, unidades o
  tirada, soportes, y si permite obra derivada.
- **La exclusiva exige acta de asamblea.** No basta la firma del representante.
  Un colectivo no puede quedar atado a una exclusiva por la decisión de una
  persona, y el acta ya existe como tipo de hoja anclada (`acta` en
  `registro.sql`). Reutilízala, no inventes otra.
- La exclusiva retira el diseño de la vitrina mientras dure, y lo devuelve al
  vencer. Hay que decidir qué pasa si vence y nadie renueva.
- El precio sale de `pricing.js` y aplica la comisión ya implementada: 15% al
  comprador, suelo S/150, techo S/900, de `comision.sql`. **No vuelvas a
  codificar el porcentaje a mano**: ya se sacó de siete sitios una vez.
- Cada licencia emitida ancla su hoja. El tipo `license` y `license_public` ya
  existen. No crees un tipo nuevo si uno de los ocho sirve.

## Lo que hay que decidir antes de detallar el encargo

- ¿La exclusiva es por sector, por territorio, o absoluta? Cambia el modelo entero.
- ¿Qué pasa con las unidades ya producidas cuando una licencia vence?
- ¿Puede un colectivo revocar? Existe el tipo de hoja `revocation`, pero no está
  definido cuándo procede.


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
