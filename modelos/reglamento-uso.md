# Reglamento de Uso de los Diseños

> Modelo para ser aprobado por Asamblea General y anexado al acta.
> Cada parámetro de este reglamento tiene un campo correspondiente en la
> plataforma: lo que la Asamblea decide aquí es lo que el sistema hace
> cumplir. La tabla final hace esa correspondencia explícita.
> Debe revisarlo un abogado antes de usarse en una comunidad real.

---

## REGLAMENTO DE USO DE LOS DISEÑOS DE LA COMUNIDAD \_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_

Aprobado por Asamblea General del \_\_\_\_ / \_\_\_\_ / \_\_\_\_\_\_, Acta N.º \_\_\_\_\_\_

### Artículo 1 · Objeto

Establecer las condiciones bajo las cuales la comunidad autoriza a terceros
el uso de sus diseños, y el procedimiento interno para otorgar, denegar y
revocar esas autorizaciones.

### Artículo 2 · Naturaleza de la autorización

La autorización otorgada es una **licencia de uso**: permiso con alcance,
plazo y contraprestación determinados. **No transfiere la titularidad** de
los diseños, que permanece bajo custodia colectiva de la comunidad y es
inalienable.

### Artículo 3 · Clasificación de los diseños

Todo diseño registrado se clasifica en una de tres categorías:

| Categoría | Significado |
| --- | --- |
| **Público** | Puede ofrecerse en licencia bajo este reglamento |
| **Restringido** | Sólo puede licenciarse con acuerdo específico de Asamblea |
| **No licenciable** | Se registra con fines de protección y **nunca se ofrece** |

La categoría **no licenciable** se reserva a diseños de carácter ceremonial,
ritual o de uso reservado. Su registro sirve para acreditar anterioridad
frente a terceros, no para comercializarlos.

Clasificar un diseño como no licenciable es facultad de la Asamblea y no
puede ser revertida por la junta directiva ni por la persona operadora.

### Artículo 4 · Condiciones mínimas de toda licencia

| Parámetro | Valor acordado |
| --- | --- |
| Contraprestación mínima | S/ \_\_\_\_\_\_\_\_ |
| Plazo máximo de la licencia | \_\_\_\_\_\_ meses |
| Sectores permitidos | \_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_ |
| Sectores prohibidos | \_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_ |
| Territorio permitido | \_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_ |

Se prohíbe en todo caso el uso de los diseños en: bebidas alcohólicas,
tabaco, juegos de azar, armas, y cualquier contexto que ridiculice o
tergiverse el significado cultural del diseño.

### Artículo 5 · Atribución obligatoria

Todo uso autorizado debe mencionar de forma visible el nombre de la
comunidad y, cuando corresponda, el de la autora o autor del diseño. La
omisión de la atribución es causal de revocación.

### Artículo 6 · Prohibiciones al licenciatario

Queda prohibido al licenciatario:

1. Sublicenciar o ceder la licencia a terceros.
2. Registrar el diseño, o una variación sustancialmente similar, como marca,
   diseño industrial o cualquier otro derecho de propiedad intelectual.
3. Modificar el diseño de modo que altere su significado cultural.
4. Continuar el uso después del vencimiento del plazo.

### Artículo 7 · Distribución de la contraprestación

| Destino | Porcentaje |
| --- | --- |
| Autora o autor del diseño | \_\_\_\_\_\_ % |
| Fondo comunal | \_\_\_\_\_\_ % |
| Gastos de operación | \_\_\_\_\_\_ % |

Cuando la autoría sea colectiva y no exista autora individual identificable,
la parte correspondiente se integra al fondo comunal.

La contraprestación se recibe **íntegra**: la comisión de la plataforma no se
descuenta de ella, sino que el licenciatario la paga por separado. Los
porcentajes de este artículo se aplican, por tanto, sobre el total recibido.

**Comisión de la plataforma, aprobada por la Asamblea**

| Concepto | Valor acordado |
| --- | --- |
| Comisión sobre la contraprestación | \_\_\_\_\_\_ % |
| Monto mínimo por licencia | S/ \_\_\_\_\_\_\_\_ |
| Monto máximo por licencia | S/ \_\_\_\_\_\_\_\_ |

Esta comisión queda inscrita en el reglamento y se publica junto con él, de
modo que cualquiera puede comprobar qué cobra la plataforma por esta Comunidad
y que la Asamblea lo aprobó. Si la Asamblea no fija estos valores, se aplica el
valor por defecto de la plataforma, que también se publica.

### Artículo 8 · Procedimiento de autorización

Toda licencia requiere **dos autorizaciones separadas**, de personas
distintas: la del representante designado por la Asamblea y la de la autora o
autor del diseño. El comprador no puede ser ninguna de las dos.

Se distinguen dos niveles:

- **Consentimiento marco.** Es el presente reglamento. Dentro de sus límites,
  el representante y la autora pueden autorizar sin convocar Asamblea.
- **Consentimiento específico.** Toda solicitud que exceda alguno de los
  límites del Artículo 4, o que recaiga sobre un diseño restringido,
  requiere acuerdo expreso de Asamblea, consignado en acta.

### Artículo 9 · Revocación

La comunidad puede revocar una licencia otorgada cuando el licenciatario
incumpla cualquiera de las obligaciones de este reglamento. La revocación se
acuerda en Asamblea, se registra en la plataforma y queda anclada con la
misma fuerza probatoria que la licencia original.

### Artículo 10 · Datos personales y derecho de retiro

El tratamiento de datos se rige por la Ley 29733. Cualquier integrante puede
solicitar en cualquier momento el retiro de sus datos y de sus obras, sin
expresión de causa. El retiro no afecta la validez de las licencias ya
otorgadas durante su vigencia, pero impide otorgar nuevas.

### Artículo 11 · Vigencia

El presente reglamento rige desde su aprobación y hasta el
\_\_\_\_ / \_\_\_\_ / \_\_\_\_\_\_. Se renueva por acuerdo de Asamblea. Vencido
el plazo sin renovación, la plataforma marca toda solicitud nueva como
pendiente de Asamblea.

---

## Correspondencia con la plataforma

Lo que la Asamblea decide arriba se carga en el sistema con estos campos.
Si un valor de esta tabla no coincide con el acta, manda el acta.

| Artículo | Campo en la plataforma | Qué hace el sistema |
| --- | --- | --- |
| Art. 3 | `designs.sensitivity` | Un diseño `no_licenciable` no puede ser solicitado |
| Art. 4 | `sector_rules.min_fee` | Rechaza una tarifa por debajo del mínimo |
| Art. 4 | `sector_rules.max_months` | Marca para Asamblea los plazos que lo exceden |
| Art. 4 | `sector_rules.blocked` | Rechaza los sectores prohibidos |
| Art. 4 | `sector_rules.forbidden_uses` | Marca para Asamblea los usos sospechosos |
| Art. 5 | `sector_rules.attribution_required` | Se imprime en el contrato y el pasaporte |
| Art. 6 | `sector_rules.sublicense_allowed` | Se imprime en el contrato |
| Art. 7 | `sector_rules.platform_fee_bps` | Comisión de la plataforma, anclada con el reglamento |
| Art. 8 | `signatures` + `actas` | Exige dos firmas y el acta que las respalda |
| Art. 9 | `revocations` | Registra y ancla el retiro |
| Art. 11 | `sector_rules.valid_until` | Vencido, toda solicitud va a Asamblea |

Tres cosas que el sistema **no** puede hacer cumplir, y que dependen de
vigilancia humana: la atribución efectiva en el producto final (Art. 5), que
el licenciatario no registre el diseño como marca propia (Art. 6.2), y el
reparto interno de la contraprestación (Art. 7).
