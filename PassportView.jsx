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
import { passportPath, validId, qrImage, readDesign } from "./passport";
import { checkAnchor } from "./verify";
import {
  readRecord,
  actaPreimage,
  frameworkPreimage,
  revocationShown,
  ENTIDAD,
  CERTIFICA,
  ACTA,
  ESTADO,
  fecha,
} from "./record";
import "./passport.css";
function Code({ id, license = false }) {
  const [qr, set] = useState(""),
    [message, note] = useState("");
  const url = new URL(passportPath(id, license), location.origin).href;
  useEffect(() => {
    qrImage(id, location.origin, license)
      .then(set)
      .catch(() => note("No se pudo generar el código. Copia el enlace."));
  }, [id, license]);
  return (
    <div className="code">
      <ScanLine />
      <h3>{license ? "QR de prueba" : "Pasaporte digital"}</h3>
      {qr && <img src={qr} alt="Código QR de este diseño" />}
      <p>Escanea para consultar la ficha sin iniciar sesión.</p>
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
                  : "Obra publicada en el catálogo de SHINAN"}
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
          <Record collective={demo ? null : entry.collective} />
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
const EXPLORER = {
  8453: "https://basescan.org/tx/",
  84532: "https://sepolia.basescan.org/tx/",
};
// Estados posibles: ok, no-cuadra, incompleto, null (sin anclaje todavia).
// Solo 'ok' afirma algo; el resto se muestra como pendiente o como alerta.
function Anchor({ anchor, displayed }) {
  const [state, set] = useState(null);
  useEffect(() => {
    let vivo = true;
    if (!anchor) {
      set(null);
      return;
    }
    checkAnchor(anchor, anchor.kind, anchor.subject, anchor.preimage).then(
      (r) => vivo && set(r === "ok" && !displayed ? "no-cuadra" : r),
    );
    return () => {
      vivo = false;
    };
  }, [anchor, displayed]);
  if (!anchor) return <p className="limits">Pendiente de anclaje en cadena.</p>;
  if (!state) return <p className="limits">Comprobando el anclaje…</p>;
  const url = EXPLORER[anchor.chain] && anchor.tx && EXPLORER[anchor.chain] + anchor.tx;
  return (
    <div className={"anchor " + state}>
      <small>
        {state === "ok"
          ? "ANCLADO EN CADENA"
          : state === "no-cuadra"
            ? "LOS DATOS NO COINCIDEN CON LO ANCLADO"
            : "ANCLAJE INCOMPLETO"}
      </small>
      {state === "ok" ? (
        <p>
          Estos datos fueron registrados sin posibilidad de alterarlos después.
          La comprobación se hizo en este navegador.
        </p>
      ) : (
        <p>
          No se pudo confirmar el registro. No tomes esta ficha como prueba
          hasta verificarlo con la comunidad.
        </p>
      )}
      {url && (
        <a href={url} target="_blank" rel="noreferrer noopener">
          Ver la transacción
        </a>
      )}
    </div>
  );
}
// Ficha publica del colectivo. Acompana al pasaporte y a la verificacion:
// una licencia anclada no dice por si sola bajo que acuerdo se emitio.
// Cada bloque reconstruye su preimagen con lo que se esta mostrando y se la
// pasa a Anchor: si el servidor cambiara un dato, el sello deja de decir
// "anclado" y pasa a decir que no coincide.
function Framework({ f }) {
  return (
    <>
      <h3>Reglamento de uso · versión {f.version}</h3>
      <ul className="rules">
        <li>
          {f.min_fee != null
            ? "Tarifa mínima de S/ " + f.min_fee + " por licencia"
            : "Sin tarifa mínima acordada"}
        </li>
        <li>
          {f.max_months != null
            ? "Plazo máximo de " + f.max_months + " meses"
            : "Sin plazo máximo acordado"}
        </li>
        <li>
          {f.attribution
            ? "Atribución obligatoria al colectivo"
            : "Atribución no exigida"}
        </li>
        <li>
          {f.sublicense
            ? "Se permite sublicenciar"
            : "No se permite sublicenciar"}
        </li>
        {f.blocked?.length > 0 && (
          <li>Sectores bloqueados: {f.blocked.join(", ")}</li>
        )}
        {f.forbidden?.length > 0 && (
          <li>Usos que vuelven a asamblea: {f.forbidden.join(", ")}</li>
        )}
        <li>
          {f.valid_until
            ? "Vigente hasta " +
              fecha(f.valid_until) +
              (f.current ? "" : " · vencido")
            : "Sin fecha de caducidad"}
        </li>
      </ul>
      <Anchor
        anchor={f.anchor}
        displayed={f.anchor?.preimage === frameworkPreimage(f)}
      />
    </>
  );
}
function ActaCard({ a }) {
  return (
    <div className="acta">
      <h4>
        {ACTA[a.kind] || a.kind} N.º {a.number}
      </h4>
      <p>
        Celebrada el {fecha(a.held_on)} · Certificada por{" "}
        {CERTIFICA[a.certified_by] || a.certified_by}
        {a.quorum != null &&
          " · Asistieron " +
            a.attendees +
            " de " +
            a.comuneros +
            " comuneros (" +
            Math.round(a.quorum * 100) +
            " %)"}
      </p>
      <p className="hash">Huella del acta · {a.file_hash}</p>
      <Anchor
        anchor={a.anchor}
        displayed={a.anchor?.preimage === actaPreimage(a)}
      />
    </div>
  );
}
export function Record({ collective }) {
  const [record, set] = useState(undefined);
  useEffect(() => {
    if (!collective) {
      set(null);
      return;
    }
    const c = new AbortController();
    set(undefined);
    readRecord(
      collective,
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
    return () => c.abort();
  }, [collective]);
  if (record === null) return null;
  if (!record)
    return (
      <section className="record" role="status">
        <small>REGISTRO DEL COLECTIVO</small>
        <p>
          {record === undefined
            ? "Consultando el registro del colectivo…"
            : "No se pudo consultar el registro del colectivo."}
        </p>
      </section>
    );
  const [label, tone] = ESTADO[record.status] || [record.status, ""];
  const facts = [
    ["Tipo de organización", ENTIDAD[record.entity] || record.entity],
    ["Partida SUNARP", record.partida],
    [
      "Vigencia de poderes",
      record.powers_until &&
        fecha(record.powers_until) +
          (record.powers_valid === false ? " · vencida" : ""),
    ],
    ["Federación", record.federation],
    ["Código BDPI", record.bdpi],
  ].filter(([, v]) => v);
  return (
    <section className="record">
      <small>REGISTRO DEL COLECTIVO</small>
      <h2>{record.collective}</h2>
      <div className={"signal " + tone}>{label}</div>
      {facts.length > 0 && (
        <dl className="facts">
          {facts.map(([k, v]) => (
            <React.Fragment key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </React.Fragment>
          ))}
        </dl>
      )}
      {record.framework ? (
        <Framework f={record.framework} />
      ) : (
        <p>
          Este colectivo todavía no ha aprobado en asamblea un reglamento de
          uso.
        </p>
      )}
      <h3>Actas de asamblea</h3>
      {record.actas.length > 0 ? (
        record.actas.map((a) => <ActaCard key={a.id} a={a} />)
      ) : (
        <p>Sin actas registradas.</p>
      )}
      <p className="limits">
        El acta en papel la conserva la comunidad. Aquí se publica solo su
        huella digital, que permite comprobar que el documento no cambió
        después de registrarse.
      </p>
    </section>
  );
}
export function Verify({ id, demos }) {
  const [row, set] = useState(undefined),
    [tick, refresh] = useState(0);
  useEffect(() => {
    const c = new AbortController();
    set(undefined);
    if (!validId(id)) {
      set(null);
      return;
    }
    fetch(new URL("/rest/v1/rpc/verify_simulation", endpoint), {
      method: "POST",
      headers,
      body: JSON.stringify({ code: id }),
      signal: AbortSignal.any([c.signal, AbortSignal.timeout(15000)]),
    })
      .then(async (r) => {
        if (!r.ok) throw Error();
        const body = await r.text();
        if (!c.signal.aborted) set(body ? JSON.parse(body) : null);
      })
      .catch(() => {
        if (!c.signal.aborted) set(false);
      });
    return () => c.abort();
  }, [tick, id]);
  const title = row?.title || demos.find((x) => x.id === row?.sample)?.title;
  const format = (t) =>
    new Date(t).toLocaleString("es-PE", {
      timeZone: "America/Lima",
      dateStyle: "long",
      timeStyle: "short",
    });
  useEffect(() => {
    if (!row?.active) return;
    const timer = setTimeout(
      () => refresh((n) => n + 1),
      Math.min(300000, Math.max(1000, Date.parse(row.end) - Date.now())),
    );
    return () => clearTimeout(timer);
  }, [row]);
  return (
    <div className="passport">
      <header className="wrap bar">
        <a href="/" className="brand">
          <img src="/icon.svg" alt="" />
          SHINAN
        </a>
        <span>Verificación</span>
      </header>
      {row ? (
        <main>
          <div className="origin">
            <section>
              <small>LICENCIA TEMPORAL · PRUEBA</small>
              <h1>{title}</h1>
              <div className={"signal " + (row.revoked ? "red" : "")}>
                {row.revoked
                  ? "Licencia retirada por el colectivo"
                  : row.active
                    ? "Plazo simulado vigente"
                    : "Plazo simulado vencido"}{" "}
                · Sin validez legal
              </div>
              <h3>{row.collective || "Comunidad de prueba"}</h3>
              <p>
                {row.company || "Empresa de prueba"} · Hasta {row.units} prendas
              </p>
              <small>VIGENCIA · HORA DE LIMA</small>
              <p>
                {format(row.start)} — {format(row.end)}
              </p>
              <a
                className="pill dark"
                href={passportPath(row.sample || row.design)}
              >
                Ver pasaporte de origen
              </a>
              <p className="limits">
                Este registro demuestra el flujo de autorización. No certifica
                un pago, un contrato vinculante ni la autenticidad de una
                prenda.
              </p>
              <Anchor
                anchor={row.anchor}
                displayed={
                  row.anchor?.preimage ===
                  [
                    row.design || "",
                    row.units,
                    row.months,
                    Date.parse(row.start),
                    Date.parse(row.end),
                  ].join("|")
                }
              />
              {row.revoked && (
                <>
                  <h3>Retiro de la licencia</h3>
                  <p>
                    El colectivo retiró esta licencia el{" "}
                    {format(row.revoked.at)} (hora de Lima). El motivo queda
                    en poder de la comunidad: de él solo se ancló su huella.
                  </p>
                  <Anchor
                    anchor={row.revoked.anchor}
                    displayed={revocationShown(row.revoked)}
                  />
                </>
              )}
              <small>Referencia · {id}</small>
            </section>
          </div>
          <Code id={id} license />
          <Record collective={row.collective} />
        </main>
      ) : (
        <section className="empty">
          <h2>
            {row === undefined
              ? "Consultando…"
              : row === false
                ? "No se pudo verificar"
                : "Registro no disponible"}
          </h2>
          <p>La verificación requiere conexión y un código válido.</p>
          <button onClick={() => refresh((n) => n + 1)}>
            Volver a consultar
          </button>
        </section>
      )}
    </div>
  );
}
