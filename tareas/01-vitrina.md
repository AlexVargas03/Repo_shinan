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
