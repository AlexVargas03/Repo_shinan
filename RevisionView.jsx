// RevisionView.jsx · La revision de una propuesta, a pantalla completa.
//
// Antes el consejo veia cada propuesta como una tarjeta apretada dentro del
// panel, con dos botones y sin documento que leer. Aqui la propuesta ocupa
// la pantalla: la ficha en PDF a un lado (la misma que la autora puede
// abrir), los datos y la decision al otro. Tres salidas, no dos: autorizar,
// dejar en observacion con una nota, o rechazar.
//
// La vista no toca la base: recibe la propuesta por props y devuelve la
// decision por `decidir(verdict, nota)`, que main.jsx manda al RPC. Asi se
// puede ver con datos de ejemplo y probar sin servidor.
import React, { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Check, Download, ExternalLink, Eye, X } from "lucide-react";
import { dossierBlobUrl, dossierFileName } from "./dossier";
import {
  ESTADO,
  VERBO,
  estadoDe,
  validarDecision,
  fechaLarga,
} from "./revision";
import "./revision.css";

const ICONO = { approved: Check, observed: Eye, rejected: X };
const CLASE = { approved: "pill dark", observed: "pill ambar", rejected: "pill" };

export function Revision({
  design,
  autora,
  lado = "consejo",
  decidir,
  volver,
  mensaje = "",
}) {
  const [nota, setNota] = useState(design?.review_note || "");
  const [confirmando, setConfirmando] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const quien = autora || design?.autora || "Integrante de la comunidad";
  // El PDF se genera en el navegador a partir de la propuesta: no hay que
  // subir nada ni pedirlo a un servidor, y cambia solo si cambia la propuesta.
  const url = useMemo(
    () =>
      design && typeof URL !== "undefined" && URL.createObjectURL
        ? dossierBlobUrl(design, { autora: quien })
        : "",
    [design?.id, design?.review_state, design?.status, design?.review_note, design?.reviewed_at, quien],
  );
  useEffect(() => () => url && URL.revokeObjectURL(url), [url]);
  if (!design) return null;
  const estado = estadoDe(design);
  const puedeDecidir = lado === "consejo" && design.status === "pending" && decidir;
  const nombre = dossierFileName(design);

  // La pestaña nueva recibe una copia propia: la URL del iframe se revoca al
  // decidir o al volver, y una pestaña abierta con ella quedaba en blanco al
  // recargar. Esta copia no se revoca a proposito, para que siga viva.
  const abrirAparte = (e) => {
    e.preventDefault();
    window.open(dossierBlobUrl(design, { autora: quien }), "_blank", "noopener");
  };
  const pedir = (v) => {
    const e = validarDecision(v, nota);
    setError(e);
    if (!e) setConfirmando(v);
  };
  const confirmar = async () => {
    setBusy(true);
    try {
      // decidir devuelve true si la base registro la decision, o el texto del
      // error para mostrarlo aqui mismo, sin alert().
      const r = await decidir(confirmando, nota.trim());
      if (r === true) setConfirmando(null);
      else if (typeof r === "string") setError(r);
    } finally {
      setBusy(false);
    }
  };

  return (
    <article className="revision">
      <nav className="revisionBarra">
        <button type="button" className="volver" onClick={volver}>
          <ArrowLeft /> {lado === "consejo" ? "Volver al consejo" : "Volver a mi taller"}
        </button>
        <span className={"estado " + estado}>{ESTADO[estado]}</span>
      </nav>
      <header className="revisionCabecera">
        <small>PROPUESTA DE DISEÑO · {design.collective}</small>
        <h2>{design.title}</h2>
        <p>
          {quien} · {design.technique} · {design.region} · enviada el{" "}
          {fechaLarga(design.created_at)}
        </p>
      </header>
      <div className="revisionCuerpo">
        <section className="revisionPdf" aria-label="Ficha de la propuesta en PDF">
          <div className="revisionPdfBarra">
            <b>Ficha de la propuesta (PDF)</b>
            {url && (
              <>
                <a href={url} target="_blank" rel="noopener noreferrer" onClick={abrirAparte}>
                  <ExternalLink /> Abrir en pestaña nueva
                </a>
                <a href={url} download={nombre}>
                  <Download /> Descargar
                </a>
              </>
            )}
          </div>
          {url ? (
            <iframe title="Ficha de la propuesta" src={url + "#view=FitH"} />
          ) : (
            <p className="revisionSinPdf">La ficha en PDF se genera en el navegador.</p>
          )}
        </section>
        <aside className="revisionDatos">
          {design.photo && <img src={design.photo} alt={design.title} />}
          <dl>
            <dt>Técnica</dt>
            <dd>{design.technique || "—"}</dd>
            <dt>Región</dt>
            <dd>{design.region || "—"}</dd>
            <dt>Clasificación</dt>
            <dd>Verde · declarada por la autora como obra de uso público</dd>
            <dt>Consentimiento</dt>
            <dd>La autora autoriza compartir la obra con el consejo para su revisión</dd>
            {design.price ? (
              <>
                <dt>Precio de referencia</dt>
                <dd>S/ {design.price}</dd>
              </>
            ) : null}
          </dl>
          <div className="revisionRelato">
            <h3>Relato de la autora</h3>
            <p>{design.story || "La autora no añadió relato escrito."}</p>
            {design.voice && <audio controls src={design.voice} />}
          </div>
          {design.review_state && design.review_note && (
            <div className={"signal " + (estado === "approved" ? "green" : estado === "rejected" ? "red" : "")}>
              <b>{ESTADO[estado]}</b> · {fechaLarga(design.reviewed_at)}
              <br />
              {design.review_note}
            </div>
          )}
          {mensaje && (
            <p role="status" className="signal green">
              {mensaje}
            </p>
          )}
          {puedeDecidir ? (
            <form className="decision" onSubmit={(e) => e.preventDefault()}>
              <h3>Decisión del consejo</h3>
              <p>
                Lee la ficha y decide. La nota llega a la autora con la decisión;
                es obligatoria para dejar la propuesta en observación.
              </p>
              <label>
                Nota para la autora
                <textarea
                  maxLength={600}
                  value={nota}
                  disabled={busy}
                  placeholder="Qué falta, qué corregir o por qué se decide así"
                  onChange={(e) => setNota(e.target.value)}
                />
              </label>
              {error && (
                <p role="alert" className="revisionError">
                  {error}
                </p>
              )}
              {confirmando ? (
                <div className="confirmacion" role="group" aria-label="Confirmar decisión">
                  <p>
                    ¿Confirmas <b>{VERBO[confirmando].toLowerCase()}</b> «{design.title}»?
                    {confirmando === "approved"
                      ? " La obra pasará al catálogo con las condiciones del reglamento."
                      : confirmando === "observed"
                        ? " La propuesta seguirá pendiente hasta que la autora responda a tu nota."
                        : " La obra no se publicará; la autora verá el motivo."}
                  </p>
                  <div className="decisionBotones">
                    <button type="button" className={CLASE[confirmando]} disabled={busy} onClick={confirmar}>
                      Sí, {VERBO[confirmando].toLowerCase()}
                    </button>
                    <button type="button" className="pill" disabled={busy} onClick={() => setConfirmando(null)}>
                      Cancelar
                    </button>
                  </div>
                </div>
              ) : (
                <div className="decisionBotones">
                  {["approved", "observed", "rejected"].map((v) => {
                    const Icono = ICONO[v];
                    return (
                      <button key={v} type="button" className={CLASE[v]} disabled={busy} onClick={() => pedir(v)}>
                        <Icono /> {VERBO[v]}
                      </button>
                    );
                  })}
                </div>
              )}
            </form>
          ) : (
            lado === "consejo" && (
              <p className="revisionCerrada">
                Esta propuesta ya tiene decisión: <b>{ESTADO[estado]}</b>.
              </p>
            )
          )}
        </aside>
      </div>
    </article>
  );
}
