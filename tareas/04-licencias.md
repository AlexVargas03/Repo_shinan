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
