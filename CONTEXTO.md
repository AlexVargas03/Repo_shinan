# SHINAN · contexto completo del proyecto

> Documento de contexto generado el 18/12/2026 a partir del grafo de conocimiento del
> repositorio (`graphify-out/`: 502 nodos, 991 aristas, 31 comunidades) más las corridas
> verificadas contra la base de pruebas. Para entender de qué va el proyecto sin leer el código.

---

## 1. Qué es SHINAN en una frase

Un catálogo y mercado de licencias para diseños textiles amazónicos —el *kené* shipibo-konibo—
donde **nadie vende un diseño: una asamblea autoriza su uso**, y esa autorización queda
publicada en una cadena pública como prueba de que existió y de que no fue alterada después.

El nombre del repositorio es `Shinan`. La rama de trabajo es `anclaje-consentimiento`.

---

## 2. La idea central, y en qué se diferencia

El reflejo habitual al oír "blockchain + diseños indígenas" es **NFT**: tokenizar la obra y
venderla. Este proyecto **rechaza eso explícitamente**, por una razón de fondo:

- Un NFT modela **propiedad transferible de un objeto único**. El kené no es eso. Es un
  repertorio gráfico **colectivo**, que una comunidad no quiere vender sino **prestar bajo
  condiciones**.
- Vender un token de un diseño comunal crea exactamente el problema que se busca evitar:
  un dueño individual con derecho a revender.

Por eso el modelo es **consentimiento, no titularidad**. Lo que se registra no es "esta obra
es de X", sino "**la asamblea de X autorizó este uso concreto, con estas condiciones, en esta
fecha**". La cadena actúa de **notario**, no de registro de propiedad ni de mercado.

### La frase que resume el diseño técnico

> **Postgres es la fuente de verdad. La cadena solo publica huellas de 32 bytes.**

No hay contrato inteligente. No hay IPFS. No hay token. La Edge Function publica la raíz de
Merkle del día como **calldata** de una transacción común y corriente. Todo lo demás —los
datos, las reglas, los permisos— vive en Postgres (Supabase).

---

## 3. Arquitectura

```
Navegador (React 19 + Vite 6, PWA)
  ├─ Borradores locales en IndexedDB + cola offline  → store.js, offline.mjs
  ├─ Verificación en el propio navegador             → verify.js, record.js, anchor.js
  └─ Supabase JS (clave publicable)                  → anon.js
        │
Postgres (Supabase)  ◀── FUENTE DE VERDAD
  ├─ Datos y reglas: designs, requests, communities, delegates, ownership,
  │                  actas, sector_rules, signatures, revocations, decisions
  ├─ Invariantes como triggers y funciones SECURITY DEFINER
  └─ Hojas de consentimiento: consent_leaves → anchors
        │  (pg_cron 05:00 + pg_net, secreto en Supabase Vault)
        ▼
Edge Function `anchor` (Deno + viem 2.21.55)
  └─ publica UNA raíz de Merkle (32 bytes) como calldata en Base Sepolia (chain id 84532)
```

**Nodos más conectados del grafo** (las abstracciones reales del sistema, por grado):
`public.designs` (25) · `public.requests` (24) · `App()` (22) · `passportPath()` (17) ·
`public.delegates` (17) · `public.ownership` (14) · `public.sector_rules` (13) ·
`public.actas` (12) · `public.communities` (12) · `public.framework_guard()` (11).

Que `designs` y `requests` encabecen la lista confirma la forma del dominio: **la unidad de
trabajo no es la obra sola, es la obra más la solicitud de uso**.

---

## 4. Las seis migraciones (orden obligatorio)

`sqlbundle.mjs` las concatena en este orden en `migracion-shinan.sql`. El orden importa:
cada una asume las anteriores.

| # | Archivo | Qué introduce |
|---|---|---|
| 1 | `schema.sql` | Tablas base: `designs`, `requests`, `ownership`, `signatures`. Invariantes de doble firma. |
| 2 | `community.sql` | `communities`, perfiles, `delegates` (miembro ↔ colectivo), `decisions`. |
| 3 | `anchor.sql` | `consent_leaves`, `anchors`, `leaf_hash()`, `record_leaf()`, `public_payload()`, `verify_simulation()`. |
| 4 | `acreditacion.sql` | `actas`, `platform_flags`, `register_acta()`, `acta_quorum()`, `set_framework()`, `accredit()`, `framework_guard()`. |
| 5 | `registro.sql` | `acta_preimage()`, `framework_preimage()`, `collective_record()`: publica el acta y el reglamento en el pasaporte. |
| 6 | `comision.sql` | Columnas `platform_fee_*` en `sector_rules`, `platform_fee()`, `platform_fee_default()`. |

`anchor-cron.sql` **no entra al bundle**: configura `pg_cron` para el anclaje diario y se
aplica aparte. **Todavía no se ha programado** — el anclaje sigue siendo manual.

### Una restricción de diseño que no se puede romper

Las columnas `platform_fee_bps`, `platform_fee_min` y `platform_fee_cap` **no tienen `DEFAULT`**,
y el grupo es todo-o-nada dentro de la preimagen. La razón: poner `default 1500` escribiría
1500 en las filas existentes, lo que **cambiaría su preimagen y rompería la prueba de un
reglamento ya anclado**. `concat_ws` omite los nulos, así que una fila sin comisión produce
exactamente los mismos bytes que antes de la migración. Hay una prueba dedicada a esto.

---

## 5. Cómo funciona el anclaje, concretamente

### Hojas (`consent_leaves`)
Cada hecho que merece prueba se vuelve una **hoja**: una cadena de texto canónica (la
*preimagen*) y su SHA-256. Siete tipos:

| Tipo de hoja | Qué prueba |
|---|---|
| `approval` | El representante aprobó la cotización |
| `author_reply` | El autor respondió a esa aprobación |
| `license` | La licencia emitida, **con importe** (privada) |
| `license_public` | La misma licencia **sin importe** (enlace público) |
| `revocation` | La licencia fue revocada |
| `acta` | El acta de asamblea del colectivo |
| `reglamento` | El marco de uso aprobado por esa asamblea |

### Árbol y raíz
- Hoja: `sha256(0x00 ‖ preimagen)` — prefijo de **separación de dominio**.
- Nodo interno: `sha256(0x01 ‖ izq ‖ der)`.
- Hojas ordenadas; nodo impar se promueve al nivel superior.
- Los prefijos `0x00`/`0x01` impiden que una hoja se haga pasar por un nodo interno.

La raíz del lote del día es lo único que se publica. Cada hoja guarda su **prueba de Merkle**
(la ruta de hermanos hasta la raíz), de modo que cualquiera puede recalcular la raíz desde su
hoja y compararla con la que está en la cadena.

### Verificación en el navegador
`verify.js` y `record.js` **recalculan la preimagen desde los datos vivos** y la comparan con
la hoja anclada. Tres estados de sello:

- 🟢 **ANCLADO EN CADENA** — la preimagen recalculada cuadra con la hoja, y la hoja sube a la raíz publicada.
- ⚪ **PENDIENTE** — la hoja existe pero su lote aún no se ancló.
- 🔴 **LOS DATOS NO COINCIDEN CON LO ANCLADO** — alguien cambió un dato después de anclar.

El sello rojo es el punto fino: solo se puede reproducir **mutando los datos en origen**, porque
los triggers `two_keys` y `sector_review` escuchan únicamente el campo `status`. Es decir: el
sistema no puede simular su propia falla, lo que hace la prueba creíble.

---

## 6. Los invariantes que el sistema hace cumplir

Estos viven en la base, no en el frontend, y por eso no se pueden saltar desde la interfaz:

1. **Doble firma** (`two_keys_required` + `signatures`): hacen falta **dos autorizaciones
   separadas** —representante y autor— para que una licencia exista.
2. **Tres cuentas distintas** (`separate_buyer`): autor, representante y comprador no pueden
   ser la misma persona.
3. **Reglas de sector** (`sector_rules`): tarifa mínima, meses máximos, rubros vetados
   (lista roja), usos prohibidos, atribución obligatoria, sublicencia permitida o no, vigencia.
4. **`framework_guard()`**: impide emitir licencias fuera del marco aprobado por la asamblea.
5. **Importe no expuesto**: la hoja `license_public` del enlace compartible **omite el monto**;
   solo se publica la tarifa mínima del colectivo, nunca lo que pagó un comprador concreto.
6. **Las muestras `demo0`–`demo5` nunca se anclan**: no tienen consentimiento real detrás.
   Anclarlas sería producir prueba de algo que no ocurrió.
7. **Fuera de marco se marca, no se rechaza** (`requests.needs_assembly`): una solicitud que
   excede el reglamento no desaparece; queda señalada para que la asamblea la vea.

---

## 7. El procedimiento formal para las comunidades

Esta es la capa que convierte un prototipo en algo aplicable a un piloto real. Un colectivo
no "se registra": presenta un **expediente de acreditación**.

### El expediente
- **Acta de Asamblea General** (hay plantilla: `modelos/acta-asamblea.md`), con padrón de
  comuneros hábiles y quórum consignados.
- **Vigencia de poderes** de la junta directiva (SUNARP, Libro de Comunidades Campesinas y Nativas).
- **Código BDPI** del pueblo.
- **Carta de la federación** (ORAU, FECONAU, AIDESEP).

### El Reglamento de Uso
`modelos/reglamento-uso.md` es la plantilla, y **cada artículo mapea a un campo de la base**:

| Artículo | Campo que lo hace cumplir |
|---|---|
| Art. 3 · Clasificación de los diseños | `designs.sensitivity` |
| Art. 4 · Condiciones mínimas | `sector_rules.min_fee`, `max_months` |
| Art. 5 · Atribución obligatoria | `sector_rules.attribution_required` |
| Art. 6 · Prohibiciones | `sector_rules.sublicense_allowed`, `forbidden_uses` |
| Art. 7 · Distribución de la contraprestación | `sector_rules.platform_fee_bps` |
| Art. 8 · Dos autorizaciones separadas | `signatures` + `two_keys` |
| Art. 9 · Revocación | `revocations`, `verify_simulation()` |
| Art. 11 · Vigencia | `sector_rules.valid_until` |

El acta y el reglamento **también se anclan** (hojas `acta` y `reglamento`), y se publican en
la ficha pública del colectivo vía `collective_record()`. Así el comprador puede comprobar
que las reglas que se le aplican son las que la asamblea aprobó, no las que la plataforma dijo.

### Marco legal citado
DL 22175 · Directiva 05-2013-SUNARP/SN · Ley 29733 de Protección de Datos Personales ·
**Res. 1724-2012-SUNARP-TR** (mayoría calificada para actos de disposición).

> ⚠️ **Pregunta legal abierta**: si la autorización de uso cuenta como acto de disposición,
> exigiría **mayoría calificada**, no mayoría simple. Por eso el sistema **guarda los datos de
> quórum y padrón** en vez de solo un "aprobado": para poder demostrar cualquiera de las dos
> lecturas. Esto debe resolverse con un abogado antes del primer registro real.

`platform_flags.require_accreditation` viene **desactivada** de fábrica: la acreditación se
puede exigir cuando el piloto esté listo, sin tocar código.

---

## 8. El modelo de negocio y la comisión

- **La comunidad recibe íntegro** lo que cotizó. La plataforma **no descuenta** del pago al colectivo.
- La comisión **la paga el comprador por separado**, sumada al monto de la comunidad. Esto es
  deliberado: así los porcentajes del Art. 7 se aplican sobre el monto completo.
- **Valores por defecto**: `1500` bps = **15 %**, piso **S/150**, tope **S/900**.
- La comisión **vive en `sector_rules`**, es decir **dentro del reglamento aprobado por la
  asamblea** y dentro de la preimagen anclada — no es un número del frontend que la plataforma
  pueda cambiar sin que se note.

### Por qué 15 % y no 20 %
Comparables revisados: Patternbank cobra 50 %; Etsy ~10–11 % efectivo; Bandcamp 15 %→10 %;
sociedades de gestión: DACS 15 %, ASCAP ~10 %, BMI 3,6 % internacional; centros de arte
aborigen australianos 40/60. Un 20 % sobre un intermediario que **no asume el costo de
producción** quedaba en el extremo alto; 15 % con piso y tope es defendible frente a una
asamblea y frente a un jurado.

### Realismo de la rentabilidad (análisis en PDF aparte)
Para facturar US$100k/año con una comisión media de ~S/300 harían falta **~1.250 licencias al
año ≈ 5 por día hábil**. Referencias que conviene tener presentes:

- **Tess.Design cerró en enero de 2026**: US$12.172 brutos, US$18.000 pagados en regalías,
  ~US$7.000 de pérdida neta, y **solo 6,5 % de los artistas invitados se sumaron**.
- **Local Contexts / Mukurtu** nunca monetizaron: viven de subvenciones desde 2010.
- Exportación peruana de artesanía: **US$39,2 M en 2025** (ADEX, −0,8 %).
- El **Pasaporte Digital de Producto** de la UE **aún no es obligatorio**: acto delegado textil
  hacia finales de 2027, obligaciones 2028–2030.

Conclusión honesta: el valor del proyecto a corto plazo está en el **procedimiento de
consentimiento verificable**, no en el volumen de comisiones.

---

## 9. Qué está realmente desplegado y verificado

**Proyecto de pruebas**: `bdkzkvnufwfjalndbjdt` (`shinan-pruebas`).
⚠️ **Nunca aplicar migraciones al proyecto de producción** `gauapzfyayqlrxicylue`.

Corrida verificada del **18/12/2026**:

- **3 anclas reales** en Base Sepolia (ids 3, 4, 5).
- Ancla 5: raíz `39fe09be…8698`, tx `0xd9974f4e…e9e8`, minada a las 20:40.
- 4 hojas bajo esa ancla: 2 `acta`, 1 `reglamento`, 1 `approval`, cada una con 2 pasos de prueba.
- Preimagen del acta recalculada en SQL: `hoja_guardada === hoja_recalculada` = `cf48aa16…732e`.
- Pruebas de Merkle reales: el acta **sube a la raíz publicada**; el acta **con un bit cambiado
  es rechazada**.
- Demo completa de punta a punta con **tres cuentas distintas**, licencia emitida, sello verde.
- Pruebas: `npm test` 31/31 · `test:sql` · `test:acreditacion` · `test:registro` ·
  `test:comision` (30 comprobaciones) · `npm run build` en verde.

### ⚠️ Advertencia sobre la red de pruebas
Base Sepolia es una **testnet**. Ropsten, Rinkeby y Goerli fueron apagadas. **Un anclaje en
testnet no tiene garantía de permanencia.** Para un piloto real hay que pasar a **Base mainnet**
(chain id 8453). El costo por anclaje es de céntimos, así que el obstáculo no es económico.

---

## 10. Qué NO protege esto (decirlo siempre)

El propio `ANCLAJE.md` lo declara, y conviene repetirlo ante cualquier evaluador:

- **El anclaje prueba existencia e integridad en el tiempo. Nada más.**
- **No prueba consentimiento informado**: prueba que alguien firmó, no que entendió.
- **No prueba mandato**: que el representante estuviera legitimado lo sostiene el expediente
  (SUNARP, acta, federación), no la cadena.
- **No prueba pago**.
- **No impide la copia.** Alguien puede fotografiar un textil y estamparlo igual. Lo que da es
  **prueba fechada y verificable** para reclamar después.
- El reglamento nombra **tres cosas que el sistema no puede hacer cumplir**: la atribución
  efectiva en el producto final, que el licenciatario no registre el diseño como marca, y el
  reparto interno de los ingresos dentro de la comunidad.

---

## 11. Lo que falta

| Pendiente | Estado |
|---|---|
| Aplicar `comision.sql` a `shinan-pruebas` | Escrita y probada, **no aplicada** |
| Programar el cron (`anchor-cron.sql`) | **Nunca ejecutado**; el anclaje es manual |
| Autenticar `gh` como Alex y subir | **4 commits locales sin publicar** |
| Resolver la mayoría calificada con un abogado | Abierto |
| Pasar de Base Sepolia a Base mainnet | Pendiente para el piloto |
| Extraer las 14 imágenes de muestra al grafo | Omitidas a propósito (fotos decorativas) |

---

## 12. Mapa de archivos

### Lógica pura (con pruebas)
`anchor.js` (Merkle: `leafHash`, `nodeHash`, `buildTree`, `proofFor`, `verifyProof`) ·
`record.js` (preimágenes de acta y reglamento, `split()` de la comisión) ·
`passport.js` (rutas y QR del pasaporte) · `ruta.js` (los 6 pasos del recorrido de un diseño) ·
`pricing.js` (fórmula piloto) · `publication.js` · `sectors.js` · `verify.js`

### Interfaz
`main.jsx` (shell y onboarding) · `Studio.jsx` · `Editor.jsx` · `Buyer.jsx` · `License.jsx` ·
`Community.jsx` · `Restrictions.jsx` · `PassportView.jsx` · `RutaView.jsx`

> Convención: la lógica va en `nombre.js` y su vista en `NombreView.jsx`. **No** nombrar
> `Ruta.jsx` junto a `ruta.js`: en Windows la resolución ignora mayúsculas y rompe el build.

### Datos y pruebas
6 migraciones + `anchor-cron.sql` · `*.pgtest.mjs` (PGlite, Postgres en WASM) ·
`*.test.js` (node:test) · `sqlbundle.mjs`

### Documentos
`README.md` · `ANCLAJE.md` (el anclaje y sus límites) · `ACREDITACION.md` (el procedimiento) ·
`DEMO.md` (guión de la demo) · `modelos/acta-asamblea.md` · `modelos/reglamento-uso.md`

---

## 13. El grafo de conocimiento

Construido con graphify. Sale: `graphify-out/graph.html` (interactivo),
`GRAPH_REPORT.md` (auditoría), `graph.json` (datos).

- **502 nodos, 991 aristas, 31 comunidades.** 337 nodos del AST (código y SQL) + 160 semánticos
  (documentos e ilustraciones). Cero ciclos de importación.
- Las comunidades más cohesionadas son las de dominio, no las de código: *Distribución de la
  contraprestación* (1.00), *Prohibiciones al licenciatario* (1.00), *Vigencia del reglamento*
  (1.00), *Corrida verificada en Base Sepolia* (0.60).

### Las conexiones que el grafo encontró solo
El hallazgo más útil: el grafo enlazó de forma independiente el lenguaje jurídico de las
plantillas con los mecanismos técnicos, sin que nadie se lo indicara.

- «Raíz Merkle anclada» ↔ «Código de 32 bytes publicado en la cadena» (DEMO ↔ acta)
- «`two_keys`» ↔ «Dos autorizaciones separadas (Art. 8)» (DEMO ↔ reglamento)
- «`separate_buyer`» ↔ «`signatures` + `actas`»
- «Sello rojo LOS DATOS NO COINCIDEN» ↔ «Retiro de un diseño y prueba que deja de cuadrar»

Eso es la validación de que **el acta y el código dicen lo mismo**: el documento que firma la
asamblea y la regla que corre en la base son la misma regla, expresada dos veces.

### Avisos de salud del grafo (benignos)
8 aristas con extremo colgante (referencias a símbolos externos) y 49 colapsadas: varias
lecturas `reads_from` entre el mismo par de tablas en líneas distintas, que un grafo no
dirigido funde en una sola.
