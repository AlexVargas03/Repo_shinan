import React, { useState, useEffect } from "react";
import {
  ArrowLeft,
  Download,
  Link2,
  Printer,
  MapPin,
  Headphones,
  ScanLine,
} from "lucide-react";
import { headers, endpoint } from "./store";
import { passportPath, qrImage, readDesign } from "./passport";
import "./passport.css";
function Code({ id }) {
  const [qr, set] = useState(""),
    [message, note] = useState("");
  const url = new URL(passportPath(id), location.origin).href;
  useEffect(() => {
    qrImage(id, location.origin)
      .then(set)
      .catch(() => note("No se pudo generar el código. Copia el enlace."));
  }, [id]);
  return (
    <div className="code">
      <ScanLine />
      <h3>Pasaporte digital</h3>
      {qr && <img src={qr} alt="Código QR de este diseño" />}
      <p>Escanea para abrir la ficha de origen sin iniciar sesión.</p>
      {qr && (
        <a className="pill dark" href={qr} download={"SHINAN-" + id + ".png"}>
          <Download />
          Descargar QR
        </a>
      )}
      <button
        className="pill"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(url);
            note("Enlace copiado");
          } catch {
            note(url);
          }
        }}
      >
        <Link2 />
        Copiar enlace
      </button>
      <button onClick={() => window.print()}>
        <Printer />
        Imprimir ficha
      </button>
      <small role="status">{message}</small>
    </div>
  );
}
export default function Passport({ id, demos }) {
  const demo = demos.find((d) => d.id === id);
  const [entry, set] = useState(demo),
    [attempt, retry] = useState(0);
  useEffect(() => {
    if (demo) return;
    let current;
    function load() {
      current?.abort();
      const c = (current = new AbortController());
      set(undefined);
      readDesign(
        id,
        endpoint,
        headers,
        AbortSignal.any([c.signal, AbortSignal.timeout(15000)]),
      )
        .then((d) => {
          if (!c.signal.aborted) set(d);
        })
        .catch(() => {
          if (!c.signal.aborted) set(false);
        });
    }
    load();
    window.addEventListener("online", load);
    window.addEventListener("offline", load);
    return () => {
      current.abort();
      window.removeEventListener("online", load);
      window.removeEventListener("offline", load);
    };
  }, [id, attempt, demo]);
  useEffect(() => {
    document.title = (entry?.title || "Pasaporte digital") + " · SHINAN";
  }, [entry]);
  return (
    <div className="passport">
      <header className="wrap bar">
        <a className="brand" href="/">
          <img src="/icon.svg" alt="" />
          SHINAN
        </a>
        <a className="back" href="/#catalog">
          <ArrowLeft />
          Catálogo
        </a>
      </header>
      {entry ? (
        <main>
          <div className="origin">
            <img
              className="textile"
              src={entry.photo}
              alt={"Detalle de " + entry.title}
            />
            <section>
              <small>PERÚ　 /　 {entry.technique.toUpperCase()}</small>
              <h1>{entry.title}</h1>
              <p className="place">
                <MapPin />
                {entry.region}
              </p>
              <div className={"signal " + (demo ? "" : "green")}>
                {demo
                  ? "Demostración · Imagen generada con IA y relato ficticio."
                  : "Publicación aprobada por el colectivo"}
              </div>
              {!demo && (
                <>
                  <small>ARTISTA O COLECTIVO</small>
                  <h3>{entry.collective}</h3>
                </>
              )}
              {entry.story && (
                <>
                  <h3>Historia del diseño</h3>
                  <p>{entry.story}</p>
                </>
              )}
              {entry.voice && entry.voice_permission && (
                <>
                  <p className="place">
                    <Headphones />
                    Escuchar relato original
                  </p>
                  <audio controls preload="none" src={entry.voice} />
                </>
              )}
              <p className="limits">
                Esta ficha identifica el diseño. No acredita la autenticidad de
                una prenda ni concede una licencia comercial.
              </p>
            </section>
          </div>
          <Code id={id} />
        </main>
      ) : (
        <section className="empty" role="status">
          <h2>
            {entry === undefined
              ? "Consultando el catálogo…"
              : entry === null
                ? "Ficha no disponible"
                : "No se pudo verificar la publicación"}
          </h2>
          {entry !== undefined && (
            <>
              <p>
                {entry === null
                  ? "El enlace es incorrecto o el diseño ya no está publicado."
                  : "Comprueba tu conexión para consultar el estado actual."}
              </p>
              <button className="pill dark" onClick={() => retry((n) => n + 1)}>
                Volver a consultar
              </button>
            </>
          )}
        </section>
      )}
    </div>
  );
}
