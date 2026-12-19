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

# Encargo 05 · Cotización y negociación · ESQUEMA

**Ola C · un agente solo · depende de 04**

> Esquema, no encargo final.

## Objetivo

Patternbank no publica precios: pone "a consultar". No es descuido, es que un
precio por uso cultural no se puede tabular sin perder la conversación que lo
justifica. SHINAN tiene el mismo problema con una vuelta de tuerca: quien decide
no es un vendedor, es una asamblea, y una asamblea no responde en cinco minutos.

Este módulo es el hilo entre la solicitud y la licencia emitida.

## Archivos propios

`cotizacion.js` · `CotizacionView.jsx` · `cotizacion.css` · `cotizacion.test.js` ·
`cotizacion.sql` (migración 10) · `cotizacion.pgtest.mjs`

## Alcance

- Una solicitud con estados: `enviada`, `en_consulta`, `contrapropuesta`,
  `aceptada`, `rechazada`, `caducada`.
- Un hilo de mensajes entre marca y colectivo, con registro de quién dijo qué y
  cuándo.
- **Plazos realistas.** Una asamblea se reúne cada cierto tiempo, no cuando le
  conviene a la marca. El plazo por defecto debe contarse en semanas y el sistema
  debe decírselo a la marca al enviar, no después.
- Las condiciones que se negocian son las del nivel: territorio, duración,
  unidades, soportes. Que queden como datos, no como texto libre, para que la
  licencia se pueda emitir a partir de ellas sin volver a teclearlas.
- Cuando se acepta, ancla la aceptación. Los tipos `approval` y `author_reply` ya
  existen.

## Lo que hay que decidir

- ¿Quién puede aceptar en nombre del colectivo, y hace falta acta para cada
  cotización o solo para la exclusiva?
- ¿Qué pasa si la marca no contesta a una contrapropuesta?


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
