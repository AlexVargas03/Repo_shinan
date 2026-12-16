import { passportPath } from "./passport";
import { QrCode } from "lucide-react";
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
const Editor = React.lazy(() => import("./Editor"));
const Passport = React.lazy(() => import("./Passport"));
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
    "Descubre diseños de la Amazonía peruana y conecta con sus creadores a través de licencias justas.",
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
    "Propón una colaboración para tu marca y respeta los derechos de quienes crean.",
  ],
];
const norm = (s) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
function Modal({ children, close }) {
  const ref = useRef();
  useEffect(() => {
    ref.current.showModal();
  }, []);
  return (
    <dialog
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
        {children}
      </section>
    </dialog>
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
    if (user?.user_metadata?.mode === "creator" && !page) open("studio");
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
        setWorkspace({ ...data, uid: user.id });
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
    const id = setInterval(retry, 90000);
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
    document.getElementById("catalog").scrollIntoView();
  }
  function favorite(id) {
    const a = fav.includes(id) ? fav.filter((x) => x !== id) : [...fav, id];
    like(a);
    localStorage.fav = JSON.stringify(a);
  }
  const nav = (
    <>
      <button onClick={() => explore()} className="active">
        Explorar
      </button>
      <button onClick={() => open("about")}>Cómo funciona</button>
      <button onClick={() => open(work.groups ? "panel" : "licenses")}>
        {work.groups ? "Revisión colectiva" : "Mis solicitudes"}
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
            <button className="pill dark" onClick={() => open("studio")}>
              <UserRound />
              {user?.user_metadata?.mode === "creator"
                ? "Mi taller"
                : "Mi espacio"}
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
      <main>
        <div
          className="hero"
          style={{ backgroundImage: "url(/" + bg + ".webp)" }}
        >
          <div className="wrap scene">
            <div className="eyebrow">
              <span /> AMAZONÍA PERUANA
            </div>
            <h1>
              {line}
              <br />
              <i>{accent}</i>
            </h1>
            <p>{copy}</p>
            <button className="pill fire" onClick={() => explore()}>
              Explorar diseños <ArrowRight />
            </button>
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
                {t}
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
                    {d.technique} · {d.region}
                    {d.demo ? " · Demo" : ""}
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
        SHINAN · Las piezas demo son ilustraciones generadas con IA, sin
        atribución ni derechos comerciales.
      </footer>
      {page && (
        <Modal key={page} close={() => open("")}>
          {page === "menu" && (
            <div className="stack">
              <button onClick={() => open("account")}>
                {user ? "Mi cuenta" : "Iniciar sesión o registrarme"}
              </button>
              {nav}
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
                Con autorización, envía tu obra a revisión. Cuando vuelvas a
                abrir SHINAN con internet podrás autorizar cada envío.
              </p>
              <h3>03 · Colabora</h3>
              <p>
                Las marcas pueden proponer un uso por un plazo acordado. El
                reparto sugerido es 80 % para el colectivo y 20 % para SHINAN.
                La solicitud no concede derechos ni genera cobros.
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
                {item.technique} · {item.region}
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
              <Account
                user={user}
                done={(u) =>
                  open(
                    u.user_metadata?.mode === "creator" ? "studio" : "licenses",
                  )
                }
              />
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
            <>
              <small>ESPACIO DE COMPRA</small>
              <h2>Mis solicitudes</h2>
              <p>
                Consulta tus cotizaciones y sigue la decisión de cada comunidad.
              </p>
              {user ? (
                <History key={user.id} user={user} all={all} />
              ) : (
                <Account done={() => {}} />
              )}
              <p>
                <button className="pill dark" onClick={() => explore()}>
                  Explorar diseños
                </button>
              </p>
            </>
          )}
          {page === "studio" && (
            <Studio
              {...{ user, work, items, open, select, retry, notice, online }}
            />
          )}
          {page === "panel" && <Panel work={work} retry={retry} />}
          {page === "authorize" && (
            <Authorize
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
                initial={{ ...item, owner: item.owner || user?.id }}
                done={(prepared) => {
                  if (prepared)
                    defer((ids) => ids.filter((id) => id !== item.id));
                  refresh().then(() => open("studio"));
                }}
              />
            </React.Suspense>
          )}
        </Modal>
      )}
    </>
  );
}
const Verify = React.lazy(() =>
  import("./Passport").then((m) => ({ default: m.Verify })),
);
const licenseId = new URLSearchParams(location.search).get("licencia");
const passportId = new URLSearchParams(location.search).get("pasaporte");
createRoot(document.getElementById("root")).render(
  licenseId !== null ? (
    <React.Suspense fallback={<p>Verificando…</p>}>
      <Verify id={licenseId} demos={demos} />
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
