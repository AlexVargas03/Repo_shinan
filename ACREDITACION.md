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
npm run sql:bundle          # regenera migracion-shinan.sql con los cuatro archivos
```

Luego `acreditacion.sql` en el SQL Editor, después de `schema.sql`,
`community.sql` y `anchor.sql`.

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
