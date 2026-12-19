import { Community } from "./Community";
import { passportPath } from "./passport";
import { RulesEditor } from "./Restrictions";
import { canSend, payload, uploadError } from "./publication";
import { Ruta } from "./RutaView";
import React, { useState } from "react";
import { client } from "./Buyer";
import { save } from "./store";
import { estimate } from "./pricing";
import { dossierBlobUrl } from "./dossier";
import { ESTADO, estadoDe, fechaLarga } from "./revision";
const labels = {
  approved: "Aprobado",
  rejected: "Rechazado",
  pending: "En revisión",
};
export function Studio({
  user,
  work,
  items,
  open,
  select,
  retry,
  notice,
  online,
}) {
  function edit(d) {
    select(d);
    open("edit");
  }
  // La fila de la base (family_work.pieces) trae la nota del consejo; el
  // borrador local trae la foto y el relato. Juntos arman la ficha PDF.
  const pieza = (d) => work.pieces?.find((p) => p.id === d.id);
  const observada = (d) => {
    const p = pieza(d);
    return p && p.status === "pending" && p.review_state === "observed"
      ? p.review_note || "sin nota"
      : "";
  };
  return (
    <>
      <small>TALLER · {online ? "EN LÍNEA" : "SIN SEÑAL"}</small>
      <h2>Mis diseños</h2>
      <Community user={user} work={work} retry={retry} />
      <div className="quote">
        <h3>Crea desde tu comunidad</h3>
        <p>
          Guarda fotos e historias aquí, incluso sin señal. Tú decides cuándo
          enviarlas.
        </p>
        <button
          className="pill fire"
          onClick={() =>
            edit({
              id: crypto.randomUUID(),
              owner: user?.id,
              collective:
                work.teams?.find((t) => t.active && t.state === "approved")
                  ?.name || "",
              technique: "Bordado",
              story: "",
              voice_permission: false,
            })
          }
        >
          + Registrar diseño
        </button>
      </div>
      {items.map((d) => (
        <div className="obra" key={d.id}>
        <div className="entry">
          {d.cultural !== "red" && d.photo && <img src={d.photo} alt="" />}
          <div>
            {d.title || "Sin título"}
            <br />
            <small>
              {work.mine?.[d.id] === "approved"
                ? "Publicado"
                : observada(d)
                  ? "En observación · " + observada(d)
                  : labels[work.mine?.[d.id]] ||
                  (d.cultural === "red"
                    ? "Rojo · Privado"
                    : d.cultural === "yellow"
                      ? "Amarillo · Privado"
                      : d.state === "Pendiente" && !canSend(d)
                        ? "Editar para clasificar"
                        : d.state)}
            </small>
          </div>
          {work.mine?.[d.id] === "approved" && (
            <a href={passportPath(d.id)}>Pasaporte QR</a>
          )}
          {d.photo && (work.mine?.[d.id] || d.state === "En revisión") && (
            <button
              onClick={() =>
                window.open(
                  dossierBlobUrl(
                    // Lo enviado manda sobre el borrador: sin permiso de voz
                    // la base no guardo el audio, y la ficha dice lo mismo.
                    { ...d, ...pieza(d), voice: d.voice_permission ? d.voice : null },
                    { autora: user?.user_metadata?.display_name },
                  ),
                  "_blank",
                  "noopener",
                )
              }
            >
              Ficha PDF
            </button>
          )}
          {!work.mine?.[d.id] && d.state !== "En revisión" && (
            <>
              <button onClick={() => edit(d)}>Editar</button>
              {d.state === "Pendiente" && canSend(d) && (
                <button
                  onClick={() => {
                    select(d);
                    open("authorize");
                  }}
                >
                  Autorizar
                </button>
              )}
            </>
          )}
        </div>
        {/* La etiqueta suelta de arriba decia el estado pero no a quien le
            toca actuar ni que falta. La ruta compacta responde las dos. */}
        <Ruta
          compacta
          status={work.mine?.[d.id]}
          cultural={d.cultural}
          consent={d.consent}
        />
        </div>
      ))}
      <p>
        {notice ||
          "Los borradores se guardan solo en este navegador. Evita usar equipos compartidos."}
      </p>
      <fieldset>
        <button className="pill" onClick={() => open("account")}>
          {user ? "Mi cuenta" : "Iniciar sesión o registrarme"}
        </button>
        <button className="pill" onClick={retry}>
          Actualizar
        </button>
      </fieldset>
      <p>
        <button onClick={() => open("panel")}>Autorización colectiva →</button>
      </p>
    </>
  );
}
export function Authorize({ item, user, online, done, open, work }) {
  const teams = (work.teams || []).filter(
    (t) => t.active && t.state === "approved",
  );
  const [selected, pick] = useState("");
  const group = teams.find(
    (t) =>
      t.name ===
      (selected ||
        item.collective ||
        (teams.length === 1 ? teams[0].name : "")),
  );

  const [busy, set] = useState(false),
    [error, msg] = useState("");
  async function upload() {
    set(true);
    try {
      if (item.owner && item.owner !== user.id) throw { code: "42501" };
      const { error, status } = await client
        .from("designs")
        .insert(payload({ ...item, collective: group.name }))
        .abortSignal(AbortSignal.timeout(35000));
      if (error && error.code !== "23505") throw { ...error, status };
      if (error) {
        const result = await client.rpc("my_work");
        if (!result.data?.mine?.[item.id]) throw error;
      }
      await save({
        ...item,
        collective: group.name,
        owner: user.id,
        state: "En revisión",
      });
      done();
    } catch (e) {
      msg(
        e.message === "membership_required"
          ? "Revisa tu membresía antes de publicar."
          : uploadError(e),
      );
      set(false);
    }
  }
  return (
    <>
      <small>{online ? "CONEXIÓN DISPONIBLE" : "SIN SEÑAL"}</small>
      <h2>¿Autorizar publicación?</h2>
      {item.photo && <img className="wide" src={item.photo} alt={item.title} />}
      <h3>{item.title}</h3>
      <p>
        {item.collective} · {item.region}
      </p>
      <p>
        {group?.direct
          ? "La obra verde aparecerá directamente en el catálogo público. "
          : "El colectivo revisará la obra antes de publicarla. "}
        {item.voice_permission
          ? "Se incluirá el audio."
          : "El audio quedará privado."}
      </p>
      {user && teams.length > 0 && (
        <label>
          Comunidad de publicación
          <select
            value={group?.name || ""}
            onChange={(e) => pick(e.target.value)}
          >
            <option disabled value="">
              Elige tu comunidad
            </option>
            {teams.map((t) => (
              <option key={t.name}>{t.name}</option>
            ))}
          </select>
        </label>
      )}
      {!canSend(item) ? (
        <div className="quote">
          <p>
            Este anuncio se preparó antes del semáforo cultural. Confirma la
            clasificación que comunicó tu comunidad. Conservamos tu foto y tus
            datos.
          </p>
          <button className="pill dark" onClick={() => open("edit")}>
            Revisar clasificación
          </button>
        </div>
      ) : !online ? (
        <p>Te avisaremos cuando vuelva la conexión.</p>
      ) : user && !group ? (
        <p>
          {teams.length
            ? "Selecciona la comunidad que autorizó este diseño."
            : !work.uid
              ? "Abre Mi taller y pulsa Actualizar para cargar tus comunidades."
              : work.teams?.some((t) => t.state === "pending")
                ? "Tu solicitud está en revisión. Tu anuncio seguirá guardado."
                : "Necesitas una comunidad activa que apruebe tu ingreso. Consulta Mi taller. Tu anuncio seguirá guardado."}
        </p>
      ) : user ? (
        <button disabled={busy} className="pill fire" onClick={upload}>
          {busy
            ? "Enviando…"
            : group?.direct
              ? "Autorizar publicación directa"
              : "Autorizar envío a revisión"}
        </button>
      ) : (
        <button className="pill fire" onClick={() => open("loginUpload")}>
          Iniciar sesión para enviar
        </button>
      )}
      <p role="alert">{error}</p>
      {error && (
        <p>
          <button onClick={() => open("account")}>Mi cuenta</button>
        </p>
      )}
      <button disabled={busy} onClick={() => open("studio")}>
        Ahora no
      </button>
    </>
  );
}
const Statement = React.lazy(() =>
  import("./License").then((m) => ({ default: m.Statement })),
);
export function Panel({ designs = [], work, retry, user, open, revisar }) {
  const published = designs.filter(
    (d) => work.groups?.includes(d.collective) && d.status === "approved",
  );
  const [fees, change] = useState({});
  const [lists, setLists] = useState({});
  const blocked = (r) => lists[r.collective]?.includes(r.sector);
  const [busy, set] = useState(false),
    [message, msg] = useState("");
  const propuestas = work.designs || [];
  const usos = work.requests || [];
  const grupo = work.groups?.join(" · ");
  // Las propuestas de diseno ya no se deciden desde la tarjeta: se abren a
  // pantalla completa con su ficha en PDF (revisar). Aqui solo se deciden los
  // usos comerciales, que siguen necesitando el importe acordado.
  async function decide(row, accept) {
    const fee = Number(fees[row.id] ?? estimate(row));
    if (accept && (!Number.isInteger(fee) || fee < 1 || fee > 10000000))
      return msg("Indica el importe acordado en soles enteros.");
    if (
      !confirm(
        (accept ? "Aprobar" : "Rechazar") +
          " «" +
          row.title +
          "»" +
          (row.company ? " para " + row.company : "") +
          (accept ? " por S/ " + fee : "") +
          "?",
      )
    )
      return;
    set(true);
    const { error } = accept
      ? await client.rpc("approve_quote", { target_id: row.id, fee })
      : await client.rpc("decide", {
          target_id: row.id,
          kind: "request",
          accept,
        });
    msg(
      error?.message === "sector_blocked"
        ? "El sector está vetado. Solo puedes rechazar esta solicitud mientras siga vigente el veto."
        : error
          ? "No se pudo registrar. Actualiza el panel."
          : "Decisión registrada.",
    );
    await retry();
    set(false);
  }
  const verPdf = (d) =>
    window.open(dossierBlobUrl(d, { autora: d.autora }), "_blank", "noopener");
  return (
    <div className="consejo">
      <header className="consejoCabecera">
        <div>
          <small>CONSEJO DE LA COMUNIDAD</small>
          <h2>{grupo || "Autorización colectiva"}</h2>
          <p>
            {grupo
              ? "Aquí el consejo revisa las propuestas de sus diseñadoras y los usos comerciales que piden las empresas. Cada decisión queda registrada."
              : "Acceso reservado a representantes designados por la comunidad. Inicia sesión con una cuenta delegada."}
          </p>
        </div>
        <fieldset className="consejoAcciones" disabled={busy}>
          <button className="pill" onClick={retry}>
            Actualizar
          </button>
          {user && (
            <button className="pill" onClick={() => open("account")}>
              Mi cuenta
            </button>
          )}
        </fieldset>
      </header>
      <p role="status" className="consejoAviso">
        {message}
      </p>
      <div className="consejoGrid">
        <div className="principal">
          <section className="consejoBloque propuestas">
            <h3>
              Propuestas de las diseñadoras{" "}
              <span className="consejoCuenta">{propuestas.length}</span>
            </h3>
            <p>
              Cada propuesta llega con su ficha en PDF. Ábrela, revísala y
              decide: autorizar, dejar en observación o rechazar.
            </p>
            {!propuestas.length && (
              <p className="vacio">
                {work.groups
                  ? "No hay propuestas pendientes. Cuando una integrante envíe un diseño, aparecerá aquí."
                  : "Inicia sesión con la cuenta del consejo para ver las propuestas."}
              </p>
            )}
            <div className="tarjetas">
              {propuestas.map((d) => (
                <article className="propuesta" key={d.id}>
                  {d.photo && <img src={d.photo} alt="" />}
                  <div className="propuestaCuerpo">
                    <span className={"estado " + estadoDe(d)}>
                      {ESTADO[estadoDe(d)]}
                    </span>
                    <h4>{d.title}</h4>
                    <p>
                      {d.autora || "Integrante de la comunidad"} · {d.technique}{" "}
                      · {d.region}
                    </p>
                    <small>Enviada el {fechaLarga(d.created_at)}</small>
                    {estadoDe(d) === "observed" && d.review_note && (
                      <p className="nota">Nota: {d.review_note}</p>
                    )}
                    <div className="propuestaBotones">
                      <button className="pill dark" onClick={() => revisar(d)}>
                        Revisar propuesta →
                      </button>
                      <button className="pill" onClick={() => verPdf(d)}>
                        Ver PDF
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </section>
          <section className="consejoBloque usos">
            <h3>
              Usos comerciales <span className="consejoCuenta">{usos.length}</span>
            </h3>
            <p>
              Solicitudes de empresas sobre obras ya publicadas. El consejo
              fija el importe y la autora da la segunda firma.
            </p>
            {!usos.length && <p className="vacio">Sin solicitudes pendientes.</p>}
            {usos.map((r) => (
              <div className="quote" key={r.id}>
                <small>{r.collective} · Solicitud de uso</small>
                <h3>{r.title}</h3>
                <p>
                  {r.company} · {r.profile} · {r.sector}
                </p>
                <p>
                  {r.units} prendas · {r.months} meses · {r.territory}
                </p>
                <p>{r.purpose}</p>
                <label>
                  Importe acordado (S/)
                  <input
                    type="number"
                    min="1"
                    max="10000000"
                    disabled={!!r.agreed_fee}
                    value={r.agreed_fee ?? fees[r.id] ?? estimate(r) ?? ""}
                    onChange={(e) => change({ ...fees, [r.id]: e.target.value })}
                  />
                </label>
                <p>
                  {estimate(r) ? "Estimado S/ " + estimate(r) : "Por cotizar"} ·
                  Sin licencia emitida
                </p>
                {r.agreed_fee && (
                  <p className="signal green">
                    Aprobado por el representante. Falta la decisión de la
                    autora.
                  </p>
                )}
                {blocked(r) && (
                  <p className="signal red">
                    Sector vetado. Esta solicitud no puede aprobarse.
                  </p>
                )}
                <fieldset disabled={busy}>
                  <button
                    className="pill dark"
                    disabled={
                      !!r.agreed_fee ||
                      !Array.isArray(lists[r.collective]) ||
                      blocked(r)
                    }
                    onClick={() => decide(r, true)}
                  >
                    Aprobar
                  </button>
                  <button className="pill" onClick={() => decide(r, false)}>
                    Rechazar
                  </button>
                </fieldset>
              </div>
            ))}
          </section>
        </div>
        <div className="lateral">
          {user?.user_metadata?.mode === "representative" && (
            <section className="consejoBloque comunidad">
              <Community user={user} work={work} retry={retry} rep />
            </section>
          )}
          <section className="consejoBloque reglas">
            <h3>Reglas y sectores</h3>
            <p>
              Qué sectores admite cada comunidad y el estado de cuenta del
              colectivo.
            </p>
            <RulesEditor client={client} group={null} />
            {work.groups?.map((group) => (
              <RulesEditor
                key={group}
                client={client}
                group={group}
                onSaved={retry}
                onRules={setLists}
              />
            ))}
            {work.groups?.length > 0 && (
              <React.Suspense fallback={<p>Cargando…</p>}>
                <Statement client={client} />
              </React.Suspense>
            )}
          </section>
          {work.groups?.length > 0 && (
            <section className="consejoBloque publicadas">
              <h3>
                Obras publicadas{" "}
                <span className="consejoCuenta">{published.length}</span>
              </h3>
              <p>
                Las obras del catálogo ya no requieren autorización. Abre una
                ficha para ver su pasaporte.
              </p>
              {published.map((d) => (
                <div className="member" key={d.id}>
                  <a
                    className="back"
                    href={passportPath(d.id)}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {d.title} ↗
                  </a>
                  <small>{d.collective}</small>
                </div>
              ))}
              {!published.length && (
                <p className="vacio">
                  No hay obras en el catálogo de este dispositivo. Pulsa
                  Actualizar para comprobarlo.
                </p>
              )}
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
