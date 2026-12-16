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
import { local, catalog, sync, request } from "./store";
import Editor from "./Editor";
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
  price: 1500 + i * 100,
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
const money = (x) =>
  "S/ " + Number(x).toLocaleString("en-US", { maximumFractionDigits: 2 });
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
    [sending, send] = useState(false),
    [requests, log] = useState(JSON.parse(localStorage.requests || "[]"));
  const [bg, line, accent, copy] = slides[slide];
  async function refresh() {
    own(await local());
    list(await catalog());
  }
  async function retry() {
    net(navigator.onLine);
    await refresh();
    try {
      await sync();
      await refresh();
      note("");
    } catch {
      note(
        "Sin conexión al servidor. Volveremos a intentar la sincronización.",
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
  }, []);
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
      (a, b) => (a.price - b.price) * (order === "Menor precio" ? 1 : -1),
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
      <button onClick={() => open("licenses")}>Mis solicitudes</button>
    </>
  );
  const reqId = useRef();
  async function submit(e) {
    e.preventDefault();
    send(true);
    try {
      if (!item.demo)
        await request({
          id: reqId.current,
          design_id: item.id,
          ...Object.fromEntries(new FormData(e.currentTarget)),
        });
      const a = [
        { title: item.title, demo: item.demo, id: reqId.current },
        ...requests,
      ];
      log(a);
      localStorage.requests = JSON.stringify(a);
      open("licenses");
    } catch {
      alert("No se pudo enviar. Comprueba tu conexión e inténtalo otra vez.");
    } finally {
      send(false);
    }
  }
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
            <button aria-label="Favoritos" onClick={() => explore(!only)}>
              <Heart fill={only ? "currentColor" : "none"} />
              {fav.length || ""}
            </button>
            <button className="pill dark" onClick={() => open("studio")}>
              <UserRound />
              Mi espacio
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
                  {money(d.price)} / año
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
          {page === "menu" && <div className="stack">{nav}</div>}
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
                abrir SHINAN con internet se enviará lo pendiente.
              </p>
              <h3>03 · Colabora</h3>
              <p>
                Las marcas pueden proponer un uso por un año. El reparto
                sugerido es 80 % para el colectivo y 20 % para SHINAN. La
                solicitud no concede derechos ni genera cobros.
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
                  {["Recientes", "Menor precio", "Mayor precio"].map((v) => (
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
              <h3>{money(item.price)} / año</h3>
              <p>
                Reparto propuesto · {money(item.price * 0.8)} para el colectivo
                y {money(item.price * 0.2)} para SHINAN.
              </p>
              <button
                className="pill fire"
                onClick={() => {
                  reqId.current = crypto.randomUUID();
                  open("request");
                }}
              >
                {item.demo ? "Simular solicitud" : "Solicitar licencia"}
                <ArrowRight />
              </button>
            </>
          )}
          {page === "request" && (
            <form onSubmit={submit}>
              <h2>{item.title}</h2>
              <p>
                {item.demo
                  ? "Simulación local. Usa datos ficticios."
                  : "Enviaremos tu propuesta y tus datos de contacto a SHINAN para evaluar la colaboración."}{" "}
                No implica un pago ni concede derechos.
              </p>
              <label>
                Empresa
                <input required minLength="2" maxLength="100" name="company" />
              </label>
              <label>
                Correo de contacto
                <input
                  type="email"
                  minLength="5"
                  maxLength="160"
                  required
                  name="contact"
                />
              </label>
              <label>
                Uso y cantidad de productos
                <textarea
                  required
                  minLength="4"
                  maxLength="500"
                  name="purpose"
                />
              </label>
              <button disabled={sending} className="pill dark">
                {item.demo ? "Guardar simulación" : "Enviar solicitud"}
              </button>
            </form>
          )}
          {page === "licenses" && (
            <>
              <h2>Mis solicitudes</h2>
              <p>Historial en este dispositivo</p>
              {requests.map((r) => (
                <p key={r.id}>
                  {r.title} · {r.demo ? "Simulación local" : "Enviada"}
                  <br />
                  <small>{r.id}</small>
                </p>
              ))}
              <button className="pill dark" onClick={() => explore()}>
                Explorar diseños
              </button>
            </>
          )}
          {page === "studio" && (
            <>
              <h2>Mi espacio</h2>
              <p>
                Diseños de este dispositivo ·{" "}
                {online ? "En línea" : "Sin conexión"}
              </p>
              <button
                className="pill fire"
                onClick={() => {
                  select({
                    id: crypto.randomUUID(),
                    price: 1500,
                    technique: "Bordado",
                    story: "",
                    voice_permission: false,
                  });
                  open("edit");
                }}
              >
                <Plus />
                Registrar diseño
              </button>
              <p>{notice}</p>
              {mine.map((d) => (
                <div className="entry" key={d.id}>
                  {d.photo && <img src={d.photo} alt="" />}
                  <div>
                    {d.title || "Sin título"}
                    <br />
                    <small>
                      {designs.some((x) => x.id === d.id)
                        ? "Publicado"
                        : d.state}
                    </small>
                  </div>
                  {["Borrador", "Revisar datos"].includes(d.state) && (
                    <button
                      onClick={() => {
                        select(d);
                        open("edit");
                      }}
                    >
                      Editar
                    </button>
                  )}
                </div>
              ))}
              <p>
                Los envíos pendientes se reintentan al recuperar la señal con la
                app abierta. Conserva los datos de tu navegador.
              </p>
              <button className="pill" onClick={retry}>
                <RefreshCw />
                Sincronizar
              </button>
            </>
          )}
          {page === "edit" && (
            <Editor
              initial={item}
              done={(send) => {
                open("studio");
                if (send) retry();
                else refresh();
              }}
            />
          )}
        </Modal>
      )}
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);
if (import.meta.env.PROD && "serviceWorker" in navigator)
  navigator.serviceWorker.register("/sw.js");
