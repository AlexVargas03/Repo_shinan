import React from "react";
import {
  Clock, AlertTriangle, Check, X, ArrowUp, ArrowDown, ArrowRight,
  MessageSquare, Gavel, Send, Handshake,
} from "lucide-react";
import {
  ESTADOS, ACCIONES, TERMINOS, ETIQUETAS, PLAZOS,
  resumen, hilo, diferencias, validarRonda, exigeAsamblea,
  vencimiento, estadoPlazo,
} from "./cotizacion";
import "./cotizacion.css";

// La mesa de negociacion, vista desde cualquiera de los dos lados. El mismo
// componente sirve a la empresa y al colectivo: lo que cambia es 'lado', y de
// ahi cuelga todo lo demas. Dos vistas separadas habrian significado dos
// sitios donde arreglar la misma regla de turno.
//
// Tres cosas que la interfaz tiene que dejar claras, por orden:
//   1. A quien le toca mover. Es la pregunta que trae aqui a la gente.
//   2. Cuanto plazo queda, en semanas.
//   3. Que se movio en la ultima contrapropuesta, no los siete campos otra vez.

const FMT = new Intl.NumberFormat("es-PE");
const soles = (n) => "S/ " + FMT.format(n);

const fecha = (d) =>
  new Date(d).toLocaleDateString("es-PE", { day: "numeric", month: "long", year: "numeric" });

const NOMBRE_CAMPO = {
  fee: "Importe",
  units: "Unidades",
  months: "Duración",
  territorio: "Territorio",
  soportes: "Soportes",
  derivada: "Obra derivada",
};

function valor(campo, v) {
  if (v === undefined || v === null) return "—";
  if (campo === "fee") return soles(v);
  if (campo === "months") return v + (v === 1 ? " mes" : " meses");
  if (campo === "units") return FMT.format(v) + " u.";
  if (campo === "derivada") return v ? "Permitida" : "No permitida";
  if (Array.isArray(v)) return v.map((x) => ETIQUETAS[x] || x).join(" · ");
  return ETIQUETAS[v] || v;
}

// --- piezas pequenas -------------------------------------------------------

function Plazo({ plazo }) {
  if (!plazo) return null;
  const grave = plazo.nivel === "vencido" || plazo.nivel === "ultimo";
  return (
    <p className={"plazo plazo-" + plazo.nivel}>
      {grave ? <AlertTriangle size={14} aria-hidden="true" /> : <Clock size={14} aria-hidden="true" />}
      <span>{plazo.texto}</span>
    </p>
  );
}

function Turno({ r, lado }) {
  // El estado se anuncia por texto, no solo por color: role=status para que un
  // lector de pantalla lo lea cuando cambia.
  const quien = r.turno === lado ? "Te toca a ti" : r.turno === "colectivo"
    ? "Le toca al colectivo" : r.turno === "comprador" ? "Le toca a la empresa" : null;
  return (
    <div className={"turno turno-" + r.estado} role="status">
      <p className="turno-estado">
        {r.abierta ? <Clock size={15} aria-hidden="true" />
          : r.estado === "aceptada" ? <Check size={15} aria-hidden="true" />
          : <X size={15} aria-hidden="true" />}
        <strong>{r.etiqueta}</strong>
      </p>
      {quien && <p className="turno-quien">{quien}</p>}
      <p className="turno-explica">{r.explica}</p>
      <Plazo plazo={r.plazo} />
    </div>
  );
}

function Condiciones({ ronda, titulo }) {
  if (!ronda) return null;
  return (
    <div className="condiciones">
      {titulo && <h4>{titulo}</h4>}
      <dl>
        {Object.keys(NOMBRE_CAMPO).map((c) => (
          <div key={c}>
            <dt>{NOMBRE_CAMPO[c]}</dt>
            <dd>{valor(c, ronda[c === "soportes" ? "soportes" : c])}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

// Lo que se movio respecto de la ronda anterior. Es la pieza mas util de toda
// la pantalla: quien recibe una contrapropuesta no quiere releer el pliego.
function Cambios({ previa, nueva }) {
  const d = diferencias(previa, nueva);
  if (!d.length) return null;
  const flecha = { sube: ArrowUp, baja: ArrowDown, cambia: ArrowRight, igual: ArrowRight };
  return (
    <ul className="cambios">
      {d.map((x) => {
        const Icono = flecha[x.direccion];
        return (
          <li key={x.campo} className={"cambio-" + x.direccion}>
            <Icono size={13} aria-hidden="true" />
            <span className="cambio-campo">{NOMBRE_CAMPO[x.campo]}</span>
            <span className="cambio-antes">{valor(x.campo, x.antes)}</span>
            <span aria-hidden="true">→</span>
            <span className="cambio-ahora">{valor(x.campo, x.ahora)}</span>
          </li>
        );
      })}
    </ul>
  );
}

function Hilo({ rondas, mensajes, lado }) {
  const items = hilo(rondas, mensajes);
  if (!items.length) return <p className="vacio">Todavía no hay movimientos.</p>;
  return (
    <ol className="hilo">
      {items.map((it, i) => {
        const mio = it.lado === lado;
        const quien = it.lado === "colectivo" ? "El colectivo" : "La empresa";
        if (it.tipo === "mensaje")
          return (
            <li key={"m" + it.dato.id} className={"hilo-mensaje" + (mio ? " mio" : "")}>
              <p className="hilo-quien">
                <MessageSquare size={13} aria-hidden="true" /> {mio ? "Tú" : quien}
                <time dateTime={it.en}>{fecha(it.en)}</time>
              </p>
              <p className="hilo-cuerpo">{it.dato.cuerpo}</p>
            </li>
          );
        const previa = rondas.filter((r) => r.numero < it.dato.numero).slice(-1)[0];
        return (
          <li key={"r" + it.dato.id} className={"hilo-ronda" + (mio ? " mio" : "")}>
            <p className="hilo-quien">
              <Handshake size={13} aria-hidden="true" />
              {mio ? "Tú propusiste" : quien + " propuso"} · ronda {it.dato.numero}
              <time dateTime={it.en}>{fecha(it.en)}</time>
            </p>
            {previa ? <Cambios previa={previa} nueva={it.dato} />
              : <Condiciones ronda={it.dato} />}
            {it.dato.nota && <p className="hilo-nota">{it.dato.nota}</p>}
            <p className="hilo-fee">{soles(it.dato.fee)}</p>
          </li>
        );
      })}
    </ol>
  );
}

// --- el formulario de una ronda --------------------------------------------

function Proponer({ lado, base, marco, onEnviar, onCancelar }) {
  const [v, setV] = React.useState(() => ({
    fee: base?.fee ?? "",
    units: base?.units ?? "",
    months: base?.months ?? "",
    territorio: base?.territorio ?? "nacional",
    soportes: base?.soportes ?? [],
    derivada: base?.derivada ?? false,
    nota: "",
  }));
  const [tocado, setTocado] = React.useState(false);
  const num = (x) => (x === "" ? undefined : Number(x));
  const limpio = { ...v, fee: num(v.fee), units: num(v.units), months: num(v.months) };
  const problemas = validarRonda(limpio, marco);
  const asamblea = exigeAsamblea(problemas);
  const de = (c) => (tocado ? problemas.find((x) => x.campo === c) : null);
  const vence = vencimiento(new Date(), lado);
  const dias = PLAZOS[lado === "colectivo" ? "comprador" : "colectivo"];

  const set = (c) => (e) =>
    setV((x) => ({ ...x, [c]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));

  const soporte = (s) => () =>
    setV((x) => ({
      ...x,
      soportes: x.soportes.includes(s) ? x.soportes.filter((y) => y !== s) : [...x.soportes, s],
    }));

  return (
    <form
      className="proponer"
      onSubmit={(e) => {
        e.preventDefault();
        setTocado(true);
        if (!problemas.length) onEnviar(limpio);
      }}
    >
      <h4>Proponer condiciones</h4>

      <div className="fila">
        <label className="campo">
          <span>Importe para el colectivo (S/)</span>
          <input type="number" min="1" inputMode="numeric" value={v.fee} onChange={set("fee")}
            aria-invalid={!!de("fee")} aria-describedby={de("fee") ? "e-fee" : undefined} />
          {de("fee") && <em id="e-fee" className="error">{de("fee").texto}</em>}
        </label>
        <label className="campo">
          <span>Unidades a producir</span>
          <input type="number" min="1" inputMode="numeric" value={v.units} onChange={set("units")}
            aria-invalid={!!de("units")} aria-describedby={de("units") ? "e-units" : undefined} />
          {de("units") && <em id="e-units" className="error">{de("units").texto}</em>}
        </label>
        <label className="campo">
          <span>Duración (meses)</span>
          <input type="number" min="1" max="120" inputMode="numeric" value={v.months} onChange={set("months")}
            aria-invalid={!!de("months")} aria-describedby={de("months") ? "e-months" : undefined} />
          {de("months") && <em id="e-months" className="error">{de("months").texto}</em>}
        </label>
      </div>

      <label className="campo">
        <span>Territorio</span>
        <select value={v.territorio} onChange={set("territorio")}>
          {TERMINOS.territorio.map((t) => (
            <option key={t} value={t}>{ETIQUETAS[t]}</option>
          ))}
        </select>
      </label>

      <fieldset className="campo">
        <legend>Soportes donde se va a usar</legend>
        <div className="fichas">
          {TERMINOS.soportes.map((s) => (
            <label key={s} className={"ficha" + (v.soportes.includes(s) ? " puesta" : "")}>
              <input type="checkbox" checked={v.soportes.includes(s)} onChange={soporte(s)} />
              <span>{ETIQUETAS[s]}</span>
            </label>
          ))}
        </div>
        {de("soportes") && <em className="error">{de("soportes").texto}</em>}
      </fieldset>

      <label className="campo recuadro">
        <input type="checkbox" checked={v.derivada} onChange={set("derivada")} />
        <span>
          Se permite obra derivada
          <em>La marca podría modificar el diseño para adaptarlo. Dilo solo si la comunidad lo aceptó.</em>
        </span>
      </label>

      <label className="campo">
        <span>Nota (opcional)</span>
        <textarea rows="3" value={v.nota} onChange={set("nota")} maxLength={600} />
        {de("nota") && <em className="error">{de("nota").texto}</em>}
      </label>

      {asamblea && (
        <p className="aviso-asamblea" role="alert">
          <Gavel size={15} aria-hidden="true" />
          <span>
            Esto queda fuera del reglamento del colectivo. No se arregla negociando:
            hace falta un acta de asamblea que lo autorice.
          </span>
        </p>
      )}

      <p className="aviso-plazo">
        <Clock size={14} aria-hidden="true" />
        <span>
          La otra parte tendrá {dias} días para responder, hasta el {fecha(vence)}.
          Si no responde, la solicitud caduca y se puede volver a empezar.
        </span>
      </p>

      <div className="botones">
        <button type="submit" className="principal">
          <Send size={15} aria-hidden="true" /> Enviar propuesta
        </button>
        <button type="button" onClick={onCancelar}>Cancelar</button>
      </div>
    </form>
  );
}

// --- la vista --------------------------------------------------------------

export function Cotizacion({
  solicitud = {},
  rondas = [],
  mensajes = [],
  lado = "comprador",
  marco = {},
  ahora,
  onProponer = () => {},
  onAceptar = () => {},
  onMover = () => {},
  onDecir = () => {},
}) {
  const [abriendo, setAbriendo] = React.useState(false);
  const [dicho, setDicho] = React.useState("");
  const r = resumen(solicitud, rondas, lado, ahora ?? new Date());
  const ultima = r.ultima;
  const previa = ultima ? rondas.filter((x) => x.numero < ultima.numero).slice(-1)[0] : null;
  const puedeAceptar = r.acciones.includes("aceptar");
  const puedeProponer = r.acciones.includes("proponer");

  return (
    <section className="cotizacion">
      <header className="cabecera">
        <div>
          <h2>{solicitud.title || "Solicitud de licencia"}</h2>
          <p className="sub">
            {solicitud.collective} · {solicitud.company}
            {r.rondas > 0 && <> · {r.rondas} ronda{r.rondas === 1 ? "" : "s"}</>}
          </p>
        </div>
      </header>

      <div className="cuerpo">
        <div className="columna-hilo">
          <h3>Conversación</h3>
          <Hilo rondas={rondas} mensajes={mensajes} lado={lado} />

          {r.abierta && (
            <form
              className="decir"
              onSubmit={(e) => {
                e.preventDefault();
                if (dicho.trim()) { onDecir(dicho.trim()); setDicho(""); }
              }}
            >
              <label className="campo">
                <span>Escribir un mensaje</span>
                <textarea rows="2" value={dicho} maxLength={1200}
                  onChange={(e) => setDicho(e.target.value)} />
              </label>
              <button type="submit" disabled={!dicho.trim()}>Enviar</button>
            </form>
          )}
        </div>

        <aside className="columna-estado">
          <Turno r={r} lado={lado} />

          {ultima && (
            <>
              <Condiciones ronda={ultima} titulo="Sobre la mesa" />
              {previa && (
                <div className="bloque">
                  <h4>Qué cambió</h4>
                  <Cambios previa={previa} nueva={ultima} />
                </div>
              )}
            </>
          )}

          {(marco.min_fee || marco.max_months) && (
            <div className="bloque marco">
              <h4><Gavel size={13} aria-hidden="true" /> Reglamento del colectivo</h4>
              <ul>
                {marco.min_fee && <li>Tarifa mínima: {soles(marco.min_fee)}</li>}
                {marco.max_months && <li>Duración máxima: {marco.max_months} meses</li>}
              </ul>
              <p className="nota-marco">
                Lo aprobó la asamblea y está anclado. Salirse de aquí exige un acta nueva.
              </p>
            </div>
          )}

          {r.abierta && !abriendo && (
            <div className="acciones">
              {puedeAceptar && (
                <button className="principal" onClick={() => onAceptar(ultima.id)}>
                  <Check size={15} aria-hidden="true" /> {ACCIONES.aceptar.etiqueta}
                </button>
              )}
              {puedeProponer && (
                <button onClick={() => setAbriendo(true)}>
                  <Handshake size={15} aria-hidden="true" /> {ACCIONES.proponer.etiqueta}
                </button>
              )}
              {r.acciones.includes("acusar") && (
                <button onClick={() => onMover("acusar")}>{ACCIONES.acusar.etiqueta}</button>
              )}
              {r.acciones.includes("rechazar") && (
                <button className="grave" onClick={() => onMover("rechazar")}>
                  {ACCIONES.rechazar.etiqueta}
                </button>
              )}
              {r.acciones.includes("retirar") && (
                <button className="grave" onClick={() => onMover("retirar")}>
                  {ACCIONES.retirar.etiqueta}
                </button>
              )}
            </div>
          )}

          {r.estado === "aceptada" && (
            <p className="siguiente" role="status">
              <Check size={15} aria-hidden="true" />
              <span>
                Condiciones acordadas. Falta la doble firma —representante y autoría—
                para emitir la licencia. Aceptar condiciones todavía no es consentir.
              </span>
            </p>
          )}
        </aside>
      </div>

      {abriendo && (
        <div className="panel-proponer">
          <Proponer
            lado={lado}
            base={ultima}
            marco={marco}
            onCancelar={() => setAbriendo(false)}
            onEnviar={(x) => { setAbriendo(false); onProponer(x); }}
          />
        </div>
      )}
    </section>
  );
}

export default Cotizacion;
