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

# Encargo 01 · Vitrina del comprador

**Ola A · se puede empezar ya · no depende de nadie**

## Objetivo

Hoy una marca que llega a SHINAN no tiene dónde mirar. Existe el registro, existe
el pasaporte de un diseño concreto si ya conoces su UUID, pero no hay una página
que diga "esto es lo que hay disponible". Tu trabajo es esa página.

No es una galería bonita. Es el escaparate de un catálogo de licencias: tiene que
dejar claro, antes de que nadie pregunte precio, **qué se puede licenciar y qué
no**, porque en SHINAN un diseño puede estar registrado y aun así no ser
licenciable.

## Archivos que son tuyos

Créalos. Son los únicos que puedes escribir.

- `catalogo.js` — lógica pura: filtrar, ordenar, paginar, resumir.
- `CatalogoView.jsx` — la vista.
- `catalogo.css` — los estilos de la vista.
- `catalogo.test.js` — pruebas con `node --test`.

**No toques** `main.jsx`, `style.css`, `store.js`, `publication.js`,
`package.json`, ni ningún `.sql`.

## Contexto de datos

Lee `schema.sql` y `ficha.sql` para ver la forma real de las tablas. Lo que
importa para ti:

La tabla `designs` tiene al menos: `id` (uuid), `title`, `collective`, `region`,
`technique`, `story`, `photo`, `status`, `sensitivity`.

`sensitivity` es la clasificación del colectivo y toma tres valores:

| valor | qué significa |
|---|---|
| `publico` | se puede mostrar y licenciar |
| `restringido` | se puede mostrar, pero el uso tiene condiciones |
| `no_licenciable` | **registrado para protegerlo, nunca para venderlo** |

Esto último es el punto delicado de todo el módulo. Un diseño sagrado se registra
precisamente para que exista constancia de que **no** está en venta. Si tu vitrina
lo mezcla con los demás y pone un botón de "solicitar licencia" encima, el sistema
miente sobre su propio propósito.

`technique` toma uno de ocho valores (mira el `designs_technique_check` en
`ficha.sql`). `region` es texto libre hoy.

### De dónde sacas los datos

**No te conectes a Supabase.** Define en `catalogo.js` un arreglo exportado
`EJEMPLOS` con 12 a 18 diseños inventados que cubran: las tres sensibilidades, al
menos cinco técnicas, al menos tres regiones y al menos un diseño sin foto. Los
nombres de colectivos y diseños pueden ser plausibles pero inventados; no uses
nombres de comunidades reales existentes como si fueran clientes.

`CatalogoView.jsx` recibe la lista por props (`obras`), con `EJEMPLOS` como valor
por defecto. Así la integración solo tiene que pasarle datos reales más tarde, sin
tocar tu código.

## Qué tiene que hacer

### Lo que se ve

Una rejilla de tarjetas. Cada tarjeta muestra la foto (o un marcador claro si no
hay), el nombre del diseño, el colectivo, la región, la técnica y **un distintivo
de estado**:

- `publico` → "Disponible para licenciar", verde `#215838` sobre `#e0f1e4`, con icono.
- `restringido` → "Licencia con condiciones", ámbar, con icono.
- `no_licenciable` → "No licenciable · registrado para su protección", en gris o
  rojo apagado, **con el icono de un candado y sin ningún botón de acción**.

Repito: el color no basta. Cada distintivo lleva icono y texto.

### Filtros

Por técnica, por región y por disponibilidad. Que los filtros vivan en la URL
como query string (`?tecnica=Bordado&region=Junín`) para que un enlace se pueda
compartir. Exporta desde `catalogo.js` dos funciones puras, `leerFiltros(search)`
y `escribirFiltros(filtros)`, y pruébalas; la vista solo las llama.

Un contador siempre visible: "23 diseños · 18 disponibles · 5 no licenciables".
Esa cifra última es parte del mensaje de la plataforma, no un detalle.

### Orden

Al menos: más recientes, y alfabético por colectivo. Que no sea un `sort` que
mute el arreglo que recibe.

### Vacío

Si ningún diseño pasa los filtros, dilo con una frase y un botón que los limpie.
No dejes una rejilla en blanco.

### Responsive

- Escritorio ancho: 3 o 4 columnas, con un carril de filtros a la izquierda.
- Tablet: 2 columnas, filtros arriba plegados.
- Teléfono: 1 columna, filtros en un desplegable. Las tarjetas se tocan con el
  pulgar: nada de áreas de pulsación menores de 44px.

Usa `dialog:has(.catalogo)` o un contenedor propio; no escribas selectores
genéricos de elemento (`nav`, `label`, `section`) sin prefijar con `.catalogo`.
Ya tuvimos ese problema: un `nav { display:flex; align-items:center }` global
descolocó el carril de `ruta.css` 350px hacia abajo.

### Al pulsar una tarjeta

Llama a un prop `onAbrir(id)`. **No navegues tú**. La ficha del diseño la está
haciendo otro agente (encargo 02) y el cableado va en la integración.

## Lo que NO debes hacer

- No inventes precios ni los muestres. El precio depende del nivel de licencia y
  eso es el encargo 04. Si hace falta un hueco, deja "Precio según uso" como texto.
- No pongas botón de compra, carrito ni "añadir". SHINAN no vende archivos: se
  solicita una licencia y una asamblea la aprueba o no.
- No pongas botón de descarga de la imagen en alta.
- No añadas un buscador por texto libre sobre `story`. Los relatos llevan
  información cultural sensible y buscarlos a texto completo merece una decisión
  aparte. Dilo en tu informe si crees que hace falta.

## Criterios de aceptación

1. `node --test catalogo.test.js` pasa, con al menos 12 pruebas que cubran:
   filtrado por cada criterio, combinación de dos filtros, ida y vuelta de
   `leerFiltros`/`escribirFiltros`, orden sin mutación, estado vacío, y que
   **ningún diseño `no_licenciable` aparezca nunca con acción disponible**.
2. `npm test` sigue pasando entero.
3. `npm run build` compila.
4. En `npm run dev`, abierta la vista, se ve bien a 1440px, a 1024px y a 390px de
   ancho.
5. Navegación completa con teclado: Tab recorre filtros y tarjetas en orden, Enter
   abre, y se ve dónde está el foco.

## Qué entregar

Lo que pide `00-contexto-comun.md`, y además: la lista exacta de props que acepta
`CatalogoView`, con su tipo y su valor por defecto. Eso es lo que la integración
va a leer.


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
