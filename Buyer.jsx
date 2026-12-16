import { useRules } from "./Restrictions";
import { sectors } from "./sectors";
import { anon } from "./anon";
import React, { useState, useEffect } from "react";
import { createClient } from "@supabase/supabase-js";
import { headers, endpoint } from "./store";
import { estimate } from "./pricing";
export const client = createClient(new URL(endpoint).origin, headers.apikey);
export function useBuyer() {
  const [user, set] = useState(null);
  useEffect(() => {
    const { data } = client.auth.onAuthStateChange((event, s) =>
      set(s?.user || null),
    );
    return () => data.subscription.unsubscribe();
  }, []);
  return user;
}
const currency = (x) =>
  "S/ " + x.toLocaleString("es-PE", { maximumFractionDigits: 2 });
export function Account({ user, done }) {
  const [mode, chooseMode] = useState("buyer");
  const [signup, toggle] = useState(false),
    [message, msg] = useState(""),
    [busy, set] = useState(false);
  async function handle(e) {
    e.preventDefault();
    set(true);
    msg("");
    const fields = Object.fromEntries(new FormData(e.currentTarget));
    try {
      if (signup) {
        const response = await fetch(
          new URL(endpoint).origin + "/functions/v1/register",
          {
            method: "POST",
            headers: {
              apikey: anon,
              authorization: "Bearer " + anon,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ ...fields, mode }),
          },
        );
        if (!response.ok) {
          msg(
            response.status === 429
              ? "Espera antes de volver a registrarte."
              : "No se pudo crear la cuenta. Si ya tienes una, inicia sesión.",
          );
          return;
        }
      }
      const { data, error } = await client.auth.signInWithPassword(fields);
      if (error) {
        msg(
          error.status === 429
            ? "Demasiados intentos. Espera antes de reintentar."
            : error.code === "email_not_confirmed"
              ? "Confirma tu correo antes de entrar."
              : signup
                ? "No se pudo registrar. Verifica tu correo y contraseña o intenta iniciar sesión."
                : "Revisa tus credenciales y la conexión.",
        );
        return;
      }
      if (data.session) {
        if (signup && mode === "representative") {
          const result = await client.auth.updateUser({ data: { mode } });
          if (result.data.user) return done(result.data.user);
        }
        done(data.user);
      }
    } catch {
      msg("Comprueba tu conexión.");
    } finally {
      set(false);
    }
  }
  if (user)
    return (
      <div>
        <p>{user.email}</p>
        <small>ID de cuenta · {user.id}</small>
        <p />
        <button
          className="pill"
          onClick={async () => {
            const { error } = await client.auth.signOut({ scope: "local" });
            if (error) msg("No se pudo cerrar sesión.");
          }}
        >
          Cerrar sesión
        </button>
        <p role="status">{message}</p>
      </div>
    );
  return (
    <form onSubmit={handle}>
      <h3>{signup ? "Crear cuenta" : "Iniciar sesión"}</h3>
      {signup && (
        <label>
          Quiero
          <select value={mode} onChange={(e) => chooseMode(e.target.value)}>
            <option value="buyer">Comprar · Cotizar diseños</option>
            <option value="creator">Publicar · Artesano</option>
            <option value="representative">
              Representar · Gestionar comunidad
            </option>
          </select>
        </label>
      )}
      <label>
        Correo electrónico
        <input type="email" name="email" autoComplete="email" required />
      </label>
      <label>
        Contraseña
        <input
          type="password"
          minLength={signup ? 8 : 1}
          placeholder={signup ? "Mínimo 8 caracteres" : ""}
          name="password"
          autoComplete={signup ? "new-password" : "current-password"}
          required
        />
      </label>
      <p role="status">{message}</p>
      <fieldset disabled={busy}>
        <button className="pill dark">
          {signup ? "Registrarme" : "Entrar"}
        </button>
        <button
          type="button"
          onClick={() => {
            toggle(!signup);
            msg("");
          }}
        >
          {signup ? "Ya tengo cuenta" : "Crear cuenta"}
        </button>
      </fieldset>
    </form>
  );
}
function Result({ data }) {
  const price = estimate(data);
  return (
    <div className="quote">
      <small>ESTIMACIÓN REFERENCIAL</small>
      <h3>{price ? currency(price) : "A medida"}</h3>
      {price ? (
        <>
          {currency(price * 0.8)} comunidad · {currency(price * 0.2)} SHINAN
        </>
      ) : (
        <>
          Se requiere revisión del alcance.{" "}
          {data.profile === "Retail" && data.units > 2000 && data.months == 12
            ? "Referencia retail desde S/ 8,000 según territorio."
            : ""}{" "}
          Reparto 80/20.
        </>
      )}
    </div>
  );
}
const defaults = {
  profile: "MYPE",
  company: "",
  sector: "",
  units: 250,
  months: 12,
  territory: "Perú",
  purpose: "",
};
export function Quote({ item, user, done }) {
  const [form, update] = useState(defaults),
    [busy, set] = useState(false),
    [error, msg] = useState(""),
    [id] = useState(() => crypto.randomUUID());
  useEffect(() => {
    if (user) {
      const p = user.user_metadata?.buyer || {};
      update((f) => ({
        ...f,
        ...Object.fromEntries(
          ["company", "sector", "profile"]
            .filter((k) => !f.company && typeof p[k] === "string")
            .map((k) => [k, p[k]]),
        ),
      }));
    }
  }, [user?.id]);
  const [rules, reload] = useRules(client, item.demo ? null : item.collective);
  const blocked = rules?.blocked?.includes(form.sector);
  const permitted = rules?.blocked && !blocked && sectors.includes(form.sector);
  function bind(k) {
    return {
      value: form[k],
      required: true,
      onChange: (e) => update({ ...form, [k]: e.target.value }),
    };
  }
  async function submit(e) {
    e.preventDefault();
    if (!user || !permitted) return;
    set(true);
    msg("");
    const { company, profile, sector } = form;
    try {
      const { error } = await client.from("requests").insert({
        ...form,
        id,
        contact: user.email,
        ...(item.demo ? { sample: item.id } : { design_id: item.id }),
      });
      if (error?.message === "separate_buyer") {
        msg(
          "La empresa compradora debe ser independiente de la autoría y la representación.",
        );
        return;
      }
      if (error?.message === "sector_blocked") {
        reload();
        msg(
          "El colectivo ha restringido este sector. La solicitud no se envió.",
        );
        return;
      }
      if (error && error.code !== "23505") throw error;
      await client.auth
        .updateUser({ data: { buyer: { company, profile, sector } } })
        .catch(() => {});
      done();
    } catch {
      msg(
        "No se pudo guardar. Revisa la conexión y los datos e intenta otra vez.",
      );
    } finally {
      set(false);
    }
  }
  return (
    <>
      <small>
        {item.title} · {item.demo ? "Simulación" : "Licencia temporal"}
      </small>
      <h2>Cotizar diseño</h2>
      <form id="quote" onSubmit={submit}>
        <label>
          Nombre de empresa
          <input
            {...bind("company")}
            minLength="2"
            maxLength="100"
            pattern=".*\S.*\S.*"
          />
        </label>
        <label>
          Rubro de la empresa
          <select
            {...bind("sector")}
            value={sectors.includes(form.sector) ? form.sector : ""}
          >
            <option value="">Selecciona tu sector</option>
            {sectors.map((s) => (
              <option key={s} value={s}>
                {s}
                {rules?.blocked?.includes(s) ? " · Vetado" : ""}
              </option>
            ))}
          </select>
        </label>
        {!rules ? (
          <p>Consultando restricciones…</p>
        ) : rules.error ? (
          <p role="alert">
            No se pudo verificar la lista del colectivo.{" "}
            <button type="button" onClick={reload}>
              Reintentar
            </button>
          </p>
        ) : blocked ? (
          <p role="alert" className="signal red">
            Sector vetado por{" "}
            {item.demo ? "la comunidad de prueba" : item.collective}. No se
            admite este uso.
          </p>
        ) : (
          <p>
            {item.demo ? "Comunidad de prueba · " : ""}Declara el rubro real. El
            colectivo revisará la empresa y el uso previsto.
          </p>
        )}
        <label>
          Tamaño de empresa
          <select {...bind("profile")}>
            <option value="MYPE">MYPE o marca independiente</option>
            <option value="Mediana">Mediana o consolidada</option>
            <option value="Retail">Retail o internacional</option>
          </select>
        </label>
        <div className="pair">
          <label>
            Producción (prendas)
            <input type="number" min="1" max="2147483647" {...bind("units")} />
          </label>
          <label>
            Campaña (meses)
            <input type="number" min="1" max="2147483647" {...bind("months")} />
          </label>
        </div>
        <label>
          Territorio
          <input {...bind("territory")} minLength="2" maxLength="100" />
        </label>
        {permitted && <Result data={form} />}
        <details>
          <summary>¿Cómo se estima?</summary>
          <p>
            Rangos en validación. MYPE de 1 a 300 prendas por 6 a 12 meses, S/
            800 a 2,000 según volumen y plazo con igual peso. Mediana de 301 a
            2,000 por 12 meses, S/ 2,500 a 6,000 según volumen. Otros casos
            requieren revisión.
          </p>
        </details>
        <label>
          Uso previsto
          <textarea
            {...bind("purpose")}
            minLength="4"
            maxLength="500"
            placeholder="Ej. Estampado en camisetas"
          />
        </label>
        <p>
          {item.demo
            ? "Simulación guardada en tu cuenta. No se envía a la comunidad."
            : "El representante y la persona autora deben autorizar este uso. El nombre de empresa aparecerá en el QR si simulas el pago."}{" "}
          Esta estimación no otorga derechos.
        </p>
        {user && (
          <>
            <p>{user.email}</p>
            <button disabled={busy || !permitted} className="pill fire">
              {item.demo ? "Guardar simulación" : "Enviar solicitud"}
            </button>
          </>
        )}
        <p role="alert">{error}</p>
      </form>
      {!user && (
        <>
          <p>Accede para guardar o enviar tu cotización.</p>
          <Account done={() => {}} />
        </>
      )}
    </>
  );
}
const Billing = React.lazy(() =>
  import("./License").then((m) => ({ default: m.License })),
);
const Statement = React.lazy(() =>
  import("./License").then((m) => ({ default: m.Statement })),
);
export function History({ user, all }) {
  const [tick, refresh] = useState(0);
  const [rows, set] = useState(null);
  useEffect(() => {
    let active = true;
    client
      .from("requests")
      .select("*")
      .order("created_at", { ascending: false })
      .then(({ data }) => {
        if (active) set(data || false);
      });
    return () => {
      active = false;
    };
  }, [user.id, tick]);
  if (!rows)
    return (
      <p>
        {rows === false
          ? "No se pudo cargar el historial. Revisa la conexión."
          : "Cargando…"}
      </p>
    );
  return rows.length ? (
    <React.Suspense fallback={<p>Cargando…</p>}>
      <Statement key={tick} client={client} demo />
      {rows.map((r) => (
        <section key={r.id}>
          <h3>
            {all.find((d) => d.id === (r.sample || r.design_id))?.title ||
              "Diseño"}
          </h3>
          <small>
            {r.sample
              ? "Simulación"
              : {
                  approved: r.simulated_code
                    ? "Licencia simulada"
                    : "Uso aprobado",
                  rejected: "Solicitud rechazada",
                  pending: r.agreed_fee
                    ? "Representante aprobó · Falta autoría"
                    : "En revisión del colectivo",
                }[r.status]}{" "}
            ·{" "}
            {r.created_at && new Date(r.created_at).toLocaleDateString("es-PE")}
          </small>
          <p>
            {r.company} · {r.profile} · {r.sector}
            <br />
            {r.units} prendas · {r.months} meses · {r.territory}
            <br />
            {r.purpose}
          </p>
          {r.agreed_fee ? (
            <p>Importe acordado · S/ {r.agreed_fee}</p>
          ) : (
            <Result data={r} />
          )}
          <Billing
            key={r.simulated_code || r.id}
            client={client}
            row={r}
            collective={
              r.sample
                ? "Comunidad de prueba"
                : all.find((d) => d.id === r.design_id)?.collective
            }
            title={
              all.find((d) => d.id === (r.sample || r.design_id))?.title ||
              "Diseño"
            }
            refresh={() => refresh((n) => n + 1)}
          />
        </section>
      ))}
    </React.Suspense>
  ) : (
    <p>Todavía no hay solicitudes.</p>
  );
}
