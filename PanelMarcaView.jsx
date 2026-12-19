// Panel de la marca. Dos pantallas dentro de una: la cartera de licencias con
// sus avisos, y el certificado de uso autorizado de una licencia concreta.
//
// Se llama PanelMarcaView y no PanelMarca porque en Windows la resolucion de
// modulos ignora mayusculas y "./PanelMarca" cargaria panelmarca.js.
//
// El certificado no se abre en un dialog. Un dialog imprime mal (hay reglas
// dedicadas en license.css solo para eso) y ademas el certificado es el
// documento, no un aviso sobre el documento: ocupa la pantalla entera y se
// vuelve al listado con un boton y con Escape.
import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  ShieldCheck,
  Clock,
  AlertTriangle,
  Ban,
  CalendarClock,
  Printer,
  ArrowLeft,
  ExternalLink,
  FileCheck2,
  RefreshCw,
  Check,
  X,
  FileText,
  Download,
} from "lucide-react";
import { checkAnchor } from "./verify";
import {
  cargarPanel,
  certificado,
  estadoDe,
  avisos as calcularAvisos,
  resumen as calcularResumen,
  alcance,
  filtrar,
  ordenar,
  enlaceExplorador,
  enlaceVerificacion,
  FILTROS,
  UMBRALES,
  RED,
  LIMITES,
  NOTA_UE,
} from "./panelmarca";
import { contratoBlobUrl, contratoFileName } from "./contrato";
import "./panelmarca.css";

// El contrato en PDF se genera en el navegador con los datos de la licencia.
// Abrir y descargar usan cada uno su propia URL: si se revocara al cerrar el
// certificado, la pestana abierta quedaria en blanco al recargar.
function contratoUrl(lic, origen) {
  return contratoBlobUrl(lic, {
    verificacion: enlaceVerificacion(lic.codigo, origen),
  });
}
function verContrato(lic, origen) {
  window.open(contratoUrl(lic, origen), "_blank", "noopener");
}
function descargarContrato(lic, origen) {
  const url = contratoUrl(lic, origen);
  const a = document.createElement("a");
  a.href = url;
  a.download = contratoFileName(lic);
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

// El icono acompana siempre a la etiqueta: el color es una ayuda, nunca la
// unica senal de en que estado esta una licencia.
const ICONO = {
  vigente: ShieldCheck,
  futura: CalendarClock,
  porVencer: Clock,
  urgente: AlertTriangle,
  vencida: AlertTriangle,
  revocada: Ban,
  marco: CalendarClock,
};

const fechaLarga = (t) =>
  new Date(t).toLocaleDateString("es-PE", {
    timeZone: "America/Lima",
    dateStyle: "long",
  });

const fechaHora = (t) =>
  new Date(t).toLocaleString("es-PE", {
    timeZone: "America/Lima",
    dateStyle: "long",
    timeStyle: "short",
  });

// --- Sello de anclaje -----------------------------------------------------
// Repite el criterio de PassportView: solo 'ok' afirma algo, y lo afirma
// despues de recalcular la preimagen en este navegador. Sobre datos simulados
// nunca dice "anclado en cadena", porque no lo esta.
function Sello({ lic, prueba }) {
  const [estado, set] = useState(null);
  useEffect(() => {
    let vivo = true;
    if (!lic.anchor) {
      set("pendiente");
      return;
    }
    checkAnchor(
      lic.anchor,
      lic.anchor.kind,
      lic.anchor.subject,
      lic.anchor.preimage,
    ).then((r) => vivo && set(prueba && !prueba.coincide ? "no-cuadra" : r));
    return () => {
      vivo = false;
    };
  }, [lic, prueba]);
  if (!estado) return <p className="sello comprobando" role="status">Comprobando el anclaje…</p>;
  const bien = estado === "ok";
  const tono = lic.simulado && bien ? "simulado" : bien ? "ok" : estado;
  const rotulo = lic.simulado
    ? bien
      ? "COMPROBACIÓN CORRECTA · DATOS SIMULADOS"
      : "DATOS SIMULADOS · LA COMPROBACIÓN NO CUADRA"
    : estado === "ok"
      ? "ANCLADO EN CADENA"
      : estado === "pendiente"
        ? "PENDIENTE DE ANCLAJE"
        : estado === "no-cuadra"
          ? "LOS DATOS NO COINCIDEN CON LO ANCLADO"
          : "ANCLAJE INCOMPLETO";
  return (
    <div className={"sello " + tono} role="status">
      <small>
        {bien ? <Check aria-hidden="true" /> : <AlertTriangle aria-hidden="true" />}
        {rotulo}
      </small>
      <p>
        {lic.simulado
          ? "La prueba se recalculó en este navegador y cuadra, pero procede de datos de ejemplo: no hay transacción en Base Sepolia detrás."
          : bien
            ? "La preimagen se recalculó en este navegador a partir de lo que esta página muestra, y sube hasta la raíz publicada."
            : "No se pudo confirmar el registro. No presentes este certificado como prueba hasta comprobarlo con el colectivo."}
      </p>
    </div>
  );
}

// --- Avisos ---------------------------------------------------------------
function Avisos({ lista, abrir }) {
  return (
    <section className="avisos" aria-labelledby="avisos-titulo">
      <h3 id="avisos-titulo">
        Avisos{lista.length ? ` · ${lista.length}` : ""}
      </h3>
      <div aria-live="polite">
        {lista.length === 0 ? (
          <p className="tranquilo">
            <Check aria-hidden="true" /> Ninguna licencia vence en los próximos{" "}
            {UMBRALES.aviso} días.
          </p>
        ) : (
          <ul>
            {lista.map((a, i) => {
              const Icono = ICONO[a.clave] || AlertTriangle;
              return (
                <li key={a.codigo + a.clave + i} className={"aviso " + a.tono}>
                  <Icono aria-hidden="true" />
                  <div>
                    <strong>{a.titulo}</strong>
                    <p>{a.detalle}</p>
                  </div>
                  <button className="pill" onClick={() => abrir(a.codigo)}>
                    Ver licencia
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}

// --- Tarjeta de licencia --------------------------------------------------
function Tarjeta({ lic, ahora, abrir }) {
  const e = estadoDe(lic, ahora);
  const Icono = ICONO[e.clave];
  const puntos = alcance(lic);
  return (
    <article className="licencia" aria-labelledby={"t-" + lic.codigo}>
      <header>
        <div>
          <h4 id={"t-" + lic.codigo}>{lic.titulo}</h4>
          <p className="origen">
            {[lic.colectivo, lic.pueblo, lic.region].filter(Boolean).join(" · ")}
          </p>
        </div>
        <span className={"insignia " + e.tono}>
          <Icono aria-hidden="true" />
          {e.etiqueta}
        </span>
      </header>

      <dl className="vigencia">
        <div>
          <dt>Desde</dt>
          <dd>{fechaLarga(lic.inicio)}</dd>
        </div>
        <div>
          <dt>Hasta</dt>
          <dd>{fechaLarga(lic.fin)}</dd>
        </div>
        <div>
          <dt>{e.dias >= 0 ? "Quedan" : "Venció hace"}</dt>
          <dd>{Math.abs(e.dias)} días</dd>
        </div>
      </dl>

      <ul className="alcance">
        {puntos.map((p, i) => (
          <li key={i} className={p.permite ? "si" : "no"}>
            {p.permite ? <Check aria-hidden="true" /> : <X aria-hidden="true" />}
            <span>{p.texto}</span>
          </li>
        ))}
      </ul>

      <footer>
        <button className="pill dark" onClick={() => abrir(lic.codigo)}>
          <FileCheck2 aria-hidden="true" />
          Certificado de uso autorizado
        </button>
        <button className="pill" onClick={() => verContrato(lic, location.origin)}>
          <FileText aria-hidden="true" />
          Contrato de licencia (PDF)
        </button>
      </footer>
    </article>
  );
}

// --- Certificado ----------------------------------------------------------
// Imprimible con @media print y window.print(). Sin libreria de PDF: no se
// pueden anadir dependencias en este encargo, y el dialogo de impresion del
// navegador ya ofrece "Guardar como PDF" en escritorio y movil.
function Certificado({ lic, origen, volver }) {
  const foco = useRef(null);
  const cert = certificado(lic, { origen });
  useEffect(() => {
    foco.current?.focus();
  }, []);
  useEffect(() => {
    const salir = (e) => e.key === "Escape" && volver();
    document.addEventListener("keydown", salir);
    return () => document.removeEventListener("keydown", salir);
  }, [volver]);

  // La clase va en <body> y no en el nodo: las reglas de impresion tienen que
  // poder ocultar todo lo que NO es el certificado, y eso se dice desde arriba.
  // Se quita en 'afterprint' y no justo despues de print(), porque en algunos
  // navegadores print() devuelve antes de que el usuario cierre el dialogo.
  const imprimir = useCallback(() => {
    const quitar = () => {
      document.body.classList.remove("imprimiendo-certificado");
      window.removeEventListener("afterprint", quitar);
    };
    window.addEventListener("afterprint", quitar);
    document.body.classList.add("imprimiendo-certificado");
    window.print();
  }, []);
  useEffect(
    () => () => document.body.classList.remove("imprimiendo-certificado"),
    [],
  );

  const Icono = ICONO[cert.estado.clave];
  return (
    <section className="certificado" aria-labelledby="cert-titulo">
      <div className="mandos noimprimir">
        <button className="pill" onClick={volver}>
          <ArrowLeft aria-hidden="true" />
          Volver al listado
        </button>
        <button className="pill dark" onClick={() => verContrato(lic, origen)}>
          <FileText aria-hidden="true" />
          Ver contrato de licencia (PDF)
        </button>
        <button className="pill" onClick={() => descargarContrato(lic, origen)}>
          <Download aria-hidden="true" />
          Descargar contrato
        </button>
        <button className="pill" onClick={imprimir}>
          <Printer aria-hidden="true" />
          Imprimir certificado
        </button>
      </div>

      <div className="hoja">
        <header className="membrete">
          <p className="marca">SHINAN</p>
          <p className="clase">Certificado de uso autorizado</p>
        </header>

        <h2 id="cert-titulo" tabIndex={-1} ref={foco}>
          {cert.diseno.titulo}
        </h2>

        {cert.simulado && (
          <p className="simulacion" role="status">
            <AlertTriangle aria-hidden="true" />
            Datos simulados. Este documento muestra la forma del certificado;
            ninguna de estas licencias existe y no tiene validez alguna.
          </p>
        )}

        <dl className="hechos">
          <div>
            <dt>Diseño</dt>
            <dd>
              {cert.diseno.titulo}
              <br />
              <code>{cert.diseno.id}</code>
            </dd>
          </div>
          <div>
            <dt>Comunidad que autoriza</dt>
            <dd>
              {cert.comunidad.colectivo}
              {cert.comunidad.pueblo ? ` · pueblo ${cert.comunidad.pueblo}` : ""}
              {cert.diseno.region ? ` · ${cert.diseno.region}, Perú` : ""}
            </dd>
          </div>
          <div>
            <dt>Empresa autorizada</dt>
            <dd>{cert.empresa}</dd>
          </div>
          <div>
            <dt>Vigencia</dt>
            <dd>
              Desde {fechaHora(cert.desde)}
              <br />
              Hasta {fechaHora(cert.hasta)} (hora de Lima)
              <br />
              <span className={"insignia " + cert.estado.tono}>
                <Icono aria-hidden="true" />
                {cert.estado.etiqueta}
              </span>
            </dd>
          </div>
        </dl>

        <h3>Qué autoriza exactamente</h3>
        <ul className="alcance">
          {cert.autoriza.map((p, i) => (
            <li key={i} className={p.permite ? "si" : "no"}>
              {p.permite ? <Check aria-hidden="true" /> : <X aria-hidden="true" />}
              <span>{p.texto}</span>
            </li>
          ))}
        </ul>

        <h3>Cómo comprobarlo</h3>
        <Sello lic={lic} prueba={cert.prueba} />
        <dl className="prueba">
          <div>
            <dt>Enlace de verificación</dt>
            <dd>
              {cert.verificacion ? (
                <a
                  href={cert.verificacion}
                  target="_blank"
                  rel="noreferrer noopener"
                >
                  {cert.verificacion}
                </a>
              ) : (
                "No disponible"
              )}
            </dd>
          </div>
          {cert.prueba ? (
            <>
              <div>
                <dt>Hoja (SHA-256 de la preimagen)</dt>
                <dd>
                  <code>{cert.prueba.hoja}</code>
                </dd>
              </div>
              <div>
                <dt>Raíz de Merkle publicada</dt>
                <dd>
                  <code>{cert.prueba.raiz}</code>
                </dd>
              </div>
              <div>
                <dt>Preimagen</dt>
                <dd>
                  <code>{cert.prueba.preimagen}</code>
                  <br />
                  <small>
                    diseño | prendas | meses | inicio y fin en milisegundos.
                    Recalculada en este navegador y{" "}
                    {cert.prueba.coincide
                      ? "coincide con la anclada"
                      : "NO coincide con la anclada"}
                    . Pasos de prueba hasta la raíz: {cert.prueba.pasos}.
                  </small>
                </dd>
              </div>
              <div>
                <dt>Transacción · {cert.prueba.red}</dt>
                <dd>
                  <code>{cert.prueba.tx}</code>
                  <br />
                  {cert.simulado ? (
                    <small>
                      Transacción de ejemplo: no existe en{" "}
                      {RED[cert.prueba.chain] || "la red"} y por eso no se
                      enlaza al explorador.
                    </small>
                  ) : cert.prueba.explorador ? (
                    <a
                      href={cert.prueba.explorador}
                      target="_blank"
                      rel="noreferrer noopener"
                    >
                      <ExternalLink aria-hidden="true" />
                      Ver en el explorador de {cert.prueba.red}
                    </a>
                  ) : (
                    <small>Sin enlace al explorador para esta red.</small>
                  )}
                </dd>
              </div>
            </>
          ) : (
            <div>
              <dt>Prueba en cadena</dt>
              <dd>
                Pendiente de anclaje. La licencia existe en el registro, pero su
                raíz todavía no se ha publicado.
              </dd>
            </div>
          )}
        </dl>

        <h3>Qué acredita este documento y qué no</h3>
        <ul className="limites">
          {LIMITES.map((l, i) => (
            <li key={i}>{l}</li>
          ))}
        </ul>
        <p className="notaue">{NOTA_UE}</p>
        <p className="pie">
          Certificado emitido por SHINAN · código de licencia{" "}
          <code>{cert.codigo}</code>
        </p>
      </div>
    </section>
  );
}

// --- Panel ----------------------------------------------------------------
export function PanelMarca({
  empresa = "Atelier Mapacho SAC",
  cargar,
  origen = typeof location === "undefined" ? undefined : location.origin,
}) {
  const [filas, set] = useState(undefined),
    [filtro, elegir] = useState("todas"),
    [abierta, abrir] = useState(null),
    [tick, recargar] = useState(0);
  // El reloj se congela por render para que el estado de una licencia no
  // cambie entre la tarjeta y su certificado durante la misma lectura.
  const [ahora] = useState(() => Date.now());

  // `cargar` entra en las dependencias a proposito: quien integre con Supabase
  // debe pasar una referencia estable (useCallback o una funcion de modulo). Si
  // se pasa una funcion creada en cada render del padre, cada render del padre
  // vuelve a consultar. Dejarla fuera seria peor: un cambio de fuente de datos
  // no se notaria.
  useEffect(() => {
    let vivo = true;
    set(undefined);
    cargarPanel({ empresa, ahora, cargar })
      .then((r) => vivo && set(Array.isArray(r) ? r : (r?.data ?? [])))
      .catch(() => vivo && set(false));
    return () => {
      vivo = false;
    };
  }, [empresa, cargar, tick, ahora]);

  if (filas === undefined)
    return (
      <div className="panelmarca">
        <p className="cargando" role="status">
          Consultando tus licencias…
        </p>
      </div>
    );

  if (filas === false)
    return (
      <div className="panelmarca">
        <p className="fallo" role="alert">
          <AlertTriangle aria-hidden="true" />
          No se pudieron cargar tus licencias. Revisa la conexión.
        </p>
        <button className="pill dark" onClick={() => recargar((n) => n + 1)}>
          <RefreshCw aria-hidden="true" />
          Volver a consultar
        </button>
      </div>
    );

  const lic = filas.find((f) => f.codigo === abierta);
  if (lic)
    return (
      <div className="panelmarca">
        <Certificado lic={lic} origen={origen} volver={() => abrir(null)} />
      </div>
    );

  const cuenta = calcularResumen(filas, ahora);
  const lista = ordenar(filtrar(filas, filtro, ahora), ahora);

  return (
    <div className="panelmarca">
      <header className="cabecera">
        <div>
          <h2>Panel de la marca</h2>
          <p>
            {empresa} · {cuenta.total} licencias registradas. Aquí está qué
            tienes autorizado, hasta cuándo, y el certificado que puedes
            enseñarle a tu cliente o a una auditoría.
          </p>
        </div>
        <dl className="contadores" role="status">
          <div className="verde">
            <dt>Vigentes</dt>
            <dd>{cuenta.vigentes}</dd>
          </div>
          <div className="oxido">
            <dt>Por vencer</dt>
            <dd>{cuenta.porVencer}</dd>
          </div>
          <div className="rojo">
            <dt>Vencidas</dt>
            <dd>{cuenta.vencidas}</dd>
          </div>
          <div className="rojo">
            <dt>Revocadas</dt>
            <dd>{cuenta.revocadas}</dd>
          </div>
        </dl>
      </header>

      <Avisos lista={calcularAvisos(filas, ahora)} abrir={abrir} />

      <div className="filtros" role="group" aria-label="Filtrar licencias">
        {FILTROS.map(([clave, texto]) => (
          <button
            key={clave}
            className={"pill" + (filtro === clave ? " activo" : "")}
            aria-pressed={filtro === clave}
            onClick={() => elegir(clave)}
          >
            {texto}
          </button>
        ))}
      </div>

      {lista.length === 0 ? (
        <p className="vacio" role="status">
          No hay licencias en este filtro.
        </p>
      ) : (
        <div className="cartera">
          {lista.map((l) => (
            <Tarjeta key={l.codigo} lic={l} ahora={ahora} abrir={abrir} />
          ))}
        </div>
      )}
    </div>
  );
}

export default PanelMarca;
export { Certificado, Sello, Avisos, Tarjeta, enlaceExplorador };
