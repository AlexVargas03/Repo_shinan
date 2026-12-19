# Encargo 06 · Pagos · NOTA DE DECISIÓN, no encargo

**Bloqueado · no lo repartas a ningún agente todavía**

No está pendiente por falta de código. Está pendiente porque antes hay que decidir
cosas que no decide un programador.

## Sobre pagar con criptomoneda

Se planteó hacer el pago con monedero y criptomoneda. Mi recomendación es **no**,
al menos no como vía principal, y por tres razones concretas:

**La comunidad necesita soles.** Una familia asháninka cobra para gastar en
Satipo o en Atalaya. Pagar en stablecoin traslada a la comunidad el trabajo de
convertir, el coste de hacerlo y el riesgo de equivocarse. Eso es trasladar un
problema nuestro a la parte con menos herramientas para resolverlo.

**La marca pierde la deducción.** En Perú, para que una empresa pueda deducir el
gasto necesita factura electrónica contra su RUC. Y desde la Ley 30730, los pagos
desde S/ 2,000 o US$ 500 deben pasar por el sistema financiero. SUNAT no tiene
marco específico para criptoactivos. Una marca con contabilidad formal no va a
pagar por una vía que su contador no puede justificar. Esto hay que **confirmarlo
con un contador**: las fuentes públicas no coinciden en los importes de las
sanciones ni en el tratamiento exacto.

**La custodia es responsabilidad nuestra.** Si SHINAN guarda claves, SHINAN
responde cuando se pierdan. Eso es un riesgo distinto del que el proyecto se
propuso asumir.

## Lo que sí propongo

**Depósito en garantía liberado por consentimiento anclado.** La marca deposita,
el dinero queda retenido, y se libera cuando la doble firma está anclada. El
anclaje deja de ser solo una prueba y pasa a ser la condición que mueve el dinero,
que es exactamente para lo que sirve bien. Pago en soles, factura electrónica
normal.

Stablecoin, si acaso, como vía **de entrada** para un comprador extranjero: entra
en stablecoin, se convierte, la comunidad cobra en soles. Nunca como forma en que
la comunidad recibe.

## Qué hay que decidir antes de escribir una línea

1. Pasarela de pago. En Perú: Culqi, Izipay, Niubiz, Mercado Pago. Hay que mirar
   comisión real, plazo de abono y si admiten retención.
2. **Quién emite la factura.** ¿SHINAN factura a la marca y liquida a la
   comunidad, o la comunidad factura directamente? Cambia el modelo fiscal entero
   y es la decisión más cara de equivocar.
3. Cómo cobra una comunidad sin cuenta bancaria, o con una sola cuenta compartida.
4. Si SHINAN retiene algo, a qué título.
5. Qué dice un contador sobre los puntos 2 y 4.

Las cuatro primeras son decisiones de negocio. La quinta es dinero bien gastado
antes de escribir código, no después.
