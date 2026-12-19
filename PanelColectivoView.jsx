// Panel del colectivo. Lo que la comunidad ve de si misma: sus diseños y en
// que nivel esta cada ficha, que autorizaciones siguen vivas y hasta cuando,
// cuanto se acordo y cuanto esta cotizado sin cerrar, y que solicitudes
// esperan respuesta de la asamblea.
//
// Se llama PanelColectivoView y no PanelColectivo a secas porque en Windows la
// resolucion de modulos ignora mayusculas y "./panelcolectivo" cargaria el uno
// por el otro. Ya paso con Ruta.jsx.
//
// Decisiones de forma, todas mandadas por el mismo requisito: esto se abre en
// un telefono con mala señal.
//
//  - Ninguna tabla. Las tablas anchas obligan a desplazar en horizontal y en
//    un telefono eso esconde justo la columna que importa. Cada autorizacion y
//    cada solicitud es una tarjeta que se lee de arriba abajo.
//  - Ninguna imagen. Las fotos de `designs.photo` son data: URL de hasta 1,2 MB
//    cada una; mostrar seis miniaturas costaria mas que todo el resto del
//    panel junto. Se enlaza a la ficha publica, que ya las trae.
//  - Se pinta primero lo guardado y despues se pide. Ver el panel de ayer al
//    instante vale mas que una rueda girando, y la vista dice siempre de
//    cuando son los datos.
//  - Las comprobaciones de las constancias son calculo local: corren igual sin
//    señal, y por eso mismo prueban algo. Que el servidor dijera "comprobado"
//    no probaria nada.
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ShieldCheck,
  Clock,
  AlertTriangle,
  CircleDashed,
  RefreshCw,
  WifiOff,
  FileText,
  Anchor,
  Coins,
  Inbox,
  ExternalLink,
  Check,
  CalendarClock,
  Users,
  Scale,
} from "lucide-react";
import { passportPath, validId } from "./passport";
import {
  cargarPanel,
  comprobarSellos,
  cuandoTexto,
  fechaLarga,
  fuenteSimulada,
  leerCache,
  plazoTexto,
  resumen,
  selloTexto,
  soles,
  vigenciaTexto,
  DIAS_DE_RESPUESTA,
} from "./panelcolectivo";
import "./panelcolectivo.css";

// El color nunca va solo: cada estado trae ademas su icono y su texto, para
// quien no distingue los tonos y para quien lo lee en una pantalla al sol.
const ICONO = {
  ok: ShieldCheck,
  reloj: Clock,
  alerta: AlertTriangle,
  vacio: CircleDashed,
};

// --- Piezas ---------------------------------------------------------------
// Van exportadas una a una, como hace ExpedienteView.jsx con Medidor, Riel y
// Vista: cada bloque se puede montar suelto donde haga falta (el resumen cabe
// en el panel del representante sin arrastrar la pantalla entera) y, sobre
// todo, se pueden dibujar en una prueba con datos fijos sin montar la carga.

export function Cifra({ icono: Icono, valor, rotulo, nota, tono = "" }) {
  return (
    <li className={"cifra " + tono}>
      <span className="icono" aria-hidden="true">
        <Icono size={18} strokeWidth={2} />
      </span>
      <strong>{valor}</strong>
      <span className="rotulo">{rotulo}</span>
      {nota && <small>{nota}</small>}
    </li>
  );
}

// El sello en llano. El texto largo va siempre visible y no en un title: un
// title no existe en un telefono.
export function Sello({ anchor, comprobacion }) {
  const s = selloTexto(anchor, comprobacion);
  const Icono = ICONO[s.icono] || CircleDashed;
  return (
    <p className={"sello " + s.tono}>
      <span className="icono" aria-hidden="true">
        <Icono size={15} strokeWidth={2.4} />
      </span>
      <span>
        <b>{s.titulo}</b>
        <br />
        {s.detalle}
      </span>
    </p>
  );
}

// Niveles de ficha. Las barras son decoracion: la cuenta va escrita al lado,
// porque una barra sin numero no se puede leer en voz alta.
export function Niveles({ d }) {
  const tope = Math.max(1, ...d.porNivel.map((n) => n.cuantos));
  return (
    <section className="bloque" aria-labelledby="pc-niveles">
      <h3 id="pc-niveles">
        <FileText size={17} aria-hidden="true" /> Tus diseños, por nivel de
        ficha
      </h3>
      <p className="explica">
        Cuanto más completa es la ficha, menos tiene que explicar la comunidad
        después. Solo el expediente completo se puede publicar como constancia.
      </p>
      <ul className="niveles">
        {d.porNivel.map((n) => (
          <li key={n.n} className={n.ancla ? "anclable" : ""}>
            <span className="nombre">
              {n.nombre}
              {n.ancla && (
                <em>
                  <Anchor size={11} strokeWidth={2.5} aria-hidden="true" /> se
                  puede publicar
                </em>
              )}
            </span>
            <span className="barra" aria-hidden="true">
              <i style={{ width: (n.cuantos / tope) * 100 + "%" }} />
            </span>
            <span className="cuenta">
              {n.cuantos} {n.cuantos === 1 ? "diseño" : "diseños"}
              {n.anclados > 0 && (
                <small>
                  {" · "}
                  {n.anclados} con constancia publicada
                </small>
              )}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

// Una autorizacion por tarjeta. El enlace lleva a la ficha publica, que es lo
// que el colectivo puede enseñarle a cualquiera sin dar explicaciones.
export function Autorizacion({ lic, comprobacion }) {
  const v = lic.vig;
  return (
    <li className={"tarjeta " + v.estado}>
      <h4>{lic.title || "Diseño sin nombre"}</h4>
      <p className="quien">
        <Users size={14} aria-hidden="true" /> {lic.company || "Sin empresa"}
      </p>
      <p className={"plazo " + v.estado}>
        <CalendarClock size={14} aria-hidden="true" />{" "}
        <span>{vigenciaTexto(v, lic)}</span>
      </p>
      {lic.amount != null && (
        <p className="importe">
          <Coins size={14} aria-hidden="true" /> {soles(lic.amount)} acordados
          {lic.units ? ` · ${lic.units} piezas` : ""}
        </p>
      )}
      <Sello anchor={lic.anchor} comprobacion={comprobacion} />
      {/* passportPath lanza con un identificador que no es uuid; se comprueba
          antes en vez de envolver en try, para que un dato raro del servidor
          deje la tarjeta sin enlace y no tumbe el panel entero. El texto del
          enlace nombra la obra: "ver ficha" repetido seis veces no le sirve a
          quien navega por enlaces. */}
      {validId(lic.design_id) && (
        <a className="ficha" href={passportPath(lic.design_id)}>
          Ver la ficha pública de «{lic.title}»{" "}
          <ExternalLink size={14} aria-hidden="true" />
        </a>
      )}
    </li>
  );
}

export function Autorizaciones({ l, sellos }) {
  const vivas = l.lista.filter((x) => x.vig.estado !== "vencida");
  const pasadas = l.lista.filter((x) => x.vig.estado === "vencida");
  return (
    <section className="bloque" aria-labelledby="pc-licencias">
      <h3 id="pc-licencias">
        <ShieldCheck size={17} aria-hidden="true" /> Autorizaciones
      </h3>
      <p className="explica">
        Cada autorización es un uso concreto que la comunidad permitió, con sus
        condiciones y su plazo. No es una venta: al vencer, el permiso se acaba.
      </p>
      {l.total === 0 ? (
        <p className="nada">
          Todavía no hay ninguna autorización. Cuando una marca proponga un uso
          y la comunidad lo apruebe, aparecerá aquí.
        </p>
      ) : (
        <>
          <ul className="tarjetas">
            {vivas.map((lic) => (
              <Autorizacion key={lic.id} lic={lic} comprobacion={sellos[lic.id]} />
            ))}
          </ul>
          {pasadas.length > 0 && (
            <details className="pasadas">
              <summary>
                {pasadas.length}{" "}
                {pasadas.length === 1 ? "ya venció" : "ya vencieron"}
              </summary>
              <ul className="tarjetas">
                {pasadas.map((lic) => (
                  <Autorizacion
                    key={lic.id}
                    lic={lic}
                    comprobacion={sellos[lic.id]}
                  />
                ))}
              </ul>
            </details>
          )}
        </>
      )}
    </section>
  );
}

export function Dinero({ d }) {
  const tope = Math.max(1, ...d.porMes.map((m) => m.total));
  return (
    <section className="bloque" aria-labelledby="pc-dinero">
      <h3 id="pc-dinero">
        <Coins size={17} aria-hidden="true" /> Lo acordado
      </h3>
      {/* Decirlo entero: la plataforma no registra el pago, registra el
          acuerdo. Llamar "cobrado" a esto le diria a una comunidad que tiene
          un dinero que quiza no ha llegado. */}
      <p className="explica">
        SHINAN guarda lo que se acordó con cada marca, no el pago en sí. Si una
        cifra de aquí no entró a la cuenta del colectivo, hay que reclamarla a
        la empresa: la plataforma no la cobra ni la retiene.
      </p>
      <ul className="meses">
        {d.porMes.map((m) => (
          <li key={m.clave}>
            <span className="mes">{m.nombre}</span>
            <span className="barra" aria-hidden="true">
              <i style={{ width: (m.total / tope) * 100 + "%" }} />
            </span>
            <span className="monto">
              {m.total > 0 ? soles(m.total) : "sin autorizaciones"}
            </span>
          </li>
        ))}
      </ul>
      {d.cotizado > 0 && (
        <p className="aparte">
          <Clock size={15} aria-hidden="true" /> Además hay {soles(d.cotizado)}{" "}
          ya cotizados que todavía no están cerrados: la marca aún no aceptó.
          Mientras no acepte, ese dinero no es de nadie.
        </p>
      )}
    </section>
  );
}

export function Solicitudes({ s }) {
  return (
    <section className="bloque" aria-labelledby="pc-solicitudes">
      <h3 id="pc-solicitudes">
        <Inbox size={17} aria-hidden="true" /> Esperando a la asamblea
      </h3>
      <p className="explica">
        Nos damos {DIAS_DE_RESPUESTA} días para responder. No es una obligación
        del sistema: es el plazo que el colectivo se puso, y aquí se ve si se
        está cumpliendo.
      </p>
      {s.total === 0 ? (
        <p className="nada">
          Ninguna solicitud esperando. Nada pendiente de decidir.
        </p>
      ) : (
        <ul className="tarjetas">
          {s.lista.map((sol) => (
            <li
              key={sol.id}
              className={"tarjeta" + (sol.plazo.vencido ? " tarde" : "")}
            >
              <h4>{sol.company || "Empresa sin nombre"}</h4>
              <p className="quien">
                <FileText size={14} aria-hidden="true" />{" "}
                {sol.title || "Diseño sin nombre"}
                {sol.sector ? ` · ${sol.sector}` : ""}
              </p>
              <p className="detalle">
                {[
                  sol.units ? `${sol.units} piezas` : "",
                  sol.months ? `${sol.months} meses` : "",
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
              <p className={"plazo" + (sol.plazo.vencido ? " tarde" : "")}>
                {sol.plazo.vencido ? (
                  <AlertTriangle size={14} aria-hidden="true" />
                ) : (
                  <Clock size={14} aria-hidden="true" />
                )}{" "}
                <span>{plazoTexto(sol.plazo)}</span>
              </p>
              {sol.needs_assembly && (
                <p className="asamblea">
                  <Scale size={15} aria-hidden="true" />{" "}
                  <span>
                    <b>Esta pide más de lo que permite el reglamento.</b>
                    <br />
                    No se rechaza sola: la decide la asamblea, no el
                    representante.
                  </span>
                </p>
              )}
              {sol.agreed_fee != null && (
                <p className="importe">
                  <Coins size={14} aria-hidden="true" /> Cotizada en{" "}
                  {soles(sol.agreed_fee)} · esperando a que la marca acepte
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function Reglamento({ r }) {
  if (!r) return null;
  return (
    <section className="bloque reglamento" aria-labelledby="pc-reglamento">
      <h3 id="pc-reglamento">
        <Scale size={17} aria-hidden="true" /> Lo que acordó la asamblea
      </h3>
      <ul className="reglas">
        {r.min_fee != null && (
          <li>
            <b>{soles(r.min_fee)}</b> es lo mínimo que se cobra por un uso.
          </li>
        )}
        {r.max_months != null && (
          <li>
            <b>{r.max_months} meses</b> es lo máximo que puede durar una
            autorización.
          </li>
        )}
        <li>
          La atribución a la comunidad{" "}
          <b>{r.attribution ? "es obligatoria" : "no se exige"}</b>.
        </li>
        <li>
          Pasar el permiso a un tercero{" "}
          <b>{r.sublicense ? "está permitido" : "no está permitido"}</b>.
        </li>
        {(r.blocked || []).length > 0 && (
          <li>
            Rubros a los que no se autoriza nada:{" "}
            <b>{r.blocked.join(", ")}</b>.
          </li>
        )}
        {r.valid_until && (
          <li>
            Este acuerdo vale hasta el <b>{fechaLarga(r.valid_until)}</b>.
            Después hay que volver a reunirse.
          </li>
        )}
      </ul>
    </section>
  );
}

// --- Pantalla -------------------------------------------------------------

export function PanelColectivo({
  colectivo = "",
  // La frontera de datos, en un solo parametro: la funcion que lee el panel.
  // El dia que haya servidor, esto pasa a ser la que habla con Supabase y no
  // se toca una linea mas de esta vista.
  fuente = fuenteSimulada,
  almacen,
}) {
  const [panel, setPanel] = useState(null);
  const [origen, setOrigen] = useState("");
  const [guardadoEn, setGuardadoEn] = useState(null);
  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(true);
  const [sellos, setSellos] = useState({});

  // `fuente` y `almacen` viven en una ref y no en las dependencias a
  // proposito: si quien monta el panel pasa una funcion creada en el propio
  // render (lo normal al componerla con el cliente de Supabase), tenerla como
  // dependencia haria que cada carga provocara otra, en bucle, y en una
  // conexion mala eso es una pantalla que no para de pedir. Se recarga cuando
  // cambia el colectivo, que es lo unico que cambia de verdad lo que se ve.
  const ref = useRef({ fuente, almacen });
  ref.current = { fuente, almacen };
  // Marca si ya contesto la lectura de verdad, para que lo guardado no la pise
  // si llegara despues.
  const llego = useRef(false);

  // Primero lo guardado, sin pedir nada. En una conexion mala esto es la
  // diferencia entre un panel y una pantalla en blanco.
  useEffect(() => {
    let vivo = true;
    llego.current = false;
    leerCache({ colectivo, almacen: ref.current.almacen }).then((g) => {
      if (!vivo || !g || llego.current) return;
      setPanel(g.panel);
      setOrigen("cache");
      setGuardadoEn(g.guardadoEn);
    });
    return () => {
      vivo = false;
    };
  }, [colectivo]);

  const traer = useCallback(async () => {
    setCargando(true);
    const r = await cargarPanel(ref.current.fuente, {
      colectivo,
      almacen: ref.current.almacen,
    });
    llego.current = true;
    setPanel(r.panel);
    setOrigen(r.origen);
    setGuardadoEn(r.guardadoEn);
    setError(r.error);
    setCargando(false);
  }, [colectivo]);

  useEffect(() => {
    traer();
  }, [traer]);

  // Las comprobaciones se rehacen cada vez que cambian los datos. Es calculo
  // local y son pocas: no hay motivo para guardarlas ni para pedirlas fuera.
  useEffect(() => {
    let vivo = true;
    if (!panel) return;
    comprobarSellos(panel).then((s) => vivo && setSellos(s));
    return () => {
      vivo = false;
    };
  }, [panel]);

  if (!panel)
    return (
      <div className="panelcolectivo">
        <p role="status" className="cargando">
          <RefreshCw size={16} aria-hidden="true" /> Abriendo el panel del
          colectivo…
        </p>
      </div>
    );

  const r = resumen(panel);

  return (
    <div className="panelcolectivo">
      <header className="pc-cabecera">
        <div>
          <small>PANEL DEL COLECTIVO</small>
          <h2>{panel.colectivo || colectivo || "Tu colectivo"}</h2>
          <p>
            Esto es lo que la plataforma sabe de ustedes. No hace falta
            pedírselo a nadie.
          </p>
        </div>
        <button
          type="button"
          className="pill"
          onClick={traer}
          disabled={cargando}
        >
          <RefreshCw size={16} aria-hidden="true" />{" "}
          {cargando ? "Actualizando…" : "Actualizar"}
        </button>
      </header>

      {/* El aviso de procedencia va en role=status y el de fallo en
          role=alert: lo primero informa, lo segundo interrumpe. */}
      {error ? (
        <p role="alert" className="aviso malo">
          <WifiOff size={16} aria-hidden="true" /> <span>{error}</span>
        </p>
      ) : (
        <p role="status" className="aviso">
          {origen === "cache" ? (
            <>
              <WifiOff size={16} aria-hidden="true" />{" "}
              <span>
                Datos guardados en este teléfono
                {guardadoEn ? ` ${cuandoTexto(guardadoEn)}` : ""}. Se
                actualizarán solos cuando haya señal.
              </span>
            </>
          ) : origen === "vacio" ? (
            <>
              <WifiOff size={16} aria-hidden="true" />{" "}
              <span>
                Sin señal y sin datos guardados todavía. Vuelve a intentarlo
                cuando tengas conexión.
              </span>
            </>
          ) : (
            <>
              <Check size={16} aria-hidden="true" />{" "}
              <span>
                Al día
                {panel.generado ? ` · leído ${cuandoTexto(panel.generado)}` : ""}
                .
              </span>
            </>
          )}
        </p>
      )}

      <ul className="cifras">
        <Cifra
          icono={FileText}
          valor={r.disenos.total}
          rotulo={r.disenos.total === 1 ? "diseño registrado" : "diseños registrados"}
          nota={`${r.disenos.completos} con el expediente completo`}
        />
        <Cifra
          icono={ShieldCheck}
          valor={r.licencias.vivas}
          rotulo="autorizaciones vivas"
          nota={
            r.licencias.porVencer > 0
              ? `${r.licencias.porVencer} vence${r.licencias.porVencer === 1 ? "" : "n"} pronto`
              : "ninguna vence este mes"
          }
          tono={r.licencias.porVencer > 0 ? "avisa" : ""}
        />
        <Cifra
          icono={Coins}
          valor={soles(r.dinero.acordado) || "S/ 0"}
          rotulo="acordado en total"
          nota={`${soles(r.dinero.acordadoVivo) || "S/ 0"} de autorizaciones vivas`}
        />
        <Cifra
          icono={Inbox}
          valor={r.solicitudes.esperando}
          rotulo="esperan respuesta"
          nota={
            r.solicitudes.vencidas > 0
              ? `${r.solicitudes.vencidas} pasó del plazo que nos dimos`
              : "todas dentro del plazo"
          }
          tono={r.solicitudes.vencidas > 0 ? "avisa" : ""}
        />
      </ul>

      <div className="columnas">
        <div>
          <Autorizaciones l={r.licencias} sellos={sellos} />
          <Dinero d={r.dinero} />
        </div>
        <div>
          <Solicitudes s={r.solicitudes} />
          <Niveles d={r.disenos} />
          <Reglamento r={r.reglamento} />
        </div>
      </div>

      <p className="pie">
        Una constancia publicada prueba que la autorización existió en esa fecha
        y que no se cambió después. No prueba que se haya pagado, ni impide que
        alguien copie el diseño sin permiso: para eso sirve, justamente, tener
        la fecha y poder enseñarla.
      </p>
    </div>
  );
}

export default PanelColectivo;
