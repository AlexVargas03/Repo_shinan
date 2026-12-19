import React, { useState, useEffect } from "react";
import { estimate } from "./pricing";
import { split } from "./record";
import { passportPath } from "./passport";
import { TERRITORIOS } from "./licencia";
import { QrCode, FileText } from "lucide-react";
import { contratoBlobUrl } from "./contrato";
import "./license.css";
// El territorio paso a vocabulario cerrado cuando se unificaron
// requests.territory y la territory_scope que traia niveles.sql. En una
// licencia se lee en prosa, asi que el slug se traduce: "nacional" a secas no
// le dice nada a quien recibe el documento. Las solicitudes anteriores traen
// texto libre ('Ucayali', 'Peru') y se imprimen tal cual, que es lo correcto:
// es lo que de verdad se autorizo.
const territorio = (t) => TERRITORIOS[t]?.nombre || t;

const money = (n) =>
  new Intl.NumberFormat("es-PE", { style: "currency", currency: "PEN" }).format(
    n,
  );
const date = (t) =>
  new Date(t).toLocaleString("es-PE", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "America/Lima",
  });
// El importe acordado va integro al colectivo y el servicio se suma encima: el
// titular es el total que paga la empresa, no el importe del que se descuenta.
// Sin 'framework' se aplica el valor por defecto de la plataforma, que es lo
// mismo que devuelve public.platform_fee cuando el reglamento no fijo comision.
function Split({ amount, framework }) {
  const s = split(amount, framework);
  if (!s) return null;
  const parte = Math.round((s.community / s.buyerTotal) * 100);
  return (
    <div className="distribution">
      <small>IMPORTE SIMULADO</small>
      <h3>{money(s.buyerTotal)}</h3>
      <div
        className="allocation"
        style={{
          background: `linear-gradient(90deg,#276653 ${parte}%,#c76438 ${parte}%)`,
        }}
      />
      <div>
        <span>Para el colectivo · íntegro</span>
        <b>{money(s.community)}</b>
      </div>
      <div>
        <span>
          Servicio SHINAN · {s.bps / 100} %
          {s.floored ? " · mínimo" : s.capped ? " · tope" : ""}
        </span>
        <b>{money(s.commission)}</b>
      </div>
      {s.fromReglamento && (
        <small>Comisión fijada en el reglamento del colectivo.</small>
      )}
    </div>
  );
}
// La solicitud, con los nombres que usa el contrato en PDF.
const paraContrato = (r, title, collective, amount) => ({
  codigo: r.simulated_code || r.id,
  design_id: r.design_id || r.sample,
  titulo: title,
  colectivo: collective,
  territorio: territorio(r.territory),
  prendas: r.units,
  meses: r.months,
  uso: r.purpose,
  inicio: r.accepted_at,
  fin: r.expires_at,
  empresa: r.company,
  importe: Number(amount) || r.agreed_fee,
  atribucion: true,
  // Todo pago de la plataforma es simulado por ahora: el contrato lo dice.
  simulado: true,
});
export function License({ row: r, client, title, collective, refresh }) {
  const [amount, set] = useState(r.agreed_fee || estimate(r) || ""),
    [busy, wait] = useState(false),
    [notice, msg] = useState("");
  const issued = !!r.simulated_code;
  if (!r.sample && r.status !== "approved") return null;
  if (!r.sample && !r.agreed_fee)
    return <p>Falta acordar el importe con el colectivo.</p>;
  async function checkout(e) {
    e.preventDefault();
    wait(true);
    try {
      const { data, error } = await client.rpc("simulate_checkout", {
        target_id: r.id,
        fee: Number(amount),
        accepted: true,
      });
      if (error || !data) {
        msg(
          error?.message === "sector_blocked"
            ? "El sector está vetado."
            : "No se pudo completar. Revisa la conexión y las condiciones.",
        );
        return;
      }
      refresh();
    } finally {
      wait(false);
    }
  }
  return (
    <details className="license" open={issued || undefined}>
      <summary>
        {issued
          ? "Licencia temporal · Simulación"
          : "Revisar contrato de prueba"}
      </summary>
      <div className="terms">
        <small>SIMULACIÓN · SIN VALIDEZ LEGAL</small>
        <h3>{title}</h3>
        <p>
          Origen · {collective || "Consultar ficha del diseño"}
          <br />
          Diseño · {r.sample || r.design_id}
        </p>
        <p>
          Uso temporal, no exclusivo e intransferible para <b>{r.company}</b> en{" "}
          {territorio(r.territory)}. Hasta {r.units} prendas durante {r.months} meses.
        </p>
        <p>
          <b>Uso autorizado en el modelo</b>
          <br />
          {r.purpose}
        </p>
        <p>
          El colectivo conserva la titularidad del diseño. La empresa debe
          reconocer la autoría y solicitar otro permiso para modificar el
          diseño, sublicenciarlo o ampliar el uso. Al vencer el plazo cesa la
          autorización prevista.
        </p>
        {issued ? (
          <>
            <p>
              Desde {date(r.accepted_at)} hasta {date(r.expires_at)} (Lima).
            </p>
            <small>Referencia · {r.simulated_code}</small>
          </>
        ) : (
          <p>El plazo de prueba empieza al simular el pago.</p>
        )}
        {!issued && r.sample && !estimate(r) && (
          <label>
            Importe de ejemplo (S/)
            <input
              type="number"
              min="1"
              max="10000000"
              value={amount}
              onChange={(e) => set(e.target.value)}
            />
          </label>
        )}
        {Number(amount) > 0 && <Split amount={Number(amount)} />}
        <p>Sin cobros, transferencias ni derechos comerciales reales.</p>
      </div>
      {issued ? (
        <div className="ticket">
          <a className="pill dark" href={passportPath(r.simulated_code, true)}>
            <QrCode />
            Ver licencia y QR
          </a>
          <button
            className="pill"
            onClick={(e) => {
              const el = e.currentTarget.closest("details");
              el.classList.add("printing");
              window.print();
              el.classList.remove("printing");
            }}
          >
            Imprimir contrato
          </button>
          <button
            className="pill"
            onClick={() =>
              window.open(
                contratoBlobUrl(paraContrato(r, title, collective, amount)),
                "_blank",
                "noopener",
              )
            }
          >
            <FileText />
            Contrato en PDF
          </button>
        </div>
      ) : (
        <form onSubmit={checkout}>
          <label>
            <input type="checkbox" required /> He revisado este ejemplo. El QR
            público mostrará el diseño, las fechas y la cantidad
            {r.sample ? "" : ", además del nombre de la empresa"}.
          </label>
          <button
            className="pill fire"
            disabled={
              busy ||
              !Number.isInteger(Number(amount)) ||
              amount < 1 ||
              amount > 10000000
            }
          >
            {busy ? "Generando…" : "Simular pago"}
          </button>
          <button
            type="button"
            className="pill"
            onClick={() =>
              window.open(
                contratoBlobUrl(paraContrato(r, title, collective, amount)),
                "_blank",
                "noopener",
              )
            }
          >
            <FileText />
            Ver borrador del contrato (PDF)
          </button>
          <p role="status">{notice}</p>
        </form>
      )}
    </details>
  );
}
export function Statement({ client, demo = false }) {
  const [rows, set] = useState(null),
    [tick, reload] = useState(0),
    [filter, choose] = useState("");
  useEffect(() => {
    let active = true;
    const q = demo
      ? client
          .from("requests")
          .select("company,agreed_fee,accepted_at,simulated_code")
          .not("sample", "is", null)
          .not("simulated_code", "is", null)
          .order("accepted_at", { ascending: false })
      : client.rpc("community_statement");
    q.then(({ data, error }) => {
      if (active)
        set(
          error
            ? false
            : demo
              ? data.map((r) => ({
                  company: r.company,
                  amount: r.agreed_fee,
                  date: r.accepted_at,
                  code: r.simulated_code,
                  collective: "Prueba",
                }))
              : data,
        );
    });
    return () => {
      active = false;
    };
  }, [tick, demo]);
  const visible = (rows || []).filter(
    (r) => !filter || r.collective === filter,
  );
  return (
    <details className="license">
      <summary>
        {demo
          ? "Reparto de mis simulaciones"
          : "Ingresos comunitarios · Simulación"}
      </summary>
      <p>
        Solo pagos de prueba. Saldo real disponible en esta aplicación: S/ 0.
      </p>
      {!demo && rows && (
        <label>
          Colectivo
          <select value={filter} onChange={(e) => choose(e.target.value)}>
            <option value="">Todos</option>
            {[...new Set(rows.map((r) => r.collective))].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
      )}
      {rows ? (
        <>
          {/* Aqui ya no va un reparto: el colectivo recibe integro cada
              importe y el servicio lo paga la empresa aparte. Agregar los
              porcentajes tampoco seria correcto, porque el piso y el tope se
              aplican por licencia y no sobre la suma. */}
          <div className="distribution">
            <small>RECIBIDO POR EL COLECTIVO · SIMULADO</small>
            <h3>{money(visible.reduce((sum, r) => sum + r.amount, 0))}</h3>
            <small>
              Íntegro. El servicio de la plataforma lo paga la empresa por
              separado.
            </small>
          </div>
          <p>{visible.length} operaciones de prueba</p>
          {visible.map((r) => (
            <a
              className="movement"
              key={r.code}
              href={passportPath(r.code, true)}
            >
              <span>
                {r.title || r.company} · {r.collective}
                <br />
                <small>{date(r.date)}</small>
              </span>
              <b>{money(r.amount)}</b>
            </a>
          ))}
        </>
      ) : (
        <p>
          {rows === false ? "No se pudo cargar el resumen." : "Consultando…"}
        </p>
      )}
      <button onClick={() => reload((t) => t + 1)}>Actualizar resumen</button>
    </details>
  );
}
