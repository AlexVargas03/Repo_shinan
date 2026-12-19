import React, { useState } from "react";
import { client } from "./Buyer";
import { passportPath } from "./passport";
export const homeFor = (user) =>
  ({ creator: "studio", representative: "panel", buyer: "licenses" })[
    user?.user_metadata?.mode
  ] || "licenses";
export function Profile({ user, open }) {
  const [role, set] = useState(user.user_metadata?.mode || "buyer"),
    [name, rename] = useState(user.user_metadata?.display_name || ""),
    [error, msg] = useState("");
  return (
    <form
      className="quote"
      onSubmit={async (e) => {
        e.preventDefault();
        const { error } = await client.auth.updateUser({
          data: { mode: role, display_name: name.trim() },
        });
        if (error) msg("No se pudo actualizar el perfil.");
        else open(homeFor({ user_metadata: { mode: role } }));
      }}
    >
      <label>
        Nombre visible
        <input
          maxLength={60}
          value={name}
          onChange={(e) => rename(e.target.value)}
        />
      </label>
      <label>
        Mi perfil
        <select value={role} onChange={(e) => set(e.target.value)}>
          <option value="creator">Artesano</option>
          <option value="buyer">Empresa</option>
          <option value="representative">Representante</option>
        </select>
      </label>
      <p>
        El perfil elige tu pantalla inicial. Representar a un colectivo real
        requiere una delegación validada.
      </p>
      <button className="pill dark">Guardar perfil</button>
      <p role="alert">{error}</p>
    </form>
  );
}
export function Community({ work, user, retry, rep = false }) {
  const [busy, wait] = useState(false),
    [message, msg] = useState(""),
    [team, pick] = useState(""),
    [alias, rename] = useState(user?.user_metadata?.display_name || "");
  if (!user) return null;
  const teams = work.teams || [],
    people = work.people || [],
    own = work.groups || [],
    members = teams.filter((t) => t.active && t.state === "approved"),
    available = teams.filter(
      (t) => t.active && !t.state && !own.includes(t.name),
    ),
    chosen =
      available.length === 1
        ? available[0].name
        : available.some((t) => t.name === team)
          ? team
          : "",
    valid = chosen && alias.trim().length >= 2;
  async function run(op, team, options = {}) {
    wait(true);
    msg("");
    try {
      const { error } =
        op === "reply"
          ? await client.rpc("author_reply", options)
          : await client.rpc("community_action", { op, team, ...options });
      if (error) {
        msg(
          error.code === "23505"
            ? "Ya existe la solicitud o ya creaste una comunidad de este tipo."
            : error.message === "sector_blocked"
              ? "Este sector está vetado."
              : "No se pudo completar. Actualiza y revisa tus permisos.",
        );
        return;
      }
      await retry();
      msg(
        {
          join: "Solicitud enviada al representante.",
          create: "Comunidad registrada.",
          policy: "Regla actualizada.",
          reply: "Tu decisión quedó registrada.",
          route: "Obra vinculada. Revisa su estado.",
        }[op] || "Membresía actualizada.",
      );
    } finally {
      wait(false);
    }
  }
  const label = {
    pending: "En revisión",
    approved: "Aprobada",
    rejected: "Rechazada",
  };
  return (
    <div className="community">
      <div className="toolbar">
        <b>{rep ? "Gestión de comunidades" : "Mi comunidad"}</b>
        <button disabled={busy} onClick={retry}>
          Actualizar
        </button>
      </div>
      <div role="status">{message}</div>
      {rep ? (
        <>
          <details open={!own.length}>
            <summary>Crear comunidad</summary>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                run("create", f.get("name"), {
                  enabled: f.get("kind") === "demo",
                });
              }}
            >
              <label>
                Nombre del colectivo
                <input
                  name="name"
                  required
                  minLength={2}
                  maxLength={40}
                  placeholder="Taller del río"
                />
              </label>
              <label>
                Modalidad
                <select name="kind">
                  <option value="demo">
                    Demostración · Activación inmediata
                  </option>
                  <option value="real">Real · Requiere validación</option>
                </select>
              </label>
              <p>
                En la demostración, comparte el nombre generado con el artesano.
                Usa material ficticio. Las obras publicadas serán visibles en el
                catálogo.
              </p>
              <button className="pill dark" disabled={busy}>
                Registrar comunidad
              </button>
            </form>
          </details>
          {teams
            .filter((t) => !t.active)
            .map((t) => (
              <p key={t.name}>
                {t.name} · Falta validar la delegación con la administración de
                SHINAN.
              </p>
            ))}
          {teams
            .filter((t) => own.includes(t.name))
            .map((t) => (
              <div className="team" key={t.name}>
                <h3>{t.name}</h3>
                <label>
                  <input
                    type="checkbox"
                    checked={t.direct}
                    disabled={busy}
                    onChange={(e) => {
                      if (
                        confirm(
                          "¿Cambiar la regla para los próximos envíos verdes de integrantes admitidos?",
                        )
                      )
                        run("policy", t.name, { enabled: e.target.checked });
                    }}
                  />{" "}
                  Publicación directa de diseños verdes
                </label>
                <p>
                  {t.direct
                    ? "Los diseños verdes de integrantes aprobados pasan directamente al catálogo. Desmarca esta opción para revisar cada nuevo envío antes de publicarlo."
                    : "El colectivo revisa cada obra antes de mostrarla."}
                </p>
                <b>Integrantes y solicitudes</b>
                {!people.some((m) => m.community === t.name) && (
                  <p>Aún no hay solicitudes de ingreso.</p>
                )}
                {people
                  .filter((m) => m.community === t.name)
                  .map((m) => (
                    <div className="member" key={m.person}>
                      <b>{m.alias}</b> · {label[m.state]}
                      <p>ID · {m.person}</p>
                      <fieldset disabled={busy}>
                        {m.state !== "approved" && (
                          <button
                            className="pill dark"
                            onClick={() =>
                              run("member", t.name, {
                                person_id: m.person,
                                enabled: true,
                              })
                            }
                          >
                            Admitir
                          </button>
                        )}
                        {m.state !== "rejected" && (
                          <button
                            className="pill"
                            onClick={() => {
                              if (
                                confirm(
                                  "¿Denegar el ingreso o retirar la membresía de " +
                                    m.alias +
                                    "?",
                                )
                              )
                                run("member", t.name, { person_id: m.person });
                            }}
                          >
                            {m.state === "approved" ? "Retirar" : "Rechazar"}
                          </button>
                        )}
                      </fieldset>
                    </div>
                  ))}
              </div>
            ))}
        </>
      ) : (
        <>
          {teams
            .filter((t) => t.state)
            .map((t) => (
              <p key={t.name}>
                <b>{t.name}</b> · {label[t.state]}
                {t.state === "approved" && t.direct
                  ? " · Publicación directa"
                  : ""}
              </p>
            ))}
          {members.length > 0 && (
            <p>
              Ya formas parte de una comunidad. Para subir una obra, pulsa{" "}
              <b>+ Registrar diseño</b>.
            </p>
          )}
          {available.length ? (
            <details open={!members.length}>
              <summary>
                {members.length
                  ? "Solicitar ingreso a otra comunidad"
                  : "Solicitar ingreso"}
              </summary>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (valid && !busy)
                    run("join", chosen, { label: alias.trim() });
                }}
              >
                <label>
                  Comunidad
                  <select
                    required
                    value={chosen}
                    onChange={(e) => pick(e.target.value)}
                  >
                    <option disabled value="">
                      Selecciona un colectivo
                    </option>
                    {available.map((t) => (
                      <option key={t.name}>{t.name}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Tu nombre artístico
                  <input
                    required
                    minLength={2}
                    maxLength={60}
                    value={alias}
                    onChange={(e) => rename(e.target.value)}
                  />
                </label>
                <button disabled={busy || !valid} className="pill dark">
                  Enviar solicitud de ingreso
                </button>
              </form>
            </details>
          ) : (
            <p role="status">
              {!work.uid
                ? "Aún no se han cargado las comunidades. Comprueba tu conexión y pulsa Actualizar."
                : teams.some((t) => t.state === "pending")
                  ? "Tu solicitud está en revisión. Pulsa Actualizar para consultar la respuesta."
                  : members.length
                    ? "No hay otras comunidades disponibles para solicitar ingreso."
                    : teams.some((t) => t.state === "rejected")
                      ? "Para revisar una solicitud rechazada, contacta con el representante de la comunidad."
                      : "No hay comunidades disponibles. Cuando un representante cree una comunidad, pulsa Actualizar."}
            </p>
          )}
          {work.pieces?.length > 0 && (
            <details open>
              <summary>Obras en tu cuenta</summary>
              {work.pieces.map((d) => (
                <div key={d.id} className="member">
                  <b>{d.title}</b> ·{" "}
                  {d.status === "approved"
                    ? "Publicado"
                    : d.status === "pending" && d.review_state === "observed"
                      ? "En observación"
                      : label[d.status]}
                  <p>{d.collective}</p>
                  {d.review_note && d.status !== "approved" && (
                    <p className="signal">Nota del consejo: {d.review_note}</p>
                  )}
                  {d.status === "approved" && (
                    <a href={passportPath(d.id)}>Ver pasaporte</a>
                  )}
                  {d.status === "pending" &&
                    members.map((t) => (
                      <button
                        key={t.name}
                        disabled={busy}
                        onClick={() => {
                          if (
                            confirm(
                              "¿Confirmas que esta obra es verde y autorizas compartirla con " +
                                t.name +
                                (t.direct
                                  ? " y publicarla ahora?"
                                  : " para revisión?"),
                            )
                          )
                            run("route", t.name, { piece: d.id });
                        }}
                      >
                        {t.direct ? "Publicar con " : "Vincular a "}
                        {t.name}
                      </button>
                    ))}
                </div>
              ))}
            </details>
          )}
          {work.offers?.map((r) => (
            <div key={r.id} className="team">
              <small>USO COMERCIAL · {label[r.status]}</small>
              <h3>{r.title}</h3>
              <p>
                {r.company} · {r.sector}
                <br />
                {r.units} prendas · {r.months} meses · {r.territory}
              </p>
              <p>{r.purpose}</p>
              <b>S/ {r.agreed_fee} · íntegro para el colectivo</b>
              {r.status === "pending" && (
                <>
                  <p>
                    El representante aprobó la propuesta. Falta tu decisión como
                    autor.
                  </p>
                  <fieldset disabled={busy}>
                    {[true, false].map((accept) => (
                      <button
                        key={String(accept)}
                        className={"pill " + (accept ? "dark" : "")}
                        onClick={() => {
                          if (
                            confirm(
                              (accept ? "¿Autorizar" : "¿Rechazar") +
                                " el uso por " +
                                r.company +
                                " por S/ " +
                                r.agreed_fee +
                                "?",
                            )
                          )
                            run("reply", "", { target_id: r.id, accept });
                        }}
                      >
                        {accept ? "Autorizar uso" : "Rechazar uso"}
                      </button>
                    ))}
                  </fieldset>
                </>
              )}
            </div>
          ))}
        </>
      )}
    </div>
  );
}
