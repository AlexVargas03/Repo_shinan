import React, { useState, useMemo, useEffect, useRef } from "react";
import {
  BadgeCheck,
  AlertTriangle,
  Lock,
  ImageOff,
  SlidersHorizontal,
  ChevronDown,
  RotateCcw,
} from "lucide-react";
import {
  EJEMPLOS,
  FILTROS_VACIOS,
  DISPONIBILIDADES,
  ORDENES,
  clasificacionDe,
  accionDe,
  filtrar,
  ordenar,
  paginar,
  resumenTexto,
  leerFiltros,
  escribirFiltros,
  hayFiltros,
  regionesDe,
  tecnicasDe,
} from "./catalogo";
import "./catalogo.css";

// Escaparate del catalogo de licencias.
//
// Dos cosas la separan de una galeria: el recuento de lo que NO se licencia va
// siempre a la vista, y un diseno no licenciable se dibuja sin ningun control.
// No es que el boton este desactivado: es que no existe. Un boton gris sigue
// diciendo "esto se podria comprar", y sobre un motivo que la comunidad
// registro para protegerlo eso es una afirmacion falsa.
//
// El componente no sabe navegar. Al pulsar una tarjeta llama a onAbrir(id) y
// se acaba su responsabilidad; la ficha del diseno es otro modulo y el
// cableado va en la integracion.

const ICONO = {
  disponible: <BadgeCheck size={14} strokeWidth={2.5} aria-hidden="true" />,
  aviso: <AlertTriangle size={14} strokeWidth={2.5} aria-hidden="true" />,
  candado: <Lock size={13} strokeWidth={2.5} aria-hidden="true" />,
};

function Tarjeta({ obra, onAbrir }) {
  const c = clasificacionDe(obra);
  const accion = accionDe(obra);

  const cuerpo = (
    <>
      <span className="catalogo-foto">
        {obra.photo ? (
          <img src={obra.photo} alt={"Diseño: " + obra.title} loading="lazy" />
        ) : (
          // Marcador explicito y no un recuadro vacio: una obra sin foto
          // todavia existe en el registro, y la rejilla no debe sugerir que
          // falla la carga.
          <span className="catalogo-sinfoto">
            <ImageOff size={20} strokeWidth={1.8} aria-hidden="true" />
            Sin fotografía
          </span>
        )}
      </span>
      <span className="catalogo-datos">
        <strong className="catalogo-titulo">{obra.title}</strong>
        <span className="catalogo-colectivo">{obra.collective}</span>
        <span className="catalogo-meta">
          {obra.region} · {obra.technique}
        </span>
        <span className={"catalogo-sello " + c.icono}>
          {ICONO[c.icono]}
          <span>{c.etiqueta}</span>
        </span>
        {/* El precio depende del nivel de licencia, que es otro modulo. Hasta
            entonces el hueco dice de que depende en vez de un importe
            inventado que luego habria que desmentir. */}
        {accion ? (
          <span className="catalogo-precio">Precio según uso</span>
        ) : (
          <span className="catalogo-protegido">{c.detalle}</span>
        )}
      </span>
    </>
  );

  if (!accion)
    return (
      <article className={"catalogo-tarjeta " + c.clave}>{cuerpo}</article>
    );

  return (
    <button
      type="button"
      className={"catalogo-tarjeta " + c.clave}
      onClick={() => onAbrir(obra.id)}
      aria-label={`${obra.title}, ${obra.collective}. ${c.etiqueta}. ${accion.etiqueta}`}
    >
      {cuerpo}
    </button>
  );
}

export function Catalogo({
  obras = EJEMPLOS,
  onAbrir = () => {},
  search = typeof location === "undefined" ? "" : location.search,
  onFiltros,
  titulo = "Catálogo de diseños",
  porPagina = 12,
}) {
  const [filtros, setFiltros] = useState(() => leerFiltros(search));
  const [pagina, setPagina] = useState(1);
  const [abierto, setAbierto] = useState(false);
  const primera = useRef(true);

  const cambiar = (campo) => (e) => {
    setFiltros((f) => ({ ...f, [campo]: e.target.value }));
    setPagina(1);
  };

  const limpiar = () => {
    setFiltros((f) => ({ ...FILTROS_VACIOS, orden: f.orden }));
    setPagina(1);
  };

  // El primer render no reescribe la URL. Sin esta guarda, montar la vitrina
  // sin filtros borraria cualquier otro parametro que ya viniera en la
  // direccion (?pasaporte=UUID, por ejemplo), que es justo como navega el
  // resto de la app.
  useEffect(() => {
    if (primera.current) {
      primera.current = false;
      return;
    }
    const qs = escribirFiltros(filtros);
    if (onFiltros) return void onFiltros(qs);
    if (typeof history === "undefined") return;
    history.replaceState(null, "", qs || location.pathname);
  }, [filtros, onFiltros]);

  const lista = useMemo(
    () => ordenar(filtrar(obras, filtros), filtros.orden),
    [obras, filtros],
  );
  const { visibles, restantes } = paginar(lista, pagina, porPagina);
  const regiones = useMemo(() => regionesDe(obras), [obras]);
  const tecnicas = useMemo(() => tecnicasDe(obras), [obras]);
  const activos = hayFiltros(filtros);

  return (
    <section className="catalogo">
      <header className="catalogo-cabecera">
        <h1>{titulo}</h1>
        <p className="catalogo-intro">
          Cada diseño pertenece a un colectivo que decide si admite uso
          comercial y bajo qué condiciones. Solicitar una licencia no es una
          compra: es una propuesta que una asamblea aprueba o rechaza.
        </p>
      </header>

      <div className="catalogo-cuerpo">
        <div className={"catalogo-filtros" + (abierto ? " abierto" : "")}>
          <button
            type="button"
            className="catalogo-plegar"
            aria-expanded={abierto}
            aria-controls="catalogo-campos"
            onClick={() => setAbierto((v) => !v)}
          >
            <SlidersHorizontal size={16} aria-hidden="true" />
            Filtros{activos ? " · activos" : ""}
            <ChevronDown size={16} aria-hidden="true" className="catalogo-chevron" />
          </button>

          <form
            id="catalogo-campos"
            className="catalogo-campos"
            onSubmit={(e) => e.preventDefault()}
          >
            <label>
              Técnica
              <select value={filtros.tecnica} onChange={cambiar("tecnica")}>
                <option value="">Todas</option>
                {tecnicas.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </label>

            <label>
              Región
              <select value={filtros.region} onChange={cambiar("region")}>
                <option value="">Todas</option>
                {regiones.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </label>

            <label>
              Disponibilidad
              <select
                value={filtros.disponibilidad}
                onChange={cambiar("disponibilidad")}
              >
                <option value="">Todo el catálogo</option>
                {DISPONIBILIDADES.map((d) => (
                  <option key={d.clave} value={d.clave}>
                    {d.etiqueta}
                  </option>
                ))}
              </select>
            </label>

            <label>
              Orden
              <select value={filtros.orden} onChange={cambiar("orden")}>
                {ORDENES.map((o) => (
                  <option key={o.clave} value={o.clave}>
                    {o.etiqueta}
                  </option>
                ))}
              </select>
            </label>

            {activos && (
              <button
                type="button"
                className="catalogo-limpiar"
                onClick={limpiar}
              >
                <RotateCcw size={14} aria-hidden="true" />
                Quitar filtros
              </button>
            )}
          </form>
        </div>

        <div className="catalogo-resultados">
          {/* El recuento es un aviso y no un adorno: cuando cambia un filtro,
              un lector de pantalla tiene que oir cuantas obras quedan. */}
          <p className="catalogo-cuenta" role="status">
            {resumenTexto(lista)}
          </p>

          {lista.length === 0 ? (
            <div className="catalogo-vacio">
              <p>
                Ningún diseño del catálogo cumple estos filtros a la vez. Prueba
                con una técnica o una región menos.
              </p>
              <button type="button" onClick={limpiar}>
                <RotateCcw size={15} aria-hidden="true" />
                Ver todo el catálogo
              </button>
            </div>
          ) : (
            <>
              <ul className="catalogo-rejilla">
                {visibles.map((o) => (
                  <li key={o.id} className="catalogo-celda">
                    <Tarjeta obra={o} onAbrir={onAbrir} />
                  </li>
                ))}
              </ul>

              {restantes > 0 && (
                <button
                  type="button"
                  className="catalogo-mas"
                  onClick={() => setPagina((p) => p + 1)}
                >
                  Mostrar {Math.min(restantes, porPagina)} diseños más
                </button>
              )}
            </>
          )}

          <p className="catalogo-pie">
            Los diseños marcados como no licenciables están registrados para
            dejar constancia de a quién pertenecen. No se licencian en ningún
            nivel y no hay nada que solicitar sobre ellos.
          </p>
        </div>
      </div>
    </section>
  );
}

export default Catalogo;
