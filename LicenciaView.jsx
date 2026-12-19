// Pantalla de los niveles de licencia. Dos piezas que se usan por separado:
// 'Niveles', que es con lo que una marca elige, y 'AlcanceDeLicencia', que es
// lo que se lee de una licencia ya emitida.
//
// Se llama LicenciaView y no Licencia porque en Windows la resolucion de
// modulos ignora mayusculas y "./Licencia" cargaria licencia.js. Ya paso con
// Ruta.jsx.
//
// Las tarjetas son 'radio' de verdad, no divs con onClick: asi el lector de
// pantalla anuncia "opcion 2 de 4" y las flechas del teclado recorren el
// grupo sin que haya que programarlo.
import React, { useId } from "react";
import {
  Check,
  Lock,
  Users,
  Globe,
  Ruler,
  CalendarClock,
  Layers,
  PencilOff,
  AlertCircle,
  PackageCheck,
  Ban,
} from "lucide-react";
import {
  NIVELES,
  TERRITORIOS,
  SOPORTES,
  DERIVADA,
  ESTADO,
  CAUSAS_REVOCACION,
  nivelPorId,
  nivelesDe,
  cabeEnNivel,
  nivelSugerido,
  precioDeNivel,
  estadoLicencia,
} from "./licencia";
import "./licencia.css";

const money = (n) =>
  new Intl.NumberFormat("es-PE", {
    style: "currency",
    currency: "PEN",
    maximumFractionDigits: 0,
  }).format(n);

const fecha = (t) =>
  t
    ? new Date(t).toLocaleDateString("es-PE", {
        dateStyle: "long",
        timeZone: "America/Lima",
      })
    : "";

// Una linea de alcance. El icono acompana al texto y nunca lo sustituye: el
// icono solo seria una pista para quien ya sabe que significa.
const Dato = ({ icono: Icono, etiqueta, children }) => (
  <li>
    <Icono aria-hidden="true" />
    <span className="et">{etiqueta}</span>
    <span className="valor">{children}</span>
  </li>
);

function Alcance({ nivel, pedido }) {
  const cabe = pedido ? cabeEnNivel(nivel.id, pedido) : { ok: true, excesos: [] };
  const falla = (campo) => cabe.excesos.some((e) => e.campo === campo);
  return (
    <ul className="alcance">
      <Dato icono={Ruler} etiqueta="Tirada">
        <b className={falla("units") ? "pasa" : undefined}>
          Hasta {nivel.unidades.toLocaleString("es-PE")} unidades
        </b>
      </Dato>
      <Dato icono={CalendarClock} etiqueta="Duración">
        <b className={falla("months") ? "pasa" : undefined}>
          Hasta {nivel.meses} meses
        </b>
      </Dato>
      <Dato icono={Globe} etiqueta="Territorio">
        <b className={falla("territory") ? "pasa" : undefined}>
          {TERRITORIOS[nivel.territorio].nombre}
        </b>
      </Dato>
      <Dato icono={Layers} etiqueta="Soportes">
        {nivel.soportes.map((s) => SOPORTES[s]).join(" · ")}
      </Dato>
      <Dato icono={PencilOff} etiqueta="Obra derivada">
        {DERIVADA[nivel.derivada]}
      </Dato>
    </ul>
  );
}

// Selector de nivel. 'habilitados' es la fila de collective_tiers del
// colectivo; sin ella solo se ofrecen los no exclusivos, que es lo mismo que
// hace check_tier en la base.
export function Niveles({
  pedido = {},
  valor,
  onElegir,
  habilitados = null,
  minFee = null,
}) {
  const grupo = useId();
  const ofrecidos = nivelesDe(habilitados);
  const sugerido = nivelSugerido(pedido);
  const elegido = nivelPorId(valor);
  const excesos = elegido ? cabeEnNivel(elegido.id, pedido).excesos : [];
  const precio = elegido
    ? precioDeNivel({ ...pedido, tier: elegido.id, minFee })
    : null;
  return (
    <div className="niveles">
      <fieldset>
        <legend>Nivel de licencia</legend>
        <p className="guia">
          El nivel fija hasta dónde llega el permiso. Cambiarlo después de
          emitida la licencia no es posible: queda anclado con ella.
        </p>
        <div className="tarjetas">
          {ofrecidos.map((n) => {
            const cabe = cabeEnNivel(n.id, pedido).ok;
            const id = `${grupo}-${n.id}`;
            return (
              <div
                key={n.id}
                className={
                  "tarjeta" +
                  (valor === n.id ? " puesta" : "") +
                  (n.exclusiva ? " exclusiva" : "")
                }
              >
                <input
                  type="radio"
                  id={id}
                  name={grupo}
                  value={n.id}
                  checked={valor === n.id}
                  onChange={() => onElegir && onElegir(n.id)}
                  aria-describedby={`${id}-d`}
                />
                <label htmlFor={id}>
                  <span className="cabeza">
                    <b>{n.nombre}</b>
                    {n.exclusiva ? (
                      <span className="marca">
                        <Lock aria-hidden="true" />
                        Exclusiva
                      </span>
                    ) : (
                      sugerido &&
                      sugerido.id === n.id && (
                        <span className="marca sugerida">
                          <Check aria-hidden="true" />
                          Le corresponde
                        </span>
                      )
                    )}
                  </span>
                  <span className="resumen" id={`${id}-d`}>
                    {n.resumen}
                  </span>
                  <span className="precio">
                    Desde {money(n.base)}
                    {!cabe && (
                      <span className="aviso">
                        <AlertCircle aria-hidden="true" />
                        Su pedido excede este nivel
                      </span>
                    )}
                  </span>
                </label>
                <Alcance nivel={n} pedido={pedido} />
              </div>
            );
          })}
        </div>
      </fieldset>

      <div className="resultado" role="status">
        {!elegido ? (
          <p>Elija un nivel para ver el importe de referencia.</p>
        ) : (
          <>
            <p className="cifra">
              <small>IMPORTE DE REFERENCIA · {elegido.nombre}</small>
              <b>{precio ? money(precio) : "A convenir en asamblea"}</b>
            </p>
            <p className="letra">
              Es el importe que recibe el colectivo. El servicio de la
              plataforma lo paga la empresa aparte, según el reglamento del
              colectivo.
            </p>
          </>
        )}
      </div>

      {excesos.length > 0 && (
        <p className="nota marcada" role="alert">
          <AlertCircle aria-hidden="true" />
          <span>
            El pedido excede el nivel: {excesos.map((e) => e.texto).join(". ")}.
            La solicitud no se rechaza: queda marcada para que la asamblea la
            vea.
          </span>
        </p>
      )}

      {elegido?.exclusiva && (
        <p className="nota exclusiva" role="alert">
          <Users aria-hidden="true" />
          <span>
            La exclusiva retira el diseño de la vitrina del rubro mientras dure.
            Eso no lo decide el representante: hace falta un acta de asamblea, y
            una asamblea se reúne cuando se reúne. Cuente semanas, no días.
          </span>
        </p>
      )}
    </div>
  );
}

// Alcance y estado de una licencia emitida. 'alcance' es lo que devuelve
// public.license_scope, que no incluye el importe a proposito.
export function AlcanceDeLicencia({ alcance, revocacion = null }) {
  if (!alcance || !alcance.tier) return null;
  const nivel = nivelPorId(alcance.tier);
  const estado =
    alcance.state ||
    estadoLicencia({
      accepted_at: alcance.start,
      expires_at: alcance.end,
      sell_off_until: alcance.sell_off_until,
      revoked_at: revocacion?.at,
    });
  const [texto, tono] = ESTADO[estado] || ESTADO.sin_emitir;
  const Icono =
    estado === "revocada" ? Ban : estado === "vigente" ? Check : PackageCheck;
  return (
    <section className="licencia-alcance">
      <h3>
        {nivel ? nivel.nombre : alcance.tier}
        {alcance.exclusive && (
          <span className="marca">
            <Lock aria-hidden="true" />
            Exclusiva
          </span>
        )}
      </h3>
      <p className={"sello " + tono}>
        <Icono aria-hidden="true" />
        {texto}
      </p>
      <ul className="alcance">
        <Dato icono={Ruler} etiqueta="Autorizado">
          {alcance.units?.toLocaleString("es-PE")} de un máximo de{" "}
          {alcance.max_units?.toLocaleString("es-PE")} unidades
        </Dato>
        <Dato icono={Globe} etiqueta="Territorio">
          {TERRITORIOS[alcance.territory]?.nombre || alcance.territory}
        </Dato>
        <Dato icono={Layers} etiqueta="Soportes">
          {(alcance.supports || []).map((s) => SOPORTES[s] || s).join(" · ")}
        </Dato>
        <Dato icono={PencilOff} etiqueta="Obra derivada">
          {DERIVADA[alcance.derivative] || alcance.derivative}
        </Dato>
        <Dato icono={CalendarClock} etiqueta="Fabricación">
          Hasta el {fecha(alcance.end)}
        </Dato>
        {alcance.sell_off_until && (
          <Dato icono={PackageCheck} etiqueta="Venta de lo fabricado">
            Hasta el {fecha(alcance.sell_off_until)}
          </Dato>
        )}
      </ul>
      {estado === "liquidacion" && (
        <p className="nota" role="status">
          <PackageCheck aria-hidden="true" />
          <span>
            El plazo para fabricar terminó. Lo ya fabricado puede venderse hasta
            el {fecha(alcance.sell_off_until)}. Si era exclusiva, el diseño ya
            volvió a la vitrina.
          </span>
        </p>
      )}
      {revocacion && (
        <p className="nota marcada" role="alert">
          <Ban aria-hidden="true" />
          <span>
            Revocada el {fecha(revocacion.at)}
            {revocacion.cause && CAUSAS_REVOCACION[revocacion.cause]
              ? ` · ${CAUSAS_REVOCACION[revocacion.cause]}`
              : ""}
            . La revocación queda anclada igual que la licencia.
          </span>
        </p>
      )}
    </section>
  );
}

// Lista de niveles sin selector, para una ficha publica o el panel del
// colectivo: las mismas condiciones, solo que de lectura.
export function TablaDeNiveles({ habilitados = null }) {
  const ofrecidos = nivelesDe(habilitados);
  return (
    <div className="niveles tabla">
      {NIVELES.map((n) => {
        const activo = ofrecidos.some((o) => o.id === n.id);
        return (
          <div key={n.id} className={"tarjeta" + (activo ? "" : " apagada")}>
            <span className="cabeza">
              <b>{n.nombre}</b>
              <span className="marca">
                {activo ? (
                  <>
                    <Check aria-hidden="true" />
                    Habilitado
                  </>
                ) : (
                  <>
                    <Ban aria-hidden="true" />
                    No habilitado
                  </>
                )}
              </span>
            </span>
            <span className="resumen">{n.resumen}</span>
            <Alcance nivel={n} />
          </div>
        );
      })}
    </div>
  );
}
