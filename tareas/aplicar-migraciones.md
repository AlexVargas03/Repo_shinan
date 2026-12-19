# Aplicar las migraciones que faltan · base de PRUEBA

Comprobado el 2026-12-19 contra `bdkzkvnufwfjalndbjdt` (`shinan-pruebas`).

| # | migracion | estado | se comprobo con |
|---|---|---|---|
| 1 | `schema.sql` | **ya aplicada** | tabla `designs` |
| 2 | `community.sql` | **ya aplicada** | tabla `communities` |
| 3 | `anchor.sql` | **ya aplicada** | tabla `consent_leaves` |
| 4 | `acreditacion.sql` | **ya aplicada** | tabla `actas` |
| 5 | `registro.sql` | **ya aplicada** | tabla `revocations` |
| 6 | `comision.sql` | FALTA | columna `sector_rules.platform_fee_bps` |
| 7 | `ficha.sql` | FALTA | tabla `design_record` |
| 8 | `marca.sql` | FALTA | tabla `brands` |
| 9 | `niveles.sql` | FALTA | tabla `license_tiers` |
| 10 | `cotizacion.sql` | FALTA | tabla `quote_rounds` |
| 11 | `firmas.sql` | FALTA | columna `design_record.published_by` |

**No pegues `migracion-shinan.sql`.** Ese archivo lleva las once y las cinco
primeras fallarian en el primer `create table ... designs`. Para esto esta
`migracion-pendiente.sql`, que lleva solo las seis que faltan.

**El orden no es negociable.** No es alfabetico ni cronologico: cada archivo
asume lo que dejaron los anteriores. `ficha.sql` antes que `marca.sql` porque
`brand_can_request()` mira la ficha. `niveles.sql` antes que `cotizacion.sql`
porque la cotizacion valida el territorio contra `public.territory_rank()`, que
define niveles. `firmas.sql` el ultimo porque anade columnas a `design_record`.

---

## Via A · una a una desde la terminal (recomendada)

Si una falla, sabes exactamente cual. Desde la carpeta del proyecto, en **Git
Bash** (no PowerShell: el SQL va por stdin, y como argumento se rompe en
Windows):

```bash
cat comision.sql   | npx --no-install supabase db query --remote=bdkzkvnufwfjalndbjdt --yes
cat ficha.sql      | npx --no-install supabase db query --remote=bdkzkvnufwfjalndbjdt --yes
cat marca.sql      | npx --no-install supabase db query --remote=bdkzkvnufwfjalndbjdt --yes
cat niveles.sql    | npx --no-install supabase db query --remote=bdkzkvnufwfjalndbjdt --yes
cat cotizacion.sql | npx --no-install supabase db query --remote=bdkzkvnufwfjalndbjdt --yes
cat firmas.sql     | npx --no-install supabase db query --remote=bdkzkvnufwfjalndbjdt --yes
```

Ejecutalos **de uno en uno** y espera a que termine cada uno. Cada comando
imprime primero `Target: project shinan-pruebas (bdkzkvnufwfjalndbjdt)`.
**Lee esa linea.** Si alguna vez dice otra cosa, corta ahi.

Una migracion que funciona no imprime nada util al final (son `create` y
`grant`, no `select`). Lo que importa es que no salga `ERROR`.

## Via B · pegando en el panel

1. Abre https://supabase.com/dashboard/project/bdkzkvnufwfjalndbjdt/sql/new
2. **Confirma arriba a la izquierda que el proyecto es `shinan-pruebas`.**
3. Pega el contenido de `migracion-pendiente.sql` (98 KB, 1883 lineas) y dale
   a Run.

Si el editor se atraganta con el archivo entero, pega los seis archivos de uno
en uno, en el orden de la tabla de arriba, dandole a Run entre cada uno.

---

## Comprobar que quedo

El mismo censo de testigos, ahora deberia dar `1` en las once filas:

```sql
select
 (select count(*) from pg_tables where schemaname='public' and tablename=t.nombre) existe,
 t.nombre, t.migracion
from (values
 ('designs','schema.sql'),('communities','community.sql'),('consent_leaves','anchor.sql'),
 ('actas','acreditacion.sql'),('revocations','registro.sql'),
 ('design_record','ficha.sql'),('brands','marca.sql'),
 ('license_tiers','niveles.sql'),('quote_rounds','cotizacion.sql')
) as t(nombre,migracion)
union all
select (select count(*) from information_schema.columns
 where table_name='sector_rules' and column_name='platform_fee_bps'),
 'sector_rules.platform_fee_bps','comision.sql'
union all
select (select count(*) from information_schema.columns
 where table_name='design_record' and column_name='published_by'),
 'design_record.published_by','firmas.sql';
```

Y la prueba de verdad, que es la que me importa: abre la ficha publica de una
obra en el navegador. Hasta ahora devolvia **404 sobre `design_record_public`**
y la pagina decia «No se pudo abrir la ficha». Con `ficha.sql` y `firmas.sql`
aplicadas deberia pintar el expediente.

---

## Si algo falla

- **`already exists`** en una tabla o funcion: esa migracion ya estaba, total o
  parcialmente. No la repitas; pasa a la siguiente y despues corre el censo
  para ver que falta de verdad.
- **`relation ... does not exist`**: te saltaste un archivo o cambiaste el
  orden. Mira la tabla de arriba.
- **`permission denied`**: la sesion del CLI caduco. `npx supabase login`.
- Cualquier otro ERROR: pasamelo entero. Postgres aborta la transaccion en el
  primer fallo, asi que **o entra el archivo completo o no entra nada de el**.
  No se queda a medias.

## Lo que no se toca

- **Produccion es OTRO proyecto, de otra cuenta** (su ref no se escribe en este repo publico) — `npx supabase
  projects list` solo ve `bdkzkvnufwfjalndbjdt`, asi que no hay forma de
  confundirlas desde aqui. Ninguna de estas seis se aplica en produccion.
- Nada de esto borra ni reescribe una preimagen anclada. Las seis solo anaden
  tablas, columnas y funciones. Las hojas de `consent_leaves` que ya tienen
  `anchor_id` siguen verificando igual.
