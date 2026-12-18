# Acreditación de colectivos

Cierra el hueco que el anclaje no puede cerrar: la cadena certifica con la
misma solidez un consentimiento real y uno fabricado. Lo que decide cuál es
cuál no es criptografía, son documentos.

El procedimiento no inventa papeles. Usa los que las comunidades ya producen
y el Estado peruano ya reconoce: el **acta de asamblea** y la **vigencia de
poderes de la junta directiva** inscrita en el Libro de Comunidades
Campesinas y Nativas de SUNARP (DL 22175, Directiva 05-2013-SUNARP/SN). Es la
misma vigencia de poder que Mincetur exige a una asociación de artesanos para
inscribirse en el RNA.

## Aplicar

```sh
npm run test:acreditacion   # 23 comprobaciones contra Postgres real (PGlite)
npm run test:registro       # 30 comprobaciones de la ficha pública
npm run test:comision       # 30 comprobaciones de la comisión
npm run sql:bundle          # regenera migracion-shinan.sql con los seis archivos
```

Luego, en el SQL Editor y en este orden: `schema.sql`, `community.sql`,
`anchor.sql`, `acreditacion.sql`, `registro.sql` y `comision.sql`.

**Es seguro aplicarlo sobre una base en uso.** La exigencia de acreditación
nace apagada: los colectivos que ya existen siguen operando igual. Para
encenderla, cuando haya al menos un expediente aprobado:

```sql
update public.platform_flags set enabled=true where flag='require_accreditation';
```

## Expediente

| Documento | Dónde se obtiene |
| --- | --- |
| Acta de asamblea que aprueba el ingreso y designa operador | La comunidad, certificada por juez de paz o notario |
| Vigencia de poderes de la junta directiva | SUNARP |
| Constancia de reconocimiento o código BDPI | Dirección Regional Agraria o Ministerio de Cultura |
| DNI del operador y de quienes firman | RENIEC |
| Carta de la federación | ORAU, FECONAU o AIDESEP |
| Reglamento de uso aprobado en asamblea | La comunidad |

Los modelos del acta y del reglamento están en [modelos/](modelos/).

La carta de la federación no es requisito legal. Es el que decide si el
proyecto es aceptado o resistido.

## Operar

Registrar un acta y fijar el marco, como representante:

```sql
select public.register_acta('Mi Comunidad','marco','007',current_date,
  '<sha256 de la foto del acta en hex>','juez_de_paz',48,60);

select public.set_framework('Mi Comunidad','<uuid del acta>',
  array['Publicidad'],          -- sectores bloqueados
  2000,                         -- tarifa minima en soles
  12,                           -- plazo maximo en meses
  array['casino','tabaco'],     -- usos que mandan la solicitud a asamblea
  true, false, '2027-12-31');
```

Acreditar el colectivo tras revisar el expediente. No se expone a la
aplicación: es un acto humano y corre con `service_role`.

```sql
select public.accredit('Mi Comunidad','comunidad_nativa','11007722',
  '2027-06-30','ORAU','0416');
```

## Errores que la interfaz debe traducir

| Error | Qué decirle a la persona |
| --- | --- |
| `design_not_licensable` | Este diseño está registrado como no licenciable por acuerdo de la comunidad |
| `collective_not_accredited` | El colectivo aún no completó su expediente |
| `collective_suspended` | El colectivo está suspendido |
| `powers_expired` | La vigencia de poderes de la junta venció. Hay que renovarla en SUNARP |
| `assembly_required` | Esta solicitud excede el reglamento: necesita acuerdo de asamblea |
| `fee_below_minimum` | La tarifa está por debajo del mínimo que fijó la asamblea |
| `acta_required` | Falta el acta que respalda esta decisión |

La solicitud que excede el marco **no se rechaza, se marca**
(`requests.needs_assembly`). Una comunidad no puede reunirse por cada pedido,
y rechazar en silencio le quitaría la decisión. Queda visible para que entre
como punto de agenda.

## Lo que sigue sin estar resuelto

El Tribunal Registral ha sostenido que los poderes especiales que una
comunidad nativa confiere a un representante requieren mayoría calificada de
la asamblea, no sólo acuerdo de la junta (Res. 1724-2012-SUNARP-TR).

Si licenciar un diseño es **acto de disposición**, el acta de ingreso necesita
esa mayoría. Un abogado tiene que pronunciarse antes del primer registro real.
Por eso `actas` guarda asistentes y comuneros hábiles, y `acta_quorum()`
calcula la proporción: la pregunta se puede responder después, pero el dato
hay que capturarlo desde el principio.


## La ficha pública del colectivo

`registro.sql` no cambia ningún dato ni ninguna regla: solo abre una lectura
pública de lo que ya estaba anclado. Hasta ahora el acta y el reglamento se
anclaban y no se veían en ninguna parte, de modo que quien escaneaba un QR
veía la licencia y nada del acuerdo que la sostiene.

La función `public.collective_record(team)` devuelve, sin sesión:

| Qué | De dónde sale |
| --- | --- |
| Estado de acreditación, tipo de entidad, partida SUNARP, vigencia de poderes, federación, código BDPI | `communities` |
| Reglamento de uso con su versión: tarifa mínima, plazo máximo, sectores bloqueados, usos que vuelven a asamblea, atribución, sublicencia, caducidad | `sector_rules` |
| Cada acta: tipo, número, fecha, quién la certificó, asistencia y huella del archivo | `actas` |
| Para el reglamento y para cada acta, su prueba de Merkle, la raíz y la transacción | `consent_leaves` + `anchors` |

Solo responde para colectivos con obra publicada: acompaña al catálogo, no es
un directorio de las comunidades que usan la plataforma.

**Lo que no publica:** quién registró cada acta, el uuid de ninguna persona,
los nombres de los asistentes, el importe acordado de una licencia y el
motivo escrito de una revocación.

La **tarifa mínima sí se publica**, a diferencia del importe de cada
licencia. Es una regla que la asamblea fijó, entra en la preimagen del
reglamento —sin ella la prueba no se podría recalcular— y publicarla además
protege: un comprador no puede alegar que no conocía el piso.

### La verificación se hace en el navegador

El navegador no se fía de la preimagen que le manda el servidor: la
reconstruye con lo que está mostrando en pantalla (`actaPreimage` y
`frameworkPreimage` en `record.js`) y compara. Si el servidor cambiara un
dato al vuelo, el sello deja de decir «anclado en cadena» y pasa a decir que
no coincide.

Eso obliga a que las dos implementaciones de cada preimagen —la de
`acreditacion.sql` y la de `record.js`— coincidan byte a byte.
`npm run test:registro` las compara contra Postgres real y falla si se
separan.

### La revocación deja de ser invisible

`verify_simulation` también cambia: una licencia revocada ya no se declara
vigente, y la página de verificación muestra la fecha del retiro con su
prueba. Del motivo sale solo su huella, que es lo que se ancló: basta para
comprobar el registro sin publicar lo que el colectivo escribió sobre un
comprador.

## La comisión entra al reglamento

Hasta ahora el 20 % de SHINAN estaba escrito a mano en siete sitios del
frontend y se descontaba del colectivo. `comision.sql` cambia las dos cosas.

**Se cobra al comprador.** El reglamento dice `min_fee 2000` y eso está
anclado en cadena; si la comunidad recibiera 1600, el dato publicado sería
falso. Ahora la comunidad recibe íntegro lo acordado y la empresa paga ese
importe más el servicio.

**Vive en el reglamento, no en el código.** Tres columnas nuevas en
`sector_rules`:

| Columna | Qué guarda |
| --- | --- |
| `platform_fee_bps` | Comisión en puntos básicos, 0 a 3000 (1500 = 15 %) |
| `platform_fee_min` | Piso por licencia, en soles |
| `platform_fee_cap` | Tope por licencia, en soles |

Entran en la preimagen del reglamento, así que la Asamblea las aprueba y
quedan ancladas: cualquiera puede comprobar qué cobra la plataforma por ese
colectivo y que fue aceptado. Es el punto más atacable del modelo convertido
en prueba verificable.

Se cobra con piso y tope porque el trabajo por licencia es casi fijo
—verificar un acta, revisar el quórum, anclar, sostener el registro— y no
crece con el importe. El valor por defecto es 15 % con piso de S/ 150 y tope
de S/ 900; ese tope cae justo en el 15 % de la licencia más cara que la
plataforma cotiza hoy (S/ 6000), así que todavía no recorta nada.

### Por qué no lleva DEFAULT

`add column platform_fee_bps integer default 1500` habría escrito 1500 en las
filas existentes. Eso cambia su preimagen y deja sin verificar el reglamento
que ya está anclado. Las columnas quedan nulas y el valor por defecto se
resuelve al calcular, nunca al guardar.

Por lo mismo, el grupo de la comisión se agrega **al final** de la preimagen y
es **todo o nada**: `concat_ws` omite los nulos, de modo que un reglamento sin
comisión produce exactamente la misma cadena que antes. Y con tres campos
sueltos `1500|900` sería ambiguo —bps 1500 sin piso con tope 900, o bps 1500
con piso 900 sin tope—, así que o están los tres o no está ninguno.

`npm run test:comision` aplica las cinco migraciones, ancla un reglamento y
recién entonces aplica `comision.sql` encima, para comprobar que la hoja ya
publicada sigue cuadrando. Si la preimagen cambiara un solo byte, falla.
