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

# Encargo 08 · Panel de la marca · ESQUEMA

**Ola D · en paralelo con 07 · depende de 04**

> Esquema, no encargo final.

## Objetivo

Lo que una marca necesita para cumplir y para demostrar que cumple: qué licencias
tiene, qué permite cada una exactamente, cuándo vencen, y un certificado
descargable que pueda enseñar a su propio cliente o a una auditoría.

## Archivos propios

`panelmarca.js` · `PanelMarcaView.jsx` · `panelmarca.css` · `panelmarca.test.js`

## Alcance

- Listado de licencias con alcance, vigencia y estado.
- Avisos de vencimiento con antelación suficiente para renovar.
- **Certificado de uso autorizado** en PDF: qué diseño, qué comunidad, qué
  autoriza, hasta cuándo, y el enlace y hash para verificarlo. Esto es lo que una
  marca enseña cuando le preguntan de dónde sacó el estampado.
- Aquí sí puede usarse el vocabulario técnico: el hash y la raíz completos, el
  enlace al explorador. Es un público que lo quiere.

## Contexto útil

El reglamento europeo de pasaporte digital de producto para textiles llega por
acto delegado hacia finales de 2027. Una marca que exporte a la UE va a necesitar
acreditar el origen de sus estampados. Este panel es la pieza que lo serviría, y
es el argumento comercial más fuerte que tiene SHINAN frente a una marca mediana.
No lo prometas como cumplimiento normativo: el acto delegado todavía no está
publicado.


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
