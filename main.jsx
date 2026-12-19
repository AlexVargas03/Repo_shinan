import { homeFor, Profile } from "./Community";
import { faltan } from "./config";
import { passportPath } from "./passport";
import { readObra } from "./record";
import { endpoint, headers } from "./store";
import { QrCode, ShieldCheck } from "lucide-react";
import { client } from "./Buyer";
import { Studio, Authorize, Panel } from "./Studio";
import { Account, History, Quote, useBuyer } from "./Buyer";
import React, { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  Heart,
  ArrowRight,
  ArrowLeft,
  Search,
  SlidersHorizontal,
  UserRound,
  X,
  MapPin,
  Plus,
  RefreshCw,
  Menu,
  ArrowUpRight,
  WifiOff,
  Check,
} from "lucide-react";
import "@fontsource-variable/dm-sans";
import "@fontsource/dm-serif-display/latin-400.css";
import "@fontsource/dm-serif-display/latin-400-italic.css";
import "./style.css";
import { local, catalog, sync } from "./store";
// Los modulos nuevos se montan como pestañas DENTRO del panel que abre cada
// login. El rol lo decide la sesion (homeFor), no la URL.
import { PestanasRol, NegociacionDemo, AltaDeMarca } from "./Paginas";
import { Catalogo } from "./CatalogoView";
import { PanelColectivo } from "./PanelColectivoView";
import { PanelMarca } from "./PanelMarcaView";
import { Revision } from "./RevisionView";
import { aplicarDecision, MENSAJE_DECISION, ERROR_DECISION } from "./revision";
import "./consejo.css";
const Editor = React.lazy(() => import("./Editor"));
const Passport = React.lazy(() => import("./PassportView"));
// ObraView exporta por defecto, no con nombre. La version anterior pedia
// m.Obra, que es undefined, y React.lazy reventaba con "Element type is
// invalid" nada mas abrir ?obra=. Ni npm test ni npm run build lo veian: la
// logica vive en obra.js y el import es dinamico, asi que el nombre solo se
// resuelve en el navegador.
const Obra = React.lazy(() => import("./ObraView"));
// Las paginas de pantalla completa. Hasta ahora estas vistas estaban
// escritas y probadas pero no habia forma de abrirlas desde el navegador.
const PaginaCatalogo = React.lazy(() =>
  import("./Paginas").then((m) => ({ default: m.PaginaCatalogo })),
);
const PaginaColectivo = React.lazy(() =>
  import("./Paginas").then((m) => ({ default: m.PaginaColectivo })),
);
const PaginaEmpresa = React.lazy(() =>
  import("./Paginas").then((m) => ({ default: m.PaginaEmpresa })),
);
const PaginaCotizacion = React.lazy(() =>
  import("./Paginas").then((m) => ({ default: m.PaginaCotizacion })),
);
const PaginaNiveles = React.lazy(() =>
  import("./Paginas").then((m) => ({ default: m.PaginaNiveles })),
);
const PaginaMarca = React.lazy(() =>
  import("./Paginas").then((m) => ({ default: m.PaginaMarca })),
);
// Las tres paginas de rol de la demostracion en vivo: ?rol=lider,
// ?rol=artesano, ?rol=comprador. Mismo caso desde tres puntos de vista.
const PaginaLider = React.lazy(() =>
  import("./Paginas").then((m) => ({ default: m.PaginaLider })),
);
const PaginaArtesano = React.lazy(() =>
  import("./Paginas").then((m) => ({ default: m.PaginaArtesano })),
);
const PaginaComprador = React.lazy(() =>
  import("./Paginas").then((m) => ({ default: m.PaginaComprador })),
);
const demos = [
  [
    "Caminos de arcilla",
    "Bordado",
    "Ucayali",
    "El rojo de la tierra se cruza con líneas claras que recuerdan los caminos después de la lluvia.",
  ],
  [
    "Memoria del agua",
    "Pintura",
    "Loreto",
    "Una trama de líneas azules dibuja los meandros de un río imaginario.",
  ],
  [
    "Corazón del bosque",
    "Tejido",
    "San Martín",
    "Rombos dorados entre hojas verdes evocan la luz sobre el bosque.",
  ],
  [
    "Fiesta de colores",
    "Bordado",
    "Ucayali",
    "Hebras de colores se encuentran sobre un fondo oscuro.",
  ],
  [
    "Arena del río",
    "Pintura",
    "Loreto",
    "Trazos finos siguen el ritmo de las marcas que deja el agua en la orilla.",
  ],
  [
    "Noche azul",
    "Tejido",
    "Ucayali",
    "Una secuencia de azules entrelazados evoca el cielo al anochecer.",
  ],
].map(([title, technique, region, story], i) => ({
  id: "demo" + i,
  demo: true,
  photo: "/t" + i + ".webp",
  title,
  technique,
  region,
  story,
}));
const slides = [
  [
    6,
    "Arte amazónico,",
    "con voz propia.",
    "Licencias de diseños amazónicos para moda y textiles, con permiso de sus creadores y su comunidad.",
  ],
  [
    1,
    "Cada trazo,",
    "un territorio.",
    "Explora las historias que acompañan a cada obra y conoce su lugar de origen.",
  ],
  [
    7,
    "Diseña con",
    "propósito.",
    "Propón una colección textil y respeta los derechos de quienes crean.",
  ],
];
const norm = (s) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
function Modal({ children, close, panel }) {
  const ref = useRef();
  useEffect(() => {
    ref.current.showModal();
  }, []);
  return (
    <dialog
      className={panel ? "dashboard " + panel : ""}
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
      aria-label="SHINAN"
    >
      <section>
        <button className="circle close" onClick={close} aria-label="Cerrar">
          <X />
        </button>
        {panel && (
          <div className="panelRibbon">
            {
              {
                studio: "Taller artesanal",
                licenses: "Espacio empresarial",
                panel: "Consejo de la comunidad",
              }[panel]
            }
          </div>
        )}
        {children}
      </section>
    </dialog>
  );
}
// Los tres paneles de trabajo y la revision de una propuesta ya no son un
// dialogo: son LA pagina. Un modal a pantalla completa seguia sintiendose
// como un cuadro (fondo oscurecido detras, boton de cerrar, scroll propio);
// esto es una pantalla normal con su barra y el scroll del navegador, y el
// catalogo se queda fuera mientras se trabaja.
function Workspace({ children, close, panel }) {
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [panel]);
  return (
    <div className={"workspace " + (panel || "")}>
      <div className={"workspaceBar " + (panel || "")}>
        <div className="wrap">
          <button type="button" className="volver" onClick={close}>
            <ArrowLeft /> Volver al catálogo
          </button>
          <b>
            {
              {
                studio: "Taller artesanal",
                licenses: "Espacio empresarial",
                panel: "Consejo de la comunidad",
              }[panel]
            }
          </b>
        </div>
      </div>
      <div className="wrap workspaceBody">{children}</div>
    </div>
  );
}
function App() {
  const [page, open] = useState(""),
    [slide, show] = useState(0),
    [type, choose] = useState("Todos"),
    [q, search] = useState(""),
    [fav, like] = useState(JSON.parse(localStorage.fav || "[]")),
    [only, filter] = useState(false),
    [item, select] = useState(null),
    [designs, list] = useState([]),
    [mine, own] = useState([]),
    [region, locate] = useState("Todas"),
    [order, sort] = useState("Recientes"),
    [notice, note] = useState(""),
    [online, net] = useState(navigator.onLine),
    user = useBuyer();
  const [bg, line, accent, copy] = slides[slide];
  const [workspace, setWorkspace] = useState({}),
    [skip, defer] = useState([]);
  const work = workspace.uid === user?.id ? workspace : {};
  const items = mine.filter((d) => !d.owner || d.owner === user?.id);
  // Las paginas de trabajo (taller, compras, consejo y la revision de una
  // propuesta) se abren como pagina entera, no como dialogo.
  const panelPage =
    user && ["studio", "licenses", "panel", "revision"].includes(page)
      ? page
      : null;
  const Shell = panelPage ? Workspace : Modal;
  const [decisionMsg, setDecisionMsg] = useState("");
  // ?revision=<id> abre una propuesta directamente (para verla aparte o
  // compartir el enlace con la autora): se resuelve cuando llega my_work.
  // Se lee UNA vez, al cargar: revisar() tambien escribe ?revision= en la
  // URL, y si se releyera en cada cambio de my_work la propuesta volveria a
  // abrirse sola encima de lo que el usuario este mirando.
  // Ojo: dentro de App, `q` es el texto del buscador, no la URL.
  const deepLink = useRef(new URLSearchParams(location.search).get("revision"));
  useEffect(() => {
    const rid = deepLink.current;
    if (!rid || !work.uid) return;
    const d = (work.designs || []).find((x) => x.id === rid);
    if (!d) return;
    deepLink.current = null;
    select(d);
    open("revision");
  }, [work.uid, work.designs?.length]);
  function revisar(d) {
    setDecisionMsg("");
    select(d);
    open("revision");
    history.replaceState(null, "", "/?revision=" + encodeURIComponent(d.id));
  }
  function volverAlConsejo() {
    open("panel");
    history.replaceState(null, "", "/");
  }
  // Devuelve true si la base registro la decision, o el texto del error.
  async function decidir(verdict, nota) {
    const { error } = await client.rpc("review_design", {
      target_id: item.id,
      verdict,
      note: nota || "",
    });
    if (error)
      return (
        ERROR_DECISION[error.message] ||
        "No se pudo registrar la decisión. Vuelve a intentarlo."
      );
    select(aplicarDecision(item, verdict, nota));
    setDecisionMsg(MENSAJE_DECISION[verdict]);
    retry();
    return true;
  }
  const pending = items.find(
    (d) =>
      d.state === "Pendiente" && !skip.includes(d.id) && !work.mine?.[d.id],
  );
  useEffect(() => {
    if (!online) {
      defer([]);
      return;
    }
    if (pending && (!page || page === "studio")) {
      defer((ids) => [...ids, pending.id]);
      select(pending);
      open("authorize");
    }
  }, [pending?.id, online, page]);
  useEffect(() => {
    if (user && !page && homeFor(user) !== "licenses") open(homeFor(user));
  }, [user?.id]);
  async function refresh() {
    own(await local());
    list(await catalog());
  }
  async function retry() {
    net(navigator.onLine);
    await refresh();
    try {
      await sync();
      if (navigator.onLine && user) {
        const { data, error } = await client.rpc("my_work");
        if (error) throw error;
        const f = await client.rpc("family_work");
        if (f.error) throw f.error;
        setWorkspace({ ...data, ...f.data, uid: user.id });
      }
      await refresh();
      note("");
    } catch {
      note(
        "No se pudo actualizar el catálogo o el estado de revisión. Tus borradores siguen en este navegador.",
      );
    }
  }
  useEffect(() => {
    retry();
    addEventListener("online", retry);
    addEventListener("offline", retry);
    const id = setInterval(() => {
      if (!document.hidden && navigator.onLine) retry();
    }, 30000);
    return () => {
      clearInterval(id);
      removeEventListener("online", retry);
      removeEventListener("offline", retry);
    };
  }, [user?.id]);
  const all = [...designs, ...demos];
  const results = all.filter(
    (d) =>
      (!only || fav.includes(d.id)) &&
      (type === "Todos" || type === d.technique) &&
      (region === "Todas" || d.region === region) &&
      norm([d.title, d.collective, d.region, d.technique].join(" ")).includes(
        norm(q.trim()),
      ),
  );
  if (order !== "Recientes")
    results.sort(
      (a, b) =>
        a.title.localeCompare(b.title, "es") *
        (order === "Nombre A–Z" ? 1 : -1),
    );
  function reset() {
    choose("Todos");
    search("");
    filter(false);
    locate("Todas");
    sort("Recientes");
  }
  function explore(saved = false) {
    reset();
    filter(saved);
    open("");
    history.replaceState(null, "", "/");
    // Desde un panel a pantalla completa el catalogo aun no esta montado:
    // se espera al siguiente cuadro para que haya a donde bajar.
    requestAnimationFrame(() =>
      document.getElementById("catalog")?.scrollIntoView(),
    );
  }
  function favorite(id) {
    const a = fav.includes(id) ? fav.filter((x) => x !== id) : [...fav, id];
    like(a);
    localStorage.fav = JSON.stringify(a);
  }
  const mode = user?.user_metadata?.mode;
  const [news, notify] = useState("");
  const previous = useRef({});
  useEffect(() => {
    if (!user || !work.uid) {
      notify("");
      previous.current = {};
      return;
    }
    const events = [
      ...(work.teams || [])
        .filter((t) => t.state)
        .map((t) => [
          "team" + t.name,
          t.state,
          t.name +
            " · " +
            {
              approved: "Ingreso aprobado",
              rejected: "Ingreso rechazado",
              pending: "Ingreso solicitado",
            }[t.state],
        ]),
      ...(work.pieces || []).map((d) => [
        "piece" + d.id,
        d.status,
        d.title +
          " · " +
          {
            approved: "Publicado",
            pending: "En revisión",
            rejected: "Rechazado",
          }[d.status],
      ]),
      ...(work.offers || []).map((o) => [
        "offer" + o.id,
        o.status,
        o.title +
          " · " +
          (o.status === "pending"
            ? "Revisa el uso solicitado por " + o.company
            : "Decisión registrada"),
      ]),
      ...(work.orders || []).map((o) => [
        "order" + o.id,
        o.status + o.fee,
        o.status === "pending"
          ? o.fee
            ? "Falta la autorización de la autora"
            : "Solicitud recibida"
          : o.status === "approved"
            ? "Uso aprobado por ambas partes"
            : "Uso rechazado",
      ]),
      ...(work.people || []).map((m) => [
        "member" + m.person + m.community,
        m.state,
        m.alias +
          " · " +
          (m.state === "pending"
            ? "Solicita ingresar"
            : "Membresía actualizada"),
      ]),
      ...(work.requests || []).map((r) => [
        "request" + r.id,
        r.agreed_fee || "new",
        r.title +
          " · " +
          (r.agreed_fee
            ? "Falta autorización de autoría"
            : "Solicitud de " + r.company),
      ]),
    ];
    const changed = events.filter(([k, v]) => previous.current[k] !== v);
    if (previous.current.ready && changed.length)
      notify(changed.map((x) => x[2]).join(" / "));
    previous.current = { ready: true, ...Object.fromEntries(events) };
  }, [work.uid, workspace, user?.id]);

  const dest = homeFor(user);
  const alerts =
    dest === "panel"
      ? [
          ...(work.people || []).filter((m) => m.state === "pending"),
          ...(work.requests || []).filter((r) => !r.agreed_fee),
          ...(work.designs || []),
        ].length
      : dest === "studio"
        ? (work.offers || []).filter((r) => r.status === "pending").length
        : (work.orders || []).filter((r) => r.status !== "pending" || r.fee)
            .length;
  const nav = (
    <>
      <button onClick={() => explore()} className="active">
        Explorar
      </button>
      <button onClick={() => open("about")}>Cómo funciona</button>
      <button onClick={() => open(mode === "creator" ? "panel" : "licenses")}>
        {mode === "buyer" || !user
          ? "Mis solicitudes"
          : mode === "representative"
            ? "Mis solicitudes"
            : "Comunidad"}
      </button>
    </>
  );
  return (
    <>
      <header>
        <div className="wrap bar">
          <a className="brand" href="#">
            <img src="/icon.svg" alt="" />
            SHINAN
          </a>
          <nav>{nav}</nav>
          <div className="tools">
            <button className="auth" onClick={() => open("account")}>
              {user ? "Mi cuenta" : "Iniciar sesión"}
            </button>
            <button aria-label="Favoritos" onClick={() => explore(!only)}>
              <Heart fill={only ? "currentColor" : "none"} />
              {fav.length || ""}
            </button>
            <button
              className="pill dark"
              onClick={() => open(user ? dest : "studio")}
            >
              <UserRound />
              {user
                ? {
                    panel: "Comunidad",
                    studio: "Mi taller",
                    licenses: "Mis compras",
                  }[dest]
                : "Mi espacio"}
              {alerts > 0 && <span className="badge">{alerts}</span>}
            </button>
            <button
              className="mobile"
              aria-label="Menú"
              onClick={() => open("menu")}
            >
              <Menu />
            </button>
          </div>
        </div>
      </header>
      {!online && (
        <aside>
          <WifiOff /> Sin conexión · Puedes guardar diseños en este dispositivo
        </aside>
      )}
      {user && !panelPage && (
        <div className="rolebar">
          <div className="wrap">
            <button onClick={() => open("account")}>
              {user.user_metadata?.display_name || "Mi perfil"} ·{" "}
              {
                {
                  panel: "Representante",
                  studio: "Artesano",
                  licenses: "Empresa",
                }[dest]
              }
            </button>
            <button
              onClick={() => {
                retry();
                open(dest);
              }}
              aria-live="polite"
            >
              {alerts
                ? alerts +
                  (dest === "licenses"
                    ? alerts === 1
                      ? " solicitud actualizada"
                      : " solicitudes actualizadas"
                    : alerts === 1
                      ? " pendiente"
                      : " pendientes")
                : "Abrir panel"}{" "}
              →
            </button>
          </div>
        </div>
      )}
      {news && user && (
        <aside role="status">
          {news} <button onClick={() => notify("")}>Cerrar aviso</button>
        </aside>
      )}
      {!panelPage && (
        <>
      <main>
        <div
          className="hero"
          style={{ backgroundImage: "url(/" + bg + ".webp)" }}
        >
          <div className="wrap scene">
            <div className="eyebrow">
              <span /> AMAZONÍA PERUANA · MODA Y TEXTILES
            </div>
            <h1>
              {line}
              <br />
              <i>{accent}</i>
            </h1>
            <p>{copy}</p>
            <div className="heroActions">
              <button className="pill fire" onClick={() => explore()}>
                Explorar diseños <ArrowRight />
              </button>
              <button
                className="pill sacredLink"
                onClick={() => open("sacred")}
              >
                <ShieldCheck /> Diseños sagrados y restringidos
              </button>
            </div>
            <div className="controls">
              0{slide + 1}
              <b />
              03{" "}
              <button
                className="circle"
                aria-label="Anterior"
                onClick={() => show((slide + 2) % 3)}
              >
                <ArrowLeft />
              </button>
              <button
                className="circle"
                aria-label="Siguiente"
                onClick={() => show((slide + 1) % 3)}
              >
                <ArrowRight />
              </button>
            </div>
          </div>
        </div>
        <section className="wrap catalog" id="catalog">
          <div className="top">
            <h2>{only ? "Mis favoritos" : "Catálogo de diseños"}</h2>
            <div className="row">
              <label className="search">
                <Search />
                <input
                  type="search"
                  placeholder="Buscar diseños..."
                  aria-label="Buscar diseños"
                  value={q}
                  onChange={(e) => search(e.target.value)}
                />
              </label>
              <button className="pill" onClick={() => open("filters")}>
                <SlidersHorizontal />
                Filtros{region !== "Todas" || order !== "Recientes" ? " •" : ""}
              </button>
            </div>
          </div>
          <div className="row chips">
            {["Todos", "Bordado", "Tejido", "Pintura"].map((t) => (
              <button
                key={t}
                className={"pill " + (t === type ? "dark" : "")}
                aria-pressed={t === type}
                onClick={() => choose(t)}
              >
                {t === "Pintura" ? "Pintura textil" : t}
              </button>
            ))}
          </div>
          <div className="grid">
            {results.map((d) => (
              <article key={d.id}>
                <button
                  className="card"
                  onClick={() => {
                    select(d);
                    open("detail");
                  }}
                >
                  <img src={d.photo} alt={d.technique + " · " + d.title} />
                  <small>
                    {d.technique === "Pintura" ? "Pintura textil" : d.technique}{" "}
                    · {d.region}
                    {d.demo || d.collective?.startsWith("Demo ·")
                      ? " · Demo"
                      : ""}
                  </small>
                  <h3>
                    {d.title}
                    <ArrowUpRight />
                  </h3>
                  Cotizar diseño
                </button>
                <button
                  aria-label={"Guardar " + d.title}
                  aria-pressed={fav.includes(d.id)}
                  className="circle save"
                  onClick={() => favorite(d.id)}
                >
                  <Heart fill={fav.includes(d.id) ? "#bc492d" : "none"} />
                </button>
              </article>
            ))}
          </div>
          {!results.length && (
            <>
              <p>
                {only
                  ? "No hay favoritos en esta selección."
                  : "Sin resultados para esta búsqueda."}
              </p>
              <button className="pill" onClick={reset}>
                Ver todos
              </button>
            </>
          )}
        </section>
      </main>
      <footer className="wrap">
        SHINAN · Las seis muestras iniciales son ilustraciones generadas con IA,
        sin atribución ni derechos comerciales.
        <details className="photoCredit">
          <summary>Créditos de la guía cultural</summary>Figuras citadas con
          fines educativos. Luisa Elvira Belaunde,{" "}
          <em>Kené, arte, ciencia y tradición en diseño</em>, Instituto Nacional
          de Cultura, 2009, pp. 27 y 39. Ronin kené según Gebhart-Sayer (1985,
          p. 150).
        </details>
      </footer>
        </>
      )}
      {page && (
        <Shell
          panel={
            panelPage ? (panelPage === "revision" ? "panel" : panelPage) : null
          }
          key={page}
          close={() => {
            open("");
            history.replaceState(null, "", "/");
          }}
        >
          {page === "menu" && (
            <div className="stack">
              <button onClick={() => open("account")}>
                {user ? "Mi cuenta" : "Iniciar sesión o registrarme"}
              </button>
              {nav}
            </div>
          )}
          {page === "sacred" && (
            <div className="sacred">
              <small>PUEBLO SHIPIBO-KONIBO</small>
              <h2>El kené y lo sagrado</h2>
              <div className="culturalGuide">
                <figure>
                  <img
                    src="/ronin-kene.png"
                    alt="Rombos enlazados y trazos escalonados del ronin kené"
                  />
                  <figcaption>
                    <h3>Ronin kené · La anaconda primordial</h3>Los rombos de
                    este motivo evocan la piel de la anaconda. Belaunde
                    documenta el uso de diseños de este tipo en ceremonias de
                    curación.
                  </figcaption>
                </figure>
                <figure>
                  <img
                    src="/vero-yoxin.png"
                    alt="Curvas simétricas en torno a una cruz central en el vero yoxin"
                  />
                  <figcaption>
                    <h3>Vero yoxin · El espíritu del ojo</h3>Las curvas rodean
                    una cruz central. Una interpretación recogida por Belaunde
                    vincula este trazado con el recuerdo de los difuntos y el
                    regreso de los antepasados durante la fiesta del ani xeati.
                  </figcaption>
                </figure>
              </div>
              <p>
                <strong>¿Se pueden usar en prendas?</strong>
                <br />
                Estas figuras se muestran para explicar su significado
                espiritual. Para usarlas, consulta a la comunidad y a la persona
                creadora. SHINAN excluye de las licencias los diseños que la
                comunidad declara reservados.
              </p>
              <button className="pill dark" onClick={() => open("")}>
                Entendido
              </button>
            </div>
          )}
          {page === "about" && (
            <>
              <h2>Cómo funciona</h2>
              <h3>01 · Crea</h3>
              <p>
                En Mi espacio guarda una foto y un relato, incluso sin señal
                tras cargar la aplicación. Los borradores se conservan en este
                navegador hasta que borres sus datos.
              </p>
              <h3>02 · Comparte</h3>
              <p>
                Al volver la señal, confirma cada envío. Tu colectivo decide si
                admite la publicación directa de obras verdes. El uso comercial
                requiere aprobación del representante y de la autora.
              </p>
              <h3>03 · Colabora</h3>
              <p>
                Las marcas pueden proponer un uso por un plazo acordado. El
                colectivo recibe íntegro el importe acordado; el servicio de la
                plataforma lo paga la empresa por separado. La solicitud no
                concede derechos ni genera cobros.
              </p>
            </>
          )}
          {page === "filters" && (
            <>
              <h2>Filtros</h2>
              <label>
                Región
                <select value={region} onChange={(e) => locate(e.target.value)}>
                  {["Todas", ...new Set(all.map((d) => d.region))].map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
              <label>
                Ordenar por
                <select value={order} onChange={(e) => sort(e.target.value)}>
                  {["Recientes", "Nombre A–Z", "Nombre Z–A"].map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
              <button className="pill dark" onClick={() => open("")}>
                Ver resultados ({results.length})
              </button>
            </>
          )}
          {page === "detail" && (
            <>
              <img className="wide" src={item.photo} alt={item.title} />
              <small>
                {item.technique === "Pintura"
                  ? "Pintura textil"
                  : item.technique}{" "}
                · {item.region}
              </small>
              <h2>{item.title}</h2>
              <strong>
                {item.demo
                  ? "Muestra generada con IA · Uso demostrativo"
                  : item.collective}
              </strong>
              <p>{item.story}</p>
              {item.voice && <audio controls src={item.voice} />}
              <p>
                Licencia temporal según empresa, producción y duración de
                campaña.
              </p>
              <button
                className="pill fire"
                onClick={() => {
                  open("request");
                }}
              >
                Cotizar diseño
                <ArrowRight />
              </button>
              <p>
                <a className="back" href={passportPath(item.id)}>
                  <QrCode /> Ver pasaporte digital
                </a>
              </p>
            </>
          )}
          {page === "request" && (
            <Quote item={item} user={user} done={() => open("licenses")} />
          )}
          {page === "account" && (
            <>
              <h2>Mi cuenta</h2>
              {user && <Profile user={user} open={open} />}
              <Account user={user} done={(u) => open(homeFor(u))} />
              {user && (
                <p>
                  <button onClick={() => open("licenses")}>
                    Mis solicitudes
                  </button>
                </p>
              )}
            </>
          )}
          {page === "licenses" && (
            <PestanasRol
              lista={[
                {
                  id: "solicitudes",
                  titulo: "Mis solicitudes",
                  render: () => (
                    <>
                      <small>ESPACIO DE COMPRA</small>
                      <button className="pill" onClick={retry}>
                        Actualizar
                      </button>
                      <h2>Mis solicitudes</h2>
                      <p>
                        Consulta tus cotizaciones y sigue la decisión de cada
                        comunidad.
                      </p>
                      {user ? (
                        <History
                          key={user.id + JSON.stringify(work.orders)}
                          user={user}
                          all={all}
                        />
                      ) : (
                        <Account done={() => {}} />
                      )}
                    </>
                  ),
                },
                {
                  id: "explorar",
                  titulo: "Explorar diseños",
                  render: () => (
                    <Catalogo
                      obras={designs}
                      onAbrir={(id) => {
                        location.href = "/?obra=" + encodeURIComponent(id);
                      }}
                    />
                  ),
                },
                {
                  id: "negociacion",
                  titulo: "Negociación",
                  cuenta: 1,
                  render: () => <NegociacionDemo lado="comprador" />,
                },
                {
                  id: "licencias",
                  titulo: "Mis licencias",
                  render: () => (
                    <PanelMarca
                      empresa={user?.user_metadata?.display_name || undefined}
                    />
                  ),
                },
                {
                  id: "empresa",
                  titulo: "Mi empresa",
                  render: () => <AltaDeMarca />,
                },
              ]}
            />
          )}
          {news && user && (
            <p role="status" className="signal green">
              {news} <button onClick={() => notify("")}>Cerrar aviso</button>
            </p>
          )}
          {page === "studio" && (
            <PestanasRol
              lista={[
                {
                  id: "taller",
                  titulo: "Mis diseños y registro",
                  render: () => (
                    <Studio
                      {...{ user, work, items, open, select, retry, notice, online }}
                    />
                  ),
                },
                {
                  id: "ventas",
                  titulo: "Ventas y negociaciones",
                  cuenta: 1,
                  render: () => <NegociacionDemo lado="colectivo" />,
                },
              ]}
            />
          )}
          {page === "panel" && (
            <PestanasRol
              lista={[
                {
                  id: "comunidad",
                  titulo: "Mi comunidad",
                  render: () => (
                    <Panel
                      designs={designs}
                      work={work}
                      retry={retry}
                      user={user}
                      open={open}
                      revisar={revisar}
                    />
                  ),
                },
                {
                  id: "dinero",
                  titulo: "Autorizaciones y dinero",
                  render: () => (
                    <PanelColectivo colectivo={work.groups?.[0] || ""} />
                  ),
                },
                {
                  id: "negociacion",
                  titulo: "Negociaciones",
                  cuenta: 1,
                  render: () => <NegociacionDemo lado="colectivo" />,
                },
              ]}
            />
          )}
          {page === "revision" && !user && (
            <p>
              Tu sesión terminó. Vuelve a entrar para seguir con la revisión.{" "}
              <button onClick={() => open("account")}>Iniciar sesión</button>
            </p>
          )}
          {page === "revision" && user && item && (
            <Revision
              design={item}
              autora={item.autora}
              lado="consejo"
              decidir={decidir}
              mensaje={decisionMsg}
              volver={volverAlConsejo}
            />
          )}
          {page === "authorize" && (
            <Authorize
              work={work}
              item={item}
              user={user}
              online={online}
              open={open}
              done={() => {
                open("studio");
                retry();
              }}
            />
          )}
          {page === "loginUpload" && <Account done={() => open("authorize")} />}
          {page === "edit" && (
            <React.Suspense fallback={<p>Abriendo taller…</p>}>
              <Editor
                teams={work.teams}
                initial={{ ...item, owner: item.owner || user?.id }}
                done={(prepared) => {
                  if (prepared)
                    defer((ids) => ids.filter((id) => id !== item.id));
                  refresh().then(() => open("studio"));
                }}
              />
            </React.Suspense>
          )}
        </Shell>
      )}
    </>
  );
}
const Verify = React.lazy(() =>
  import("./PassportView").then((m) => ({ default: m.Verify })),
);
const licenseId = new URLSearchParams(location.search).get("licencia");
const passportId = new URLSearchParams(location.search).get("pasaporte");
const obraId = new URLSearchParams(location.search).get("obra");
// Paginas sin argumento: basta con que el parametro este presente.
// ?catalogo -> vitrina  ?colectivo -> panel del colectivo
// ?empresa  -> panel de la marca
const q = new URLSearchParams(location.search);
const catalogoOn = q.has("catalogo");
const colectivoOn = q.has("colectivo");
const empresaOn = q.has("empresa");
const cotizacionOn = q.has("cotizacion");
const nivelesOn = q.has("niveles");
const marcaOn = q.has("marca");
const rol = q.get("rol");

// La ficha publica del diseno. ObraView recibe la obra ya montada por props
// -- se diseno asi para poder verla con datos de ejemplo sin servidor -- de
// modo que el viaje a la base vive aqui, que es donde ya viven las otras dos
// rutas.
//
// Mientras carga NO se muestra nada parecido a una ficha: una pagina que se
// pinta a medias y luego rellena los sellos invita a sacarle una captura antes
// de que termine de comprobarse.
function FichaPublica({ id }) {
  const [estado, setEstado] = useState({ cargando: true });
  useEffect(() => {
    const corte = new AbortController();
    setEstado({ cargando: true });
    readObra(id, endpoint, headers, corte.signal)
      .then((obra) =>
        setEstado(obra ? { obra } : { error: "Esta obra no está publicada." }),
      )
      .catch((e) =>
        e.name === "AbortError"
          ? null
          : setEstado({ error: "No se pudo abrir la ficha. Vuelve a intentarlo." }),
      );
    return () => corte.abort();
  }, [id]);
  if (estado.cargando) return <p role="status">Abriendo la ficha…</p>;
  if (estado.error) return <p role="alert">{estado.error}</p>;
  return (
    <Obra
      obra={estado.obra}
      onSolicitar={(d) => (location.href = "/?solicitar=" + d)}
    />
  );
}

// Sin configuracion no se arranca. Antes la app caia a la base de PRODUCCION
// cuando faltaban las variables, asi que un despliegue mal configurado no
// fallaba: escribia en la base real y nadie se enteraba. Es preferible una
// pantalla que explique el problema a una demo que parece funcionar.
if (faltan.length) {
  createRoot(document.getElementById("root")).render(
    <main className="sinconfig">
      <h1>Falta configurar a qué base apunta SHINAN</h1>
      <p>
        No se definió {faltan.length === 1 ? "la variable" : "las variables"}{" "}
        {faltan.map((v) => (
          <code key={v}>{v}</code>
        ))}
        . La aplicación no arranca sin ellas, a propósito: antes se conectaba a
        la base de producción por omisión y una demo mal configurada podía
        escribir en los datos reales.
      </p>
      <p>
        En local, cópialas en <code>.env.local</code> siguiendo{" "}
        <code>.env.example</code>. En Vercel o Netlify, añádelas en las
        variables de entorno del proyecto y vuelve a desplegar.
      </p>
    </main>,
  );
  throw new Error("Configuración incompleta: " + faltan.join(", "));
}

createRoot(document.getElementById("root")).render(
  licenseId !== null ? (
    <React.Suspense fallback={<p>Verificando…</p>}>
      <Verify id={licenseId} demos={demos} />
    </React.Suspense>
  ) : obraId !== null ? (
    <React.Suspense fallback={<p>Abriendo la ficha…</p>}>
      <FichaPublica id={obraId} />
    </React.Suspense>
  ) : catalogoOn ? (
    <React.Suspense fallback={<p>Abriendo el catálogo…</p>}>
      <PaginaCatalogo />
    </React.Suspense>
  ) : colectivoOn ? (
    <React.Suspense fallback={<p>Abriendo el panel…</p>}>
      <PaginaColectivo />
    </React.Suspense>
  ) : empresaOn ? (
    <React.Suspense fallback={<p>Abriendo tus licencias…</p>}>
      <PaginaEmpresa />
    </React.Suspense>
  ) : cotizacionOn ? (
    <React.Suspense fallback={<p>Abriendo la cotización…</p>}>
      <PaginaCotizacion />
    </React.Suspense>
  ) : nivelesOn ? (
    <React.Suspense fallback={<p>Abriendo los niveles…</p>}>
      <PaginaNiveles />
    </React.Suspense>
  ) : marcaOn ? (
    <React.Suspense fallback={<p>Abriendo el registro…</p>}>
      <PaginaMarca />
    </React.Suspense>
  ) : rol === "lider" ? (
    <React.Suspense fallback={<p>Abriendo la comunidad…</p>}>
      <PaginaLider />
    </React.Suspense>
  ) : rol === "artesano" ? (
    <React.Suspense fallback={<p>Abriendo el taller…</p>}>
      <PaginaArtesano />
    </React.Suspense>
  ) : rol === "comprador" ? (
    <React.Suspense fallback={<p>Abriendo la empresa…</p>}>
      <PaginaComprador />
    </React.Suspense>
  ) : passportId === null ? (
    <App />
  ) : (
    <React.Suspense fallback={<p>Abriendo pasaporte…</p>}>
      <Passport id={passportId} demos={demos} />
    </React.Suspense>
  ),
);
if (import.meta.env.PROD && "serviceWorker" in navigator)
  navigator.serviceWorker
    .register("/sw.js", { updateViaCache: "none" })
    .catch(() => console.warn("Modo offline no disponible"));
