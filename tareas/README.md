# Plan de trabajo repartido · SHINAN

Qué falta para que SHINAN deje de ser un registro y sea un mercado, repartido en
ocho encargos que pueden hacer agentes distintos en paralelo sin pisarse.

## Cómo usar esta carpeta

Para cada encargo abres una conversación nueva de Claude y le pegas, en un solo
mensaje y en este orden:

1. El contenido completo de `00-contexto-comun.md`.
2. El contenido completo del archivo del módulo (`01-vitrina.md`, etc.).
3. Esta línea: *"Trabaja sobre el repo en
   `c:\Users\AnDatosCom\Documents\VisualProyects\Proyect_amazonia\Shinan`,
   rama `anclaje-consentimiento`."*

No le pidas a un agente dos módulos a la vez. No le pidas que integre: la
integración es un paso aparte que haces tú al final de cada ola.

## El reparto por archivos · por qué así

El modo en que fallan varios agentes sobre un mismo repo no es que escriban mal
código, es que **dos editan el mismo archivo**. En este repo los puntos de choque
son cuatro: `main.jsx` (866 líneas, el router y todo el estado), `style.css`
(888 líneas, globales), `sqlbundle.mjs` (la lista ordenada de migraciones) y
`package.json` (los scripts de prueba).

Por eso cada encargo **crea archivos nuevos y no toca ninguno de los cuatro**.
Cada agente entrega un componente que se importa y una interfaz limpia; el
cableado lo hace una pasada de integración corta cuando la ola termina.

El repo ya está hecho así: `ruta.js` + `RutaView.jsx` + `ruta.css`,
`expediente.js` + `ExpedienteView.jsx` + `expediente.css`. Los encargos siguen ese
mismo patrón.

## Las olas

### Ola A · tres agentes en paralelo, empieza ya

| Encargo | Módulo | Archivos propios |
|---|---|---|
| `01-vitrina.md` | Vitrina del comprador | `catalogo.js` `CatalogoView.jsx` `catalogo.css` `catalogo.test.js` |
| `02-ficha-publica.md` | Ficha pública del diseño | `obra.js` `ObraView.jsx` `obra.css` `obra.test.js` |
| `03-registro-marcas.md` | Registro y verificación de marcas | `marca.js` `MarcaView.jsx` `marca.css` `marca.test.js` `marca.sql` `marca.pgtest.mjs` |

Los tres son independientes. 01 y 02 trabajan con datos simulados que definen
ellos mismos; 03 es el único con migración y no choca porque es un archivo SQL
nuevo.

**Integración de la ola A** (la haces tú): añadir las tres vistas al router de
`main.jsx`, `marca.sql` al final de `partes` en `sqlbundle.mjs`, los tests nuevos
al script `test` de `package.json` y un `test:marca`.

### Ola B · un agente, después de A

| Encargo | Módulo | Depende de |
|---|---|---|
| `04-licencias.md` | Licencias por niveles | 02 y 03 |

El nivel exclusivo exige acta de asamblea; los demás no. Toca el precio, así que
va solo para que nadie más escriba sobre `pricing.js` a la vez.

### Ola C · un agente, después de B

| Encargo | Módulo | Depende de |
|---|---|---|
| `05-cotizacion.md` | Cotización y negociación | 04 |

### Ola D · dos agentes en paralelo, después de B

| Encargo | Módulo |
|---|---|
| `07-panel-colectivo.md` | Panel del colectivo |
| `08-panel-marca.md` | Panel de la marca |

Leen lo mismo pero escriben archivos distintos, así que pueden ir juntos.

### Bloqueado · no lo repartas todavía

| Encargo | Módulo | Qué falta |
|---|---|---|
| `06-pagos.md` | Pago con depósito en garantía | decisiones de negocio, no de código |

Pagos no es un problema técnico pendiente: es que antes hay que decidir pasarela,
quién emite la factura y qué dice el contador sobre la retención. Está escrito
como nota de decisión, no como encargo. Léelo antes de prometer pagos a nadie.

## Por qué 04 a 08 están en esquema y no en detalle

Escribir hoy el encargo completo de "licencias por niveles" obligaría a inventar
cómo es la interfaz que todavía no existe en el módulo 02, y el agente de la ola B
encontraría otra cosa. Los esquemas dicen qué hace cada módulo, qué archivos son
suyos y de qué depende: suficiente para planificar, no tanto como para quedar
obsoleto. Cuando la ola A entregue, el encargo de la B se detalla contra lo que
realmente existe.

## Antes de repartir nada

Dos cosas del backend están pendientes y, sin ellas, lo que ya existe no guarda
en la base de pruebas:

- `comision.sql` no está aplicado en `bdkzkvnufwfjalndbjdt`.
- `ficha.sql` tampoco. Sin él, el expediente de seis secciones se dibuja pero no
  tiene dónde guardarse.

Los módulos de la ola A pueden trabajar igual (01 y 02 usan datos simulados,
03 trae su propia migración), pero la demo pública seguirá incompleta hasta
aplicarlas.
