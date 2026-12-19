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

# Encargo 02 · Ficha pública del diseño

**Ola A · se puede empezar ya · no depende de nadie**

## Objetivo

Cuando una marca pulsa un diseño en la vitrina, llega aquí. Esta es la página que
decide si confía en SHINAN o no, así que tiene dos trabajos a la vez:

1. **Convencer.** Mostrar el diseño, su historia, quién lo hizo, qué técnica,
   de dónde viene.
2. **Probar.** Enseñar que la autorización existe, que está firmada por dos partes
   y que está publicada en una cadena pública, de forma que alguien pueda
   verificarlo por su cuenta sin creernos a nosotros.

Lo segundo es lo que distingue a SHINAN de un banco de imágenes. Si la prueba
queda en un pie de página pequeño, el módulo no cumple.

## Archivos que son tuyos

- `obra.js` — lógica pura.
- `ObraView.jsx` — la vista.
- `obra.css` — los estilos.
- `obra.test.js` — pruebas.

**No toques** `main.jsx`, `style.css`, `passport.js`, `PassportView.jsx`,
`passport.css`, `anchor.js`, `record.js`, ni ningún `.sql`. En particular
`PassportView.jsx` ya existe y funciona: **no lo edites, léelo**. Es tu mejor
referencia de cómo se presenta un sello verificado en este proyecto, y tu vista
tiene que ser coherente con él.

## Lee esto antes de escribir nada

- `PassportView.jsx` y `passport.js` — cómo se arma y se presenta un sello.
- `passport.css` — los estilos del sello, para no contradecirlos.
- `anchor.js` — `buildTree`, `proofFor`, `verifyProof`. **Ojo: reciben Buffers de
  32 bytes, no cadenas hexadecimales.** Solo los pasos de la prueba van en hex.
  Ese error ya se cometió dos veces en este repo.
- `ficha.sql` — la función `design_record_public(uuid)` y la forma del expediente.
- `CONTEXTO.md` secciones 5 y 10 — cómo funciona el anclaje y, sobre todo, **qué
  no protege**.

## Qué tiene que hacer

### Estructura de la página

De arriba abajo, en escritorio a dos columnas (contenido 1fr, columna de pruebas
340px); en teléfono, una columna con las pruebas al final pero accesibles desde
un enlace de salto al principio.

**1. Cabecera.** Nombre del diseño, nombre en lengua originaria si lo hay (en
cursiva, como ya se hace: *Kitharentsi*), colectivo, región, técnica.

**2. Imágenes.** La foto principal grande y las secundarias por ranura. El
expediente define cinco ranuras (mira `VOCAB.foto` en `expediente.js`). Muestra la
etiqueta de cada ranura: una foto del reverso o del detalle de la puntada dice
cosas que la foto completa no dice, y una marca que va a reproducir el diseño las
necesita.

**Vista previa protegida.** Las imágenes se muestran a resolución de pantalla, no
en el original. Pon una marca de agua discreta y repetida con el identificador del
diseño. Desactiva el menú contextual sobre la imagen y el arrastre.

Sé honesto en tu informe sobre lo que esto vale: **cualquiera puede hacer una
captura de pantalla**. Esto es un rozamiento y un rastro, no una protección. No
escribas en la interfaz ninguna frase que prometa que la imagen no se puede
copiar.

**3. El relato.** El texto de `story`, con su autoría. Respeta los saltos de
línea. Si el colectivo no autorizó publicarlo, no lo muestres.

**4. Quién lo hizo.** La lista de autoras y autores con su rol (mira `VOCAB.rol`
en `expediente.js`). Esto no es metadato: es el núcleo del proyecto. Que se vea.

**5. Condiciones de uso.** Qué dijo la asamblea que sí y qué dijo que no. Si
`sensitivity` es `restringido`, las condiciones van arriba, destacadas, no
escondidas abajo.

**6. La prueba.** El bloque de verificación:

- Qué se firmó, quién firmó y cuándo (representante y autoría, dos firmas).
- El hash de la ficha, en hex, completo, seleccionable.
- La raíz de Merkle publicada.
- La red y el enlace al explorador de bloques.
- Un botón "Verificar en mi navegador" que recalcula la prueba con las funciones
  de `anchor.js` y dice si sube hasta la raíz o no, delante del usuario.
- **Y una frase que diga qué significa y qué no.** Algo como: "Esto prueba que la
  autorización existía en esa fecha y que no ha sido alterada. No prueba quién
  creó el diseño, ni impide que alguien lo copie."

Si la red es una red de pruebas, dilo con todas las letras: **un anclaje en red de
pruebas no garantiza permanencia.** No lo pintes como definitivo.

**7. Acción.** Un botón de "Solicitar licencia" que llame a un prop
`onSolicitar(id)`. Sin precio, sin niveles: eso es el encargo 04. Y si
`sensitivity` es `no_licenciable`, el botón **no existe**: en su lugar va una
explicación de por qué este diseño está registrado y no en venta.

### Lógica en `obra.js`

Al menos:

- `secciones(obra)` — qué bloques se muestran y en qué orden, según los datos y
  la sensibilidad. Que la vista no tenga condicionales dispersos.
- `resumenPrueba(sello)` — convierte un sello crudo en lo que se enseña: estado
  (`verificado` / `pendiente` / `sin anclar` / `invalido`), etiqueta, texto
  explicativo, enlace al explorador.
- `enlaceExplorador(red, tx)` — con su tabla de redes. Base Sepolia es la 84532,
  Base principal la 8453.
- `puedeSolicitar(obra)` — y que devuelva `false` para `no_licenciable` pase lo
  que pase.

### Datos

Igual que el encargo 01: **no te conectes a Supabase**. Exporta desde `obra.js`
un `EJEMPLO` completo y al menos tres variantes: una con sello verificado, una sin
anclar todavía, y una `no_licenciable`. `ObraView` los recibe por props.

## Criterios de aceptación

1. `node --test obra.test.js` pasa, con al menos 14 pruebas. Obligatorias:
   `puedeSolicitar` devuelve `false` para `no_licenciable`; `resumenPrueba`
   distingue los cuatro estados; `enlaceExplorador` acierta en 84532 y 8453 y no
   revienta con una red desconocida; una prueba de Merkle válida verifica y una
   con un byte cambiado no.
2. `npm test` entero sigue pasando.
3. `npm run build` compila.
4. Se ve bien a 1440px, 1024px y 390px.
5. El hash completo se puede seleccionar y copiar con el teclado.
6. Lector de pantalla: el estado del sello se anuncia por texto, no solo por color.

## Qué entregar

Lo del contexto común, más:

- La lista de props de `ObraView` con tipos y valores por defecto.
- La forma exacta del objeto `obra` y del objeto `sello` que esperas. Esto es un
  contrato: el encargo 04 y los paneles de la ola D van a construir esos objetos.
- Tu valoración honesta de la vista previa protegida: qué frena y qué no.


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
