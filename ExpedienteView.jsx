// Pantalla del expediente de registro. Tres zonas en escritorio: el riel de
// secciones, la seccion activa y la vista previa del pasaporte. En movil es
// una seccion por pantalla y el riel se vuelve barra de progreso.
//
// Se llama ExpedienteView y no Expediente porque en Windows la resolucion de
// modulos ignora mayusculas y "./Expediente" cargaria expediente.js.
import React from "react";
import { Check, Camera, Anchor, AlertCircle } from "lucide-react";
import { SECCIONES, VOCAB, TECNICAS, LENGUAS } from "./expediente";
import "./expediente.css";

// --- Campos ---------------------------------------------------------------
// La barra vertical separa los campos de la preimagen; si entrara en uno, dos
// fichas distintas podrian producir la misma cadena. Se filtra al escribir en
// vez de rechazar al guardar, para que nadie pierda lo redactado.
const sinBarra = (v) => v.replace(/\|/g, "");

export const Texto = ({ etiqueta, valor, set, max = 80, ayuda, ...r }) => (
  <label className="campo">
    <span className="et">{etiqueta}</span>
    {ayuda && <span className="ayuda">{ayuda}</span>}
    <input
      maxLength={max}
      value={valor || ""}
      onChange={(e) => set(sinBarra(e.target.value))}
      {...r}
    />
  </label>
);

export const Area = ({ etiqueta, valor, set, max = 600, ayuda }) => (
  <label className="campo">
    <span className="et">{etiqueta}</span>
    {ayuda && <span className="ayuda">{ayuda}</span>}
    <textarea
      maxLength={max}
      value={valor || ""}
      onChange={(e) => set(sinBarra(e.target.value))}
    />
    <span className="cuenta">
      {(valor || "").length} / {max}
    </span>
  </label>
);

export const Elegir = ({ etiqueta, valor, set, opciones, vacio, ayuda }) => (
  <label className="campo">
    <span className="et">{etiqueta}</span>
    {ayuda && <span className="ayuda">{ayuda}</span>}
    <select value={valor || ""} onChange={(e) => set(e.target.value)}>
      {vacio && <option value="">{vacio}</option>}
      {Object.entries(opciones).map(([k, v]) => (
        <option key={k} value={k}>
          {v}
        </option>
      ))}
    </select>
  </label>
);

// Varias opciones de un vocabulario cerrado. Casillas y no un desplegable
// multiple: en un telefono el desplegable multiple es casi inusable.
export const Varias = ({ etiqueta, valores = [], set, opciones, ayuda }) => (
  <fieldset className="campo varias">
    <legend className="et">{etiqueta}</legend>
    {ayuda && <span className="ayuda">{ayuda}</span>}
    <div className="casillas">
      {Object.entries(opciones).map(([k, v]) => {
        const puesto = valores.includes(k);
        return (
          <label key={k} className={"casilla" + (puesto ? " si" : "")}>
            <input
              type="checkbox"
              checked={puesto}
              onChange={() =>
                set(puesto ? valores.filter((x) => x !== k) : [...valores, k])
              }
            />
            {v}
          </label>
        );
      })}
    </div>
  </fieldset>
);

// --- Autores --------------------------------------------------------------
// Nombre y rol van siempre los dos: la preimagen los une con ':' y 'Rosa:' no
// puede significar lo mismo que 'Rosa'. Por eso el rol trae valor por defecto.
export function Autores({ lista = [], set }) {
  const cambiar = (i, x) =>
    set(lista.map((a, j) => (i === j ? { ...a, ...x } : a)));
  return (
    <fieldset className="campo">
      <legend className="et">Quiénes la hicieron</legend>
      <span className="ayuda">
        Puede ser más de una persona. El rol ayuda a que el crédito sea exacto.
      </span>
      {lista.map((a, i) => (
        <div className="autor" key={i}>
          <input
            placeholder="Nombre y apellido"
            maxLength={60}
            value={a.name || ""}
            onChange={(e) =>
              cambiar(i, { name: e.target.value.replace(/[|;:]/g, "") })
            }
          />
          <select
            value={a.role || "tejedora"}
            onChange={(e) => cambiar(i, { role: e.target.value })}
          >
            {Object.entries(VOCAB.rol).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="quitar"
            aria-label={"Quitar a " + (a.name || "esta persona")}
            onClick={() => set(lista.filter((_, j) => j !== i))}
          >
            ×
          </button>
        </div>
      ))}
      {lista.length < 12 && (
        <button
          type="button"
          className="pill"
          onClick={() => set([...lista, { name: "", role: "tejedora" }])}
        >
          + Añadir persona
        </button>
      )}
    </fieldset>
  );
}

// --- Fotos ----------------------------------------------------------------
export function Fotos({ fotos = {}, principal, subir, ocupado }) {
  return (
    <div className="fotos">
      {Object.entries(VOCAB.foto).map(([slot, nombre]) => {
        const img = slot === "completa" ? principal : fotos[slot];
        return (
          <label key={slot} className={"ranura" + (img ? " con" : "")}>
            {img ? (
              <img src={img} alt={nombre} />
            ) : (
              <span className="icono">
                <Camera aria-hidden="true" />
              </span>
            )}
            <span className="nombre">{nombre}</span>
            {slot === "completa" && <span className="obligatoria">Obligatoria</span>}
            <input
              hidden
              type="file"
              accept="image/*"
              disabled={ocupado}
              onChange={(e) => subir(e.target.files[0], slot)}
            />
          </label>
        );
      })}
    </div>
  );
}

// --- Medidor de nivel -----------------------------------------------------
export function Medidor({ estado }) {
  const { nivel, nombre, ancla, siguiente } = estado;
  return (
    <div className={"medidor n" + nivel} role="status">
      <div className="barras" aria-hidden="true">
        {[1, 2, 3].map((n) => (
          <i key={n} className={n <= nivel ? "si" : ""} />
        ))}
      </div>
      <strong>{nombre}</strong>
      <span className="de">nivel {nivel} de 3</span>
      {ancla ? (
        <p className="anclable">
          <Anchor aria-hidden="true" /> El expediente está completo y puede
          anclarse en la cadena.
        </p>
      ) : (
        <p className="pendiente">
          <AlertCircle aria-hidden="true" /> Para el siguiente nivel falta{" "}
          {siguiente.map((x) => x.texto).join(", ")}.
        </p>
      )}
    </div>
  );
}

// --- Riel de secciones ----------------------------------------------------
export function Riel({ activa, ir, falta }) {
  const pendientes = (id) => falta.filter((x) => x.seccion === id).length;
  return (
    <nav className="riel" aria-label="Secciones del expediente">
      <ol>
        {SECCIONES.map((s) => {
          const n = pendientes(s.id);
          const esta = s.id === activa;
          return (
            <li key={s.id}>
              <button
                type="button"
                className={"paso" + (esta ? " activa" : "") + (n ? "" : " lista")}
                aria-current={esta ? "step" : undefined}
                onClick={() => ir(s.id)}
              >
                <span className="letra" aria-hidden="true">
                  {n ? s.letra : <Check />}
                </span>
                <span className="texto">
                  <strong>{s.titulo}</strong>
                  <small>{s.actor}</small>
                </span>
                {n > 0 && (
                  <span className="faltan" title={n + " campos por llenar"}>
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

// --- Vista previa del pasaporte ------------------------------------------
// Muestra la ficha como la vera quien escanee el QR. Que se arme a la vista
// mientras se escribe es lo que convierte el formulario en un expediente:
// la persona ve que esta construyendo un documento, no llenando casillas.
export function Vista({ d, f = {}, fotos = {}, estado }) {
  const credito = (f.authors || [])
    .filter((a) => a.name)
    .map((a) => `${a.name} (${VOCAB.rol[a.role] || a.role})`)
    .join(" · ");
  return (
    <aside className="vista" aria-label="Vista previa del pasaporte">
      <p className="rotulo">Así se verá el pasaporte</p>
      <div className="tarjeta">
        {d.photo ? (
          <img className="portada" src={d.photo} alt="" />
        ) : (
          <div className="portada vacia" />
        )}
        <div className="cuerpo">
          <h4>{d.title || "Sin nombre todavía"}</h4>
          {f.native_name && <p className="nativo">{f.native_name}</p>}
          <p className="meta">
            {[d.technique, d.region, f.people].filter(Boolean).join(" · ") ||
              "Técnica · Región · Pueblo"}
          </p>
          {f.motif && (
            <p className="motivo">
              <strong>Motivo:</strong> {f.motif}
            </p>
          )}
          {f.meaning && <p className="sentido">{f.meaning}</p>}
          {credito && <p className="credito">{credito}</p>}
          {f.learned_from && (
            <p className="linaje">Aprendido de {f.learned_from}</p>
          )}
          {(f.dyes || []).length > 0 && (
            <p className="materia">
              {(f.dyes || []).map((k) => VOCAB.tinte[k] || k).join(", ")}
            </p>
          )}
          <div className="miniaturas">
            {Object.keys(VOCAB.foto)
              .map((s) => (s === "completa" ? d.photo : fotos[s]))
              .filter(Boolean)
              .map((src, i) => (
                <img key={i} src={src} alt="" />
              ))}
          </div>
          <p className={"sello " + (estado.ancla ? "verde" : "gris")}>
            {estado.ancla
              ? "Listo para anclar en la cadena"
              : "Sin anclar · " + estado.nombre}
          </p>
        </div>
      </div>
    </aside>
  );
}

export { SECCIONES, VOCAB, TECNICAS, LENGUAS };
