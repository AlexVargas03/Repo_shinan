import React from "react";
import { Check, X, Anchor, Lock } from "lucide-react";
import { rutaDe, siguientePaso, diasDesde, esperaTexto } from "./ruta";
import "./ruta.css";

// Dibuja el recorrido del diseño. Dos formas:
//
//   compacta  un riel de seis puntos y una linea de texto, para las tarjetas
//             de "Mis diseños", donde lo unico que se busca es "a quien le
//             toca".
//   completa  la ruta entera con actor y consecuencia por paso, para cuando
//             la autora abre la obra o esta a punto de enviarla.
//
// El riel va siempre, tambien en la forma completa: da la posicion de un
// vistazo antes de leer nada.

const MARCA = {
  hecho: <Check size={13} strokeWidth={3} />,
  rechazado: <X size={13} strokeWidth={3} />,
  bloqueado: <Lock size={11} strokeWidth={2.5} />,
};

export function Ruta({
  status,
  cultural,
  consent,
  framework,
  desde,
  motivo,
  compacta = false,
  titulo = "Ruta del registro",
}) {
  const datos = { status, cultural, consent, framework };
  const r = rutaDe(datos);
  const espera = esperaTexto(diasDesde(desde));
  const actual = r.pasos[r.indice];
  const resumen = siguientePaso(r, datos);

  const riel = (
    <ol className="riel" aria-hidden="true">
      {r.pasos.map((p) => (
        <li key={p.clave} className={p.estado}>
          <span className={"punto " + p.estado}>{MARCA[p.estado]}</span>
        </li>
      ))}
    </ol>
  );

  if (compacta)
    return (
      <div className={"ruta compacta" + (r.rechazado ? " alto" : "")}>
        {riel}
        <p>
          <b>
            {r.rechazado
              ? "Detenida en el paso 3 de 6"
              : `Paso ${r.indice + 1} de 6 · ${actual.titulo}`}
          </b>
          <br />
          {resumen}
          {espera && !r.rechazado ? " · " + espera : ""}
        </p>
      </div>
    );

  return (
    <section className={"ruta" + (r.rechazado ? " alto" : "")}>
      <small>{titulo.toUpperCase()}</small>
      {riel}
      <p className="resumen">
        <b>
          {r.rechazado
            ? "Detenida en el paso 3 de 6"
            : `Paso ${r.indice + 1} de 6 · ${actual.titulo}`}
        </b>
        <br />
        {resumen}
        {espera && !r.rechazado ? " · " + espera : ""}
      </p>
      {r.rechazado && motivo && (
        <p className="motivo">
          <b>Motivo del colectivo</b>
          <br />
          {motivo}
        </p>
      )}
      <ol className="pasos">
        {r.pasos.map((p, i) => (
          <li
            key={p.clave}
            className={p.estado + (p.incierto ? " incierto" : "")}
            aria-current={p.estado === "actual" ? "step" : undefined}
          >
            <span className={"punto " + p.estado}>
              {MARCA[p.estado] || i + 1}
            </span>
            <div>
              <h4>
                {p.titulo}
                {p.ancla && (
                  <em title="En este paso se publica una raíz en cadena">
                    <Anchor size={12} strokeWidth={2.5} /> ancla
                  </em>
                )}
              </h4>
              <small>{p.actor}</small>
              {(p.estado === "actual" || p.estado === "rechazado") && (
                <p>{p.detalle}</p>
              )}
              {p.incierto && <p className="aviso">Sin consultar todavía.</p>}
            </div>
          </li>
        ))}
      </ol>
      <p className="pie">
        {r.indice >= 5
          ? "El acta y el reglamento del colectivo ya están anclados. Cada licencia que se emita se ancla también."
          : r.indice === 4
            ? "Publicar no ancla nada. La prueba en cadena aparece cuando la asamblea fija su reglamento."
            : "Todavía no hay nada en cadena. Registrar y publicar ocurre solo en la plataforma."}
      </p>
    </section>
  );
}
