// Paginas de pantalla completa para los modulos que hasta ahora no tenian
// forma de abrirse: catalogo, panel del colectivo, panel de la marca,
// cotizacion, niveles y alta de marca.
//
// Por que un archivo aparte y no main.jsx: cada una de estas vistas recibe
// sus datos por props a proposito, para poder verse sin servidor. Ese montaje
// -- que props, que datos de ejemplo, a donde navega cada boton -- es
// cableado, no logica de negocio, y no tiene sitio ni dentro de la vista ni
// dentro de un main.jsx que ya pasa de 900 lineas.
//
// Se llama Paginas.jsx y no Rutas.jsx porque ya existe ruta.js/RutaView.jsx
// (la ruta del registro) y en Windows dos nombres que solo se distinguen por
// mayusculas se pisan al resolver el import.
import React, { useState, useEffect } from "react";
import { catalog, sync } from "./store";
import { ArrowLeft, ShieldCheck, Users, Palette, Store, Check, X } from "lucide-react";
import { Catalogo } from "./CatalogoView";
import { PanelColectivo } from "./PanelColectivoView";
import { PanelMarca } from "./PanelMarcaView";
import { Cotizacion } from "./CotizacionView";
import { Niveles, TablaDeNiveles } from "./LicenciaView";
import {
  Medidor,
  Riel,
  Identidad,
  Representantes,
  Documentos,
  Revision,
  Publico,
} from "./MarcaView";
import { avance } from "./marca";
import { Ruta } from "./RutaView";
import {
  AHORA,
  COMUNIDAD,
  INTEGRANTES,
  MIS_DISENOS,
  SOLICITUD,
  RONDAS,
  MENSAJES,
  MARCO,
} from "./demo";
import "./paginas.css";

// Marco comun. Aporta SOLO la barra de vuelta: las tres vistas ya traen su
// propia cabecera, y poner otra encima dejaba dos titulos y un hueco muerto
// entre ellos.
export function Pagina({ children, ancho = "" }) {
  return (
    <div className={"pagina " + ancho}>
      <header className="paginaBarra">
        <a className="volver" href="/">
          <ArrowLeft aria-hidden="true" /> SHINAN
        </a>
      </header>
      <main>{children}</main>
    </div>
  );
}

// El catalogo trae sus propias obras de ejemplo (EJEMPLOS, en catalogo.js).
// Al pulsar una tarjeta se va a la ficha publica, que es la ruta real.
// La vitrina publica muestra las obras REALES publicadas (la cache del
// catalogo, refrescada desde la base). Antes caia a los EJEMPLOS de
// catalogo.js, cuyos ids no existen: al abrir una tarjeta la ficha decia
// "Esta obra no esta publicada".
export function PaginaCatalogo() {
  const [obras, setObras] = useState(null);
  useEffect(() => {
    let viva = true;
    // Si IndexedDB no esta (ventana privada, cuota), se muestra vacio en vez
    // de "Cargando..." para siempre.
    catalog()
      .catch(() => [])
      .then((c) => viva && setObras(c));
    sync()
      .catch(() => {})
      .then(catalog)
      .catch(() => [])
      .then((c) => viva && setObras(c));
    return () => {
      viva = false;
    };
  }, []);
  if (!obras) return <p role="status">Cargando el catálogo…</p>;
  return (
    <Pagina ancho="anchoTotal">
      <Catalogo
        obras={obras}
        onAbrir={(id) => {
          location.href = "/?obra=" + encodeURIComponent(id);
        }}
      />
    </Pagina>
  );
}

// Sin prop `fuente`, PanelColectivo usa fuenteSimulada: datos de ejemplo
// marcados como tales por la propia vista.
export function PaginaColectivo() {
  const colectivo =
    new URLSearchParams(location.search).get("colectivo") || "";
  return (
    <Pagina ancho="anchoTotal">
      <PanelColectivo colectivo={colectivo} />
    </Pagina>
  );
}

// Sin prop `cargar`, cargarPanel devuelve la cartera simulada. Cada fila va
// marcada `simulado: true` y la vista no dice "anclado en cadena" sobre ella.
export function PaginaEmpresa() {
  const empresa =
    new URLSearchParams(location.search).get("empresa") || undefined;
  return (
    <Pagina ancho="anchoTotal">
      <PanelMarca empresa={empresa} />
    </Pagina>
  );
}

// --- Cotizacion ---------------------------------------------------------
// La negociacion de una solicitud. A diferencia del catalogo o los paneles,
// Cotizacion no trae datos de ejemplo propios: sus props por defecto estan
// vacias, porque en uso real las rondas vienen de quote_thread(). El hilo de
// abajo es el montaje de demostracion, y vive aqui y no en cotizacion.js a
// proposito: no quiero datos de mentira dentro del modulo que calcula plazos.
export function PaginaCotizacion() {
  const lado =
    new URLSearchParams(location.search).get("lado") === "colectivo"
      ? "colectivo"
      : "comprador";
  return (
    <Pagina>
      <Cotizacion
        solicitud={SOLICITUD}
        rondas={RONDAS}
        mensajes={MENSAJES}
        marco={MARCO}
        lado={lado}
        ahora={AHORA}
      />
    </Pagina>
  );
}

// --- Niveles de licencia ------------------------------------------------
// Niveles es un selector de formulario, no una pagina: necesita quien le
// guarde la eleccion. Esta pagina existe para poder ver y explicar la escala
// de niveles por si sola.
export function PaginaNiveles() {
  const [nivel, setNivel] = useState(null);
  const pedido = { units: 400, months: 12, territory: "nacional" };
  return (
    <Pagina>
      <div className="paginaNiveles">
        <h2 className="paginaTitulo">Niveles de licencia</h2>
        <Niveles
          pedido={pedido}
          valor={nivel}
          onElegir={setNivel}
          minFee={2000}
        />
        <TablaDeNiveles />
      </div>
    </Pagina>
  );
}

// --- Alta de marca ------------------------------------------------------
// MarcaView exporta las siete piezas del expediente (medidor, riel y los
// cuatro pasos) pero no el contenedor que las encadena: nunca se escribio.
// Esto es ese contenedor. La logica no se toca -- avance() y faltantes()
// viven en marca.js y son las que dicen que falta -- aqui solo esta el
// estado del formulario y el paso activo.
//
// Los documentos se quedan en memoria a proposito: subir de verdad exige
// Storage y una politica de acceso, y una demo que finge guardar un poder de
// representacion es peor que una que dice que no lo guarda.
export function AltaDeMarca() {
  const [marca, setMarca] = useState({ country: "PE" });
  const [reps, setReps] = useState([]);
  const [docs, setDocs] = useState([]);
  const [paso, setPaso] = useState("identidad");
  const estado = avance(marca, reps, docs);

  const subir = (archivo, kind) =>
    setDocs((d) => [
      ...d.filter((x) => x.kind !== kind),
      { kind, name: archivo.name, size: archivo.size, local: true },
    ]);

  return (
      <div className="marca">
        <header className="cabecera">
          <div>
            <h2>Registro de la marca</h2>
            <p>
              Antes de poder solicitar una licencia, la empresa deja constancia
              de quién es y de quién firma. Lo que la plataforma comprueba y lo
              que no, está escrito en el paso de revisión.
            </p>
          </div>
        </header>
        <Medidor estado={estado} />
        <div className="taller">
          <Riel activo={paso} ir={setPaso} falta={estado.falta} />
          <div className="hoja">
            {paso === "identidad" && (
              <Identidad m={marca} set={(x) => setMarca((m) => ({ ...m, ...x }))} />
            )}
            {paso === "representante" && (
              <Representantes lista={reps} set={setReps} />
            )}
            {paso === "documentos" && (
              <Documentos
                docs={docs}
                subir={subir}
                quitar={(k) => setDocs((d) => d.filter((x) => x.kind !== k))}
                ocupado={false}
              />
            )}
            {paso === "revision" && (
              <Revision
                estado={estado}
                onPresentar={() =>
                  setMarca((m) => ({ ...m, status: "en_revision" }))
                }
                ocupado={false}
              />
            )}
          </div>
          {/* La tercera columna es la vista previa de lo que vera el
              colectivo. Va siempre, no solo en revision: para eso existe. */}
          <Publico m={marca} estado={estado} />
        </div>
      </div>
  );
}
export function PaginaMarca() {
  return (
    <Pagina>
      <AltaDeMarca />
    </Pagina>
  );
}


// =========================================================================
// Las tres paginas de rol para la demostracion en vivo.
//
// Mismo caso, tres puntos de vista: la lider que administra la comunidad, la
// artesana que registro el diseño y negocia, y la empresa que lo quiere
// licenciar. Todas leen de demo.js, asi que la contraoferta de S/ 3200 que
// ve la empresa es la misma que ve la artesana, y es la solicitud que el
// panel de la lider muestra esperando a la asamblea.
// =========================================================================

const ROLES = [
  { id: "lider", nombre: "Líder de la comunidad", Icono: ShieldCheck },
  { id: "artesano", nombre: "Artesana", Icono: Palette },
  { id: "comprador", nombre: "Empresa compradora", Icono: Store },
];

// Cabecera de rol: quien soy, a que pertenezco, y el salto a los otros dos
// roles para cambiar de punto de vista sin salir de la demo.
function CabeceraRol({ rol, persona, cargo, pertenece, sello }) {
  return (
    <header className="rolCabecera">
      <div className="rolQuien">
        <p className="rolEtiqueta">{ROLES.find((r) => r.id === rol)?.nombre}</p>
        <h1>{persona}</h1>
        <p className="rolCargo">
          {cargo} · <strong>{pertenece}</strong>
        </p>
        {sello && (
          <p className="rolSello">
            <ShieldCheck aria-hidden="true" /> {sello}
          </p>
        )}
      </div>
      <nav className="rolSalto" aria-label="Ver como otro rol">
        {ROLES.map(({ id, nombre, Icono }) => (
          <a
            key={id}
            href={"/?rol=" + id}
            aria-current={id === rol ? "page" : undefined}
          >
            <Icono aria-hidden="true" /> {nombre}
          </a>
        ))}
      </nav>
    </header>
  );
}

function Pestanas({ lista, activa, ir }) {
  return (
    <div className="pestanas" role="tablist">
      {lista.map((p) => (
        <button
          key={p.id}
          role="tab"
          type="button"
          aria-selected={p.id === activa}
          onClick={() => ir(p.id)}
        >
          {p.titulo}
          {p.cuenta != null && <span className="pestanaCuenta">{p.cuenta}</span>}
        </button>
      ))}
    </div>
  );
}

const ESTADO_INTEGRANTE = {
  aprobada: { texto: "Integrante aprobada", tono: "verde" },
  pendiente: { texto: "Solicitud pendiente", tono: "ambar" },
  retirada: { texto: "Retirada", tono: "gris" },
};

// --- 1. La lider ---------------------------------------------------------
export function PaginaLider() {
  const [pestana, setPestana] = useState("comunidad");
  const [gente, setGente] = useState(INTEGRANTES);
  const pendientes = gente.filter((g) => g.estado === "pendiente").length;
  const cambiar = (id, estado) =>
    setGente((g) => g.map((x) => (x.id === id ? { ...x, estado } : x)));

  return (
    <Pagina ancho="anchoTotal">
      <CabeceraRol
        rol="lider"
        persona="Rosa Delegada"
        cargo="Representante acreditada"
        pertenece={COMUNIDAD.nombre}
        sello={"Acreditada por acta " + COMUNIDAD.acta + " · poderes vigentes hasta " + COMUNIDAD.poderes_hasta}
      />
      <Pestanas
        activa={pestana}
        ir={setPestana}
        lista={[
          { id: "comunidad", titulo: "Mi comunidad", cuenta: pendientes || null },
          { id: "panel", titulo: "Autorizaciones y dinero" },
          { id: "negociacion", titulo: "Negociación en curso" },
        ]}
      />

      {pestana === "comunidad" && (
        <section className="rolSeccion">
          <div className="comunidadFicha">
            <div>
              <p className="rolEtiqueta">Comunidad registrada</p>
              <h2>{COMUNIDAD.nombre}</h2>
              <p>
                {COMUNIDAD.pueblo} · {COMUNIDAD.region}
              </p>
            </div>
            <dl>
              <div><dt>Entidad</dt><dd>{COMUNIDAD.entidad}</dd></div>
              <div><dt>Partida SUNARP</dt><dd>{COMUNIDAD.partida}</dd></div>
              <div><dt>Código BDPI</dt><dd>{COMUNIDAD.bdpi}</dd></div>
              <div><dt>Acreditada el</dt><dd>{COMUNIDAD.acreditada}</dd></div>
            </dl>
          </div>

          <h3 className="rolSubtitulo">
            <Users aria-hidden="true" /> Integrantes ({gente.filter((g) => g.estado === "aprobada").length} aprobadas)
          </h3>
          <p className="rolNota">
            Solo una integrante aprobada puede registrar diseños a nombre de la
            comunidad. Aprobar o retirar a alguien es una decisión de la
            representante, y queda registrada.
          </p>
          <ul className="integrantes">
            {gente.map((g) => {
              const e = ESTADO_INTEGRANTE[g.estado];
              return (
                <li key={g.id} className={"integrante " + e.tono}>
                  <div className="integranteQuien">
                    <strong>{g.nombre}</strong>
                    <span>{g.oficio}</span>
                    <small>Desde {g.desde} · {g.disenos} {g.disenos === 1 ? "diseño" : "diseños"} registrados</small>
                  </div>
                  <span className={"integranteEstado " + e.tono}>{e.texto}</span>
                  <div className="integranteAcciones">
                    {g.estado === "pendiente" && (
                      <>
                        <button type="button" className="aprobar" onClick={() => cambiar(g.id, "aprobada")}>
                          <Check aria-hidden="true" /> Aprobar
                        </button>
                        <button type="button" onClick={() => cambiar(g.id, "retirada")}>
                          <X aria-hidden="true" /> Rechazar
                        </button>
                      </>
                    )}
                    {g.estado === "aprobada" && g.nombre !== "Rosa Delegada" && (
                      <button type="button" onClick={() => cambiar(g.id, "retirada")}>
                        Retirar
                      </button>
                    )}
                    {g.estado === "retirada" && (
                      <button type="button" onClick={() => cambiar(g.id, "aprobada")}>
                        Readmitir
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {pestana === "panel" && <PanelColectivo colectivo={COMUNIDAD.nombre} />}

      {pestana === "negociacion" && (
        <Cotizacion
          solicitud={SOLICITUD}
          rondas={RONDAS}
          mensajes={MENSAJES}
          marco={MARCO}
          lado="colectivo"
          ahora={AHORA}
        />
      )}
    </Pagina>
  );
}

// --- 2. La artesana ------------------------------------------------------
export function PaginaArtesano() {
  const [pestana, setPestana] = useState("disenos");
  const [abierto, setAbierto] = useState(MIS_DISENOS[0].id);
  const d = MIS_DISENOS.find((x) => x.id === abierto) || MIS_DISENOS[0];

  return (
    <Pagina ancho="anchoTotal">
      <CabeceraRol
        rol="artesano"
        persona="Inés Artesana"
        cargo="Bordado y telar · integrante aprobada"
        pertenece={COMUNIDAD.nombre}
        sello={"Pertenece a la comunidad registrada " + COMUNIDAD.nombre + " · " + COMUNIDAD.pueblo}
      />
      <Pestanas
        activa={pestana}
        ir={setPestana}
        lista={[
          { id: "disenos", titulo: "Mis diseños", cuenta: MIS_DISENOS.length },
          { id: "registrar", titulo: "Registrar un diseño" },
          { id: "ventas", titulo: "Ventas y negociaciones", cuenta: 1 },
        ]}
      />

      {pestana === "disenos" && (
        <section className="rolSeccion disenosDos">
          <ul className="misDisenos">
            {MIS_DISENOS.map((x) => (
              <li key={x.id}>
                <button
                  type="button"
                  className={"misDiseno" + (x.id === abierto ? " abierto" : "")}
                  onClick={() => setAbierto(x.id)}
                  aria-pressed={x.id === abierto}
                >
                  <img src={x.foto} alt="" />
                  <span className="misDisenoTexto">
                    <strong>{x.titulo}</strong>
                    <span>{x.tecnica}</span>
                    <small>
                      {x.ruta.status === "approved"
                        ? x.ruta.framework?.anchor
                          ? "Publicado y anclado"
                          : "Publicado"
                        : "En revisión del colectivo"}
                      {x.licencias ? " · " + x.licencias + " licencia activa" : ""}
                      {x.negociando ? " · negociando" : ""}
                    </small>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <div className="misDisenoDetalle">
            <Ruta {...d.ruta} titulo={"Ruta de «" + d.titulo + "»"} />
            {d.ruta.status === "approved" && (
              <p className="rolNota">
                <a href={"/?obra=" + d.id}>Ver la ficha pública de «{d.titulo}»</a>
              </p>
            )}
          </div>
        </section>
      )}

      {pestana === "registrar" && (
        <section className="rolSeccion registrar">
          <div>
            <h2>Registrar un diseño nuevo</h2>
            <p className="rolNota">
              Así es el camino de un diseño desde que lo describes hasta que
              queda anclado. Cada paso lo da una persona distinta: tú
              documentas, el colectivo decide, la plataforma ancla. Nadie puede
              saltarse el paso de otro.
            </p>
            <p>
              <a className="botonPrimario" href="/">
                Abrir mi taller y registrar
              </a>
            </p>
          </div>
          <Ruta status={undefined} cultural="green" consent={false} framework={null} desde={AHORA} />
        </section>
      )}

      {pestana === "ventas" && (
        <Cotizacion
          solicitud={SOLICITUD}
          rondas={RONDAS}
          mensajes={MENSAJES}
          marco={MARCO}
          lado="colectivo"
          ahora={AHORA}
        />
      )}
    </Pagina>
  );
}

// --- 3. La empresa compradora -------------------------------------------
export function PaginaComprador() {
  const [pestana, setPestana] = useState("explorar");
  return (
    <Pagina ancho="anchoTotal">
      <CabeceraRol
        rol="comprador"
        persona="Atelier Mapacho SAC"
        cargo="Empresa verificada · RUC 20601234567"
        pertenece="Moda y textiles · Lima"
        sello="Marca verificada: ficha RUC y poder de representación revisados"
      />
      <Pestanas
        activa={pestana}
        ir={setPestana}
        lista={[
          { id: "explorar", titulo: "Explorar diseños" },
          { id: "solicitud", titulo: "Mi solicitud en curso", cuenta: 1 },
          { id: "licencias", titulo: "Mis licencias" },
        ]}
      />
      {pestana === "explorar" && (
        <Catalogo
          onAbrir={(id) => {
            location.href = "/?obra=" + encodeURIComponent(id);
          }}
        />
      )}
      {pestana === "solicitud" && (
        <Cotizacion
          solicitud={SOLICITUD}
          rondas={RONDAS}
          mensajes={MENSAJES}
          marco={MARCO}
          lado="comprador"
          ahora={AHORA}
        />
      )}
      {pestana === "licencias" && <PanelMarca empresa="Atelier Mapacho SAC" />}
    </Pagina>
  );
}


// =========================================================================
// Piezas que main.jsx monta DENTRO del panel que abre cada login. El rol ya
// lo decide la sesion (user_metadata.mode -> homeFor()); aqui no hay selector
// de rol ni datos de identidad inventados: solo las pestañas y su contenido.
// =========================================================================

// Pestañas con estado propio. Cada entrada: { id, titulo, cuenta?, render }.
export function PestanasRol({ lista, inicial }) {
  const [activa, setActiva] = useState(inicial || lista[0].id);
  const p = lista.find((x) => x.id === activa) || lista[0];
  return (
    <>
      <Pestanas lista={lista} activa={p.id} ir={setActiva} />
      {p.render()}
    </>
  );
}

// La negociacion. La base de pruebas no tiene rondas todavia (quote_rounds
// esta vacia), asi que se muestra el caso de demo.js y se dice en pantalla.
export function NegociacionDemo({ lado = "colectivo" }) {
  return (
    <>
      <p className="rolNota muestra">
        Negociación de muestra: la base de pruebas aún no tiene rondas de
        cotización. Las cifras y los plazos son de ejemplo.
      </p>
      <Cotizacion
        solicitud={SOLICITUD}
        rondas={RONDAS}
        mensajes={MENSAJES}
        marco={MARCO}
        lado={lado}
        ahora={AHORA}
      />
    </>
  );
}
