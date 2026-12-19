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
