// Pantalla del registro de marcas. Cuatro pasos: la empresa, quien firma, los
// documentos y la revision.
//
// Se llama MarcaView y no Marca porque en Windows la resolucion de modulos
// ignora mayusculas y "./Marca" cargaria marca.js.
//
// El cuarto paso no es un tramite: es donde la plataforma dice en voz alta
// que "verificada" significa que una persona miro unos documentos, y no que
// alguien llamo a SUNAT. Ese texto esta en la pantalla, no solo en un
// comentario del SQL, porque es a la marca y a la comunidad a quienes les
// cambia la lectura.
import React from "react";
import {
  Check,
  Building2,
  UserCheck,
  FileText,
  ShieldCheck,
  AlertCircle,
  Upload,
  Trash2,
  Clock,
  CircleSlash,
} from "lucide-react";
import {
  PASOS,
  REQUISITOS,
  PAISES,
  TIPOS_ID,
  TAMANOS,
  CARGOS,
  DOCUMENTOS,
  DOCUMENTOS_EXIGIDOS,
  ESTADOS,
  ALCANCE_VALIDACION,
  normalizarTaxId,
  idFiscalValido,
  correoValido,
  avance,
  pendientesDe,
} from "./marca";
import { sectors } from "./sectors";
import "./marca.css";

const ICONOS = {
  identidad: Building2,
  representante: UserCheck,
  documentos: FileText,
  revision: ShieldCheck,
};

// Icono por tono del estado. El color nunca viaja solo: un sello verde y uno
// rojo tienen que distinguirse sin ver el color.
const SELLOS = {
  verde: ShieldCheck,
  ambar: Clock,
  rojo: CircleSlash,
  gris: AlertCircle,
};

// --- Campos ---------------------------------------------------------------

export const Texto = ({ etiqueta, valor, set, max = 160, ayuda, error, ...r }) => (
  <label className="campo">
    <span className="et">{etiqueta}</span>
    {ayuda && <span className="ayuda">{ayuda}</span>}
    <input
      maxLength={max}
      value={valor || ""}
      aria-invalid={error ? "true" : undefined}
      onChange={(e) => set(e.target.value)}
      {...r}
    />
    {error && (
      <span className="malo" role="alert">
        <AlertCircle aria-hidden="true" /> {error}
      </span>
    )}
  </label>
);

export const Elegir = ({ etiqueta, valor, set, opciones, vacio, ayuda }) => (
  <label className="campo">
    <span className="et">{etiqueta}</span>
    {ayuda && <span className="ayuda">{ayuda}</span>}
    <select value={valor || ""} onChange={(e) => set(e.target.value)}>
      {vacio && <option value="">{vacio}</option>}
      {(Array.isArray(opciones)
        ? opciones.map((o) => [o, o])
        : Object.entries(opciones)
      ).map(([k, v]) => (
        <option key={k} value={k}>
          {v}
        </option>
      ))}
    </select>
  </label>
);

// --- Medidor de avance ----------------------------------------------------

export function Medidor({ estado }) {
  const { hechos, total, completo, falta } = estado;
  const e = ESTADOS[estado.estado] || ESTADOS.borrador;
  const Sello = SELLOS[e.tono] || AlertCircle;
  return (
    <div className={"marca-medidor " + e.tono} role="status">
      <p className="sello">
        <Sello aria-hidden="true" /> <strong>{e.nombre}</strong>
      </p>
      <p className="dice">{e.dice}</p>
      <div
        className="barra"
        role="progressbar"
        aria-valuenow={hechos}
        aria-valuemin={0}
        aria-valuemax={total}
        aria-label={`${hechos} de ${total} datos del expediente`}
      >
        <i style={{ width: `${(hechos / total) * 100}%` }} />
      </div>
      <p className="cuenta">
        {hechos} de {total} datos
        {!completo && (
          <>
            {" · "}
            falta {falta[0].texto}
          </>
        )}
      </p>
    </div>
  );
}

// --- Riel de pasos --------------------------------------------------------

export function Riel({ activo, ir, falta }) {
  return (
    <nav className="marca-riel" aria-label="Pasos del registro de la marca">
      <ol>
        {PASOS.map((p) => {
          const n = pendientesDe(p.id, falta);
          const esta = p.id === activo;
          const Icono = ICONOS[p.id];
          // El cuarto paso no tiene datos que llenar, asi que nunca se marca
          // como hecho: un visto verde ahi diria que el expediente ya se
          // presento, que es justo lo que falta por hacer.
          const sePuedeCompletar = REQUISITOS.some(([paso]) => paso === p.id);
          const hecho = sePuedeCompletar && n === 0;
          return (
            <li key={p.id}>
              <button
                type="button"
                className={"paso" + (esta ? " activo" : "") + (hecho ? " listo" : "")}
                aria-current={esta ? "step" : undefined}
                onClick={() => ir(p.id)}
              >
                <span className="marco" aria-hidden="true">
                  {hecho ? <Check /> : <Icono />}
                </span>
                <span className="texto">
                  <strong>{p.titulo}</strong>
                  <small>{p.actor}</small>
                </span>
                {n > 0 && (
                  <span className="faltan" title={n + " datos por llenar"}>
                    {n}
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

// --- Paso 1 · La empresa --------------------------------------------------

export function Identidad({ m, set }) {
  const kind = m.tax_id_kind || "";
  // El aviso aparece solo cuando hay algo escrito y no cuadra: senalar en rojo
  // un campo que todavia no se ha tocado es regañar antes de tiempo.
  const malId =
    m.tax_id && kind && !idFiscalValido(kind, m.tax_id)
      ? kind === "ruc"
        ? "Ese RUC no es válido: revise los once dígitos."
        : "Ese identificador no tiene una forma reconocible."
      : null;
  return (
    <>
      <Texto
        etiqueta="Razón social"
        ayuda="Como figura en la ficha RUC o en el registro fiscal del país."
        valor={m.legal_name}
        set={(v) => set({ legal_name: v })}
      />
      <Texto
        etiqueta="Nombre comercial"
        ayuda="Solo si es distinto de la razón social."
        valor={m.trade_name}
        max={120}
        set={(v) => set({ trade_name: v })}
      />
      <div className="par">
        <Elegir
          etiqueta="País"
          valor={m.country}
          vacio="Elija un país"
          opciones={PAISES}
          set={(v) => set({ country: v })}
        />
        <Elegir
          etiqueta="Tipo de identificador fiscal"
          valor={kind}
          vacio="Elija el tipo"
          opciones={TIPOS_ID}
          set={(v) => set({ tax_id_kind: v })}
        />
      </div>
      <Texto
        etiqueta="Identificador fiscal"
        ayuda={
          kind === "ruc"
            ? "Once dígitos. Se comprueba el dígito verificador."
            : "Se guarda sin espacios ni guiones."
        }
        valor={m.tax_id}
        max={20}
        inputMode={kind === "ruc" ? "numeric" : undefined}
        error={malId}
        set={(v) => set({ tax_id: normalizarTaxId(v) })}
      />
      <div className="par">
        <Elegir
          etiqueta="Sector"
          valor={m.sector}
          vacio="Elija un sector"
          opciones={sectors}
          set={(v) => set({ sector: v })}
        />
        <Elegir
          etiqueta="Tamaño de la empresa"
          valor={m.size}
          vacio="Elija un tamaño"
          opciones={TAMANOS}
          set={(v) => set({ size: v })}
        />
      </div>
      <Texto
        etiqueta="Dirección"
        valor={m.address}
        max={200}
        set={(v) => set({ address: v })}
      />
      <Texto
        etiqueta="Sitio web"
        placeholder="https://"
        valor={m.website}
        max={200}
        set={(v) => set({ website: v })}
      />
    </>
  );
}

// --- Paso 2 · Quien firma -------------------------------------------------

export function Representantes({ lista = [], set }) {
  const cambiar = (i, x) =>
    set(lista.map((r, j) => (i === j ? { ...r, ...x } : r)));
  return (
    <>
      <p className="nota">
        Solo pedimos nombre, cargo y un medio de contacto. No pedimos documento
        de identidad, fecha de nacimiento ni dirección particular: para firmar
        una licencia no hacen falta, y lo que no se guarda no se puede filtrar.
      </p>
      {lista.map((r, i) => (
        <fieldset className="firmante" key={i}>
          <legend>Representante {lista.length > 1 ? i + 1 : ""}</legend>
          <Texto
            etiqueta="Nombre y apellidos"
            valor={r.full_name}
            max={120}
            set={(v) => cambiar(i, { full_name: v })}
          />
          <div className="par">
            <label className="campo">
              <span className="et">Cargo</span>
              <input
                list="marca-cargos"
                maxLength={80}
                value={r.position || ""}
                onChange={(e) => cambiar(i, { position: e.target.value })}
              />
            </label>
            <Texto
              etiqueta="Teléfono"
              valor={r.phone}
              max={30}
              set={(v) => cambiar(i, { phone: v })}
            />
          </div>
          <Texto
            etiqueta="Correo"
            type="email"
            valor={r.email}
            error={
              r.email && !correoValido(r.email)
                ? "Ese correo no parece completo."
                : null
            }
            set={(v) => cambiar(i, { email: v })}
          />
          <label className="acuerdo">
            <input
              type="checkbox"
              checked={!!r.powers_accredited}
              onChange={(e) =>
                cambiar(i, { powers_accredited: e.target.checked })
              }
            />
            <span>
              Declaro que esta persona tiene poder de representación vigente
              para obligar a la empresa, y adjunto el documento que lo acredita
              en el paso siguiente.
            </span>
          </label>
          <Texto
            etiqueta="El poder vence el"
            type="date"
            ayuda="Déjelo vacío si el poder no tiene fecha de vencimiento."
            valor={r.powers_until}
            set={(v) => cambiar(i, { powers_until: v })}
          />
          {lista.length > 1 && (
            <button
              type="button"
              className="pill quitar"
              onClick={() => set(lista.filter((_, j) => j !== i))}
            >
              <Trash2 aria-hidden="true" /> Quitar a{" "}
              {r.full_name || "esta persona"}
            </button>
          )}
        </fieldset>
      ))}
      <datalist id="marca-cargos">
        {CARGOS.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>
      {lista.length < 4 && (
        <button
          type="button"
          className="pill"
          onClick={() =>
            set([
              ...lista,
              { full_name: "", position: "", email: "", powers_accredited: false },
            ])
          }
        >
          + Añadir otra persona
        </button>
      )}
    </>
  );
}

// --- Paso 3 · Documentos --------------------------------------------------

// La huella se calcula en el navegador, antes de subir nada. Es lo que permite
// demostrar despues que el archivo que hay es el mismo que se reviso: sin
// ella, sustituir un PDF por otro no dejaria rastro.
export async function huella(archivo) {
  const bytes = await archivo.arrayBuffer();
  const h = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(h)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function Documentos({ docs = [], subir, quitar, ocupado }) {
  const puesto = (k) => docs.find((d) => d.kind === k);
  return (
    <>
      <p className="nota">
        Los dos primeros son obligatorios. El archivo se guarda cifrado y solo
        lo ven quien lo sube y quien revisa el expediente.
      </p>
      <ul className="papeles">
        {Object.entries(DOCUMENTOS).map(([k, nombre]) => {
          const d = puesto(k);
          const exigido = DOCUMENTOS_EXIGIDOS.includes(k);
          return (
            <li key={k} className={d ? "con" : ""}>
              <span className="marco" aria-hidden="true">
                {d ? <Check /> : <FileText />}
              </span>
              <span className="texto">
                <strong>{nombre}</strong>
                {d ? (
                  <small className="huella" title={d.sha}>
                    Huella sha256 · {String(d.sha).slice(0, 16)}…
                  </small>
                ) : (
                  <small>{exigido ? "Obligatorio" : "Opcional"}</small>
                )}
              </span>
              {d ? (
                <button
                  type="button"
                  className="pill quitar"
                  onClick={() => quitar(k)}
                >
                  <Trash2 aria-hidden="true" /> Quitar
                </button>
              ) : (
                <label className="pill subir">
                  <Upload aria-hidden="true" /> Subir
                  <input
                    hidden
                    type="file"
                    accept="application/pdf,image/*"
                    disabled={ocupado}
                    onChange={(e) =>
                      e.target.files[0] && subir(e.target.files[0], k)
                    }
                  />
                </label>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}

// --- Paso 4 · Revision ----------------------------------------------------

export function Revision({ estado, onPresentar, ocupado }) {
  const e = ESTADOS[estado.estado] || ESTADOS.borrador;
  const puede = estado.completo && ["borrador", "rechazada"].includes(estado.estado);
  return (
    <>
      <p className="nota">
        A una comunidad SHINAN le pide un acta de asamblea certificada, la
        vigencia de poderes inscrita en SUNARP y la carta de su federación. Es
        justo que a quien licencia se le pida identificarse con el mismo rigor.
      </p>
      <div className="alcance">
        <div className="si">
          <h4>
            <Check aria-hidden="true" /> Qué comprueba la plataforma
          </h4>
          <ul>
            {ALCANCE_VALIDACION.si.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        </div>
        <div className="no">
          <h4>
            <CircleSlash aria-hidden="true" /> Qué no comprueba
          </h4>
          <ul>
            {ALCANCE_VALIDACION.no.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        </div>
      </div>
      <p className="limite">
        Que un RUC tenga el dígito verificador correcto solo dice que el número
        está bien formado. El paso a <strong>verificada</strong> lo da una
        persona que revisa los documentos presentados, y queda constancia de
        quién lo hizo y qué día.
      </p>
      {!estado.completo && (
        <p className="pendiente" role="status">
          <AlertCircle aria-hidden="true" /> Falta por llenar:{" "}
          {estado.falta.map((x) => x.texto).join(", ")}.
        </p>
      )}
      <button
        type="button"
        className="pill dark"
        disabled={!puede || ocupado}
        onClick={onPresentar}
      >
        Presentar el expediente a revisión
      </button>
      {!["borrador", "rechazada"].includes(estado.estado) && (
        <p className="pendiente" role="status">
          <Clock aria-hidden="true" /> {e.dice}
        </p>
      )}
    </>
  );
}

// --- Lo que sera publico --------------------------------------------------

export function Publico({ m, estado }) {
  const e = ESTADOS[estado.estado] || ESTADOS.borrador;
  const Sello = SELLOS[e.tono] || AlertCircle;
  return (
    <aside className="marca-publico" aria-label="Lo que verá la comunidad">
      <div className="bloque">
        <p className="rotulo">Lo que verá la comunidad</p>
        <div className="tarjeta">
          <h4>{m.legal_name || "Sin razón social todavía"}</h4>
          <p className="meta">
            {[PAISES[m.country] || m.country, m.sector]
              .filter(Boolean)
              .join(" · ") || "País · Sector"}
          </p>
          <p className={"sello " + e.tono}>
            <Sello aria-hidden="true" /> {e.nombre}
          </p>
        </div>
      </div>
      <div className="bloque">
        <p className="rotulo">Lo que no sale de aquí</p>
        <ul className="reservado">
          <li>El identificador fiscal</li>
          <li>La dirección</li>
          <li>El nombre y el contacto de quien firma</li>
          <li>Los documentos del expediente</li>
        </ul>
      </div>
    </aside>
  );
}

// --- La pantalla ----------------------------------------------------------
// Funciona suelta, sin cableado: si no recibe `valor` se gobierna a si misma.
// Asi la pasada de integracion solo tiene que montarla.
export default function MarcaView({
  valor,
  onChange,
  onPresentar,
  ocupado = false,
  aviso = "",
  // Con que paso abrir. Sirve para volver al punto exacto tras un rechazo, en
  // vez de obligar a recorrer el formulario entero otra vez.
  pasoInicial = "identidad",
}) {
  const [propio, setPropio] = React.useState({
    marca: { status: "borrador" },
    reps: [{ full_name: "", position: "", email: "", powers_accredited: false }],
    docs: [],
  });
  const datos = valor || propio;
  const cambiar = (x) => (onChange || setPropio)({ ...datos, ...x });

  const [activo, setActivo] = React.useState(pasoInicial);
  const paso = PASOS.find((p) => p.id === activo) || PASOS[0];
  const Icono = ICONOS[paso.id];
  const estado = avance(datos.marca, datos.reps, datos.docs);

  const subir = async (archivo, kind) => {
    const sha = await huella(archivo);
    cambiar({
      docs: [
        ...datos.docs.filter((d) => d.kind !== kind),
        { kind, sha, storage_path: archivo.name },
      ],
    });
  };

  return (
    <div className="marca">
      <header className="cabecera">
        <div>
          <h2>Registro de la marca</h2>
          <p>
            Para solicitar una licencia hace falta decir quién es usted, con el
            mismo detalle con que se le pide a una comunidad identificar su
            diseño.
          </p>
        </div>
        <Medidor estado={estado} />
      </header>

      <div className="taller">
        <Riel activo={activo} ir={setActivo} falta={estado.falta} />

        <section className="hoja">
          <div className="encabezado">
            <span className="marco" aria-hidden="true">
              <Icono />
            </span>
            <div>
              <strong>{paso.titulo}</strong>
              <small>{paso.ayuda}</small>
            </div>
          </div>

          {activo === "identidad" && (
            <Identidad m={datos.marca} set={(x) => cambiar({ marca: { ...datos.marca, ...x } })} />
          )}
          {activo === "representante" && (
            <Representantes lista={datos.reps} set={(reps) => cambiar({ reps })} />
          )}
          {activo === "documentos" && (
            <Documentos
              docs={datos.docs}
              ocupado={ocupado}
              subir={subir}
              quitar={(k) => cambiar({ docs: datos.docs.filter((d) => d.kind !== k) })}
            />
          )}
          {activo === "revision" && (
            <Revision estado={estado} ocupado={ocupado} onPresentar={onPresentar} />
          )}

          {aviso && (
            <p className="malo" role="alert">
              <AlertCircle aria-hidden="true" /> {aviso}
            </p>
          )}

          <div className="entre">
            <button
              type="button"
              className="pill"
              disabled={PASOS[0].id === activo}
              onClick={() =>
                setActivo(PASOS[PASOS.findIndex((p) => p.id === activo) - 1].id)
              }
            >
              Anterior
            </button>
            <button
              type="button"
              className="pill dark"
              disabled={PASOS.at(-1).id === activo}
              onClick={() =>
                setActivo(PASOS[PASOS.findIndex((p) => p.id === activo) + 1].id)
              }
            >
              Siguiente
            </button>
          </div>
        </section>

        <Publico m={datos.marca} estado={estado} />
      </div>
    </div>
  );
}
