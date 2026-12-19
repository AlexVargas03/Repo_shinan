// Ficha publica del diseno. Es la pagina donde una marca decide si se fia de
// SHINAN, asi que la prueba no va en un pie de pagina: ocupa una columna
// propia, con su estado, sus dos firmas, los hashes enteros y un boton que
// recalcula el camino hasta la raiz delante de quien mira.
//
// Toda la decision de que se muestra y en que orden esta en obra.js. Aqui no
// hay condicionales de negocio sueltos: si los hubiera, el caso 'restringido'
// —que sube las condiciones al principio— se perderia en una de las dos
// disposiciones y nadie lo notaria hasta el piloto.
//
// Coherente con PassportView: mismo vocabulario de sello (verde afirma, rojo
// alerta, el resto no afirma nada) y misma regla de fondo, que la
// comprobacion se hace en este navegador y no se la pedimos al servidor.

import React, { useState, useEffect, useId } from "react";
import {
  ArrowLeft,
  Check,
  Clock3,
  Copy,
  ExternalLink,
  FileDigit,
  MapPin,
  ShieldAlert,
  ShieldCheck,
  ShieldQuestion,
  Users,
} from "lucide-react";
import {
  EJEMPLO,
  ELEMENTO,
  ORIGEN,
  ROL,
  SENSIBILIDAD,
  SOPORTE,
  TINTE,
  comprobar,
  fotos as fotosDe,
  marcaDeAgua,
  puedeSolicitar,
  resumenPrueba,
  secciones,
} from "./obra.js";
import "./obra.css";

const ICONO = {
  verificado: ShieldCheck,
  pendiente: Clock3,
  sin_anclar: ShieldQuestion,
  invalido: ShieldAlert,
};

const lista = (valores, vocab) =>
  (Array.isArray(valores) ? valores : [])
    .map((v) => vocab[v] || v)
    .filter(Boolean);

// Un hash se ensena entero o no se ensena: sirve para cotejarlo contra otra
// fuente. En un campo de solo lectura en vez de en un <code> porque asi se
// selecciona y se copia con el teclado, sin raton y sin depender de que el
// portapapeles este permitido.
function Hex({ etiqueta, valor }) {
  const id = useId();
  const [aviso, avisar] = useState("");
  if (!valor) return null;
  return (
    <div className="hex">
      <label htmlFor={id}>{etiqueta}</label>
      <textarea
        id={id}
        readOnly
        spellCheck={false}
        rows={2}
        value={valor}
        onFocus={(e) => e.target.select()}
      />
      <button
        className="copiar"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(valor);
            avisar("Copiado");
          } catch {
            avisar("Selecciona el campo y copia con Ctrl+C");
          }
        }}
      >
        <Copy />
        Copiar
      </button>
      <small role="status">{aviso}</small>
    </div>
  );
}

function Firma({ f }) {
  return (
    <div className={"firma " + (f.firmado ? "" : "falta")}>
      <small>{f.titulo.toUpperCase()}</small>
      {f.firmado ? (
        <>
          <p className="quien">
            <Check />
            {f.nombre}
          </p>
          {f.cargo && <p className="cargo">{f.cargo}</p>}
          {f.fecha && <p className="cargo">Firmado el {f.fecha}</p>}
        </>
      ) : (
        <p className="cargo">Falta esta firma.</p>
      )}
    </div>
  );
}

// El bloque de prueba. Arranca comprobando solo —un sello que dijera
// "anclado" sin haberlo comprobado seria exactamente lo que este proyecto
// critica— y el boton permite repetirlo y ver los pasos.
function Prueba({ obra }) {
  const [comprobado, set] = useState(null);
  const [trabajando, trabajar] = useState(false);
  const r = resumenPrueba(obra.anchor, comprobado);
  const Icono = ICONO[r.estado] || ShieldQuestion;

  const verificar = React.useCallback(() => {
    let vivo = true;
    trabajar(true);
    comprobar(obra)
      .then((x) => vivo && set(x))
      .finally(() => vivo && trabajar(false));
    return () => {
      vivo = false;
    };
  }, [obra]);

  useEffect(() => {
    set(null);
    if (!obra.anchor?.root) return;
    return verificar();
  }, [obra, verificar]);

  return (
    <aside className="pruebas" id="prueba" aria-labelledby="prueba-titulo">
      <h2 id="prueba-titulo">La prueba</h2>

      <div className={"sello " + r.estado} role="status">
        <p className="estado">
          <Icono />
          <span>{r.etiqueta}</span>
        </p>
        <p>{r.texto}</p>
        {r.ancladoEn && r.estado === "verificado" && (
          <p className="cargo">Anclado el {r.ancladoEn} (hora de Lima).</p>
        )}
      </div>

      <h3>Quién firmó</h3>
      <p className="ayuda">
        El expediente lo documenta la autoría y lo publica el representante del
        colectivo: hacen falta las dos.
      </p>
      {r.firmas.map((f) => (
        <Firma key={f.rol} f={f} />
      ))}
      {/* Las firmas se pintan DENTRO del bloque de prueba, justo encima de la
          huella y la raiz, asi que quien lo lee va a dar por hecho que el
          sello las cubre. No las cubre: firmas.sql las registra pero no las
          mete en la preimagen anclada, y por eso devuelve firmas_ancladas.
          Decirlo cuesta una linea; no decirlo convierte el bloque de prueba en
          lo que este proyecto critica. */}
      {obra.firmas_ancladas === false && (
        <p className="ayuda">
          Las firmas las registra la plataforma y <b>no van dentro del anclaje</b>:
          el sello prueba que el expediente existía y no fue alterado, no quién
          lo firmó.
        </p>
      )}

      {(r.hoja || r.raiz) && (
        <>
          <h3>Los datos de la prueba</h3>
          <Hex etiqueta="Huella del expediente (SHA-256)" valor={r.hoja} />
          <Hex etiqueta="Raíz de Merkle publicada" valor={r.raiz} />
        </>
      )}

      {r.red && (
        <dl className="facts">
          <dt>Red</dt>
          <dd>
            {r.red.nombre} · id {obra.anchor.chain}
          </dd>
          {r.pasos.length > 0 && (
            <>
              <dt>Pasos hasta la raíz</dt>
              <dd>{r.pasos.length}</dd>
            </>
          )}
        </dl>
      )}

      {r.enlace && (
        <p>
          <a
            className="externo"
            href={r.enlace}
            target="_blank"
            rel="noreferrer noopener"
          >
            <ExternalLink />
            Ver la transacción en el explorador
          </a>
          {obra.demo && (
            <small className="cargo">
              Esta ficha es de demostración: la transacción enlazada no existe
              en la red.
            </small>
          )}
        </p>
      )}

      {r.comprobable && (
        <>
          <button className="pill dark verificar" onClick={verificar} disabled={trabajando}>
            <FileDigit />
            {trabajando ? "Comprobando…" : "Verificar en mi navegador"}
          </button>
          <p className="ayuda">
            Recalcula la huella con los datos que estás viendo y vuelve a subir
            el camino hasta la raíz. Se ejecuta aquí, en tu equipo.
          </p>
        </>
      )}

      {r.pasos.length > 0 && (
        <details className="pasos">
          <summary>Ver el camino hasta la raíz</summary>
          <ol>
            {r.pasos.map((p, i) => (
              <li key={i}>
                <small>
                  {i + 1} · se combina {p.right ? "por la derecha" : "por la izquierda"}
                </small>
                <span className="hash">{p.hash}</span>
              </li>
            ))}
          </ol>
        </details>
      )}

      <p className="limites">{r.limite}</p>
      {r.aviso && (
        <p className="limites alerta">
          <ShieldAlert />
          {r.aviso}
        </p>
      )}
    </aside>
  );
}

// Vista previa protegida: resolucion de pantalla, marca de agua repetida con
// el identificador, sin menu contextual y sin arrastre. Frena la descarga
// comoda y deja rastro en lo que circule; no frena una captura de pantalla, y
// por eso ningun texto de esta pagina promete que la imagen no se puede
// copiar.
function Imagenes({ obra }) {
  const fotos = fotosDe(obra);
  const [activa, elegir] = useState(0);
  const marca = marcaDeAgua(obra);
  const foto = fotos[Math.min(activa, fotos.length - 1)];
  if (!foto) return null;
  return (
    <section className="imagenes" aria-labelledby="imagenes-titulo">
      <h2 id="imagenes-titulo">Imágenes</h2>
      <figure className="lienzo">
        <img
          src={foto.image}
          alt={foto.alt}
          draggable={false}
          onDragStart={(e) => e.preventDefault()}
          onContextMenu={(e) => e.preventDefault()}
        />
        <div className="agua" aria-hidden="true">
          {Array.from({ length: 36 }, (_, i) => (
            <span key={i}>{marca}</span>
          ))}
        </div>
        <figcaption>{foto.etiqueta}</figcaption>
      </figure>
      {fotos.length > 1 && (
        <div className="ranuras" role="group" aria-label="Vistas de la pieza">
          {fotos.map((f, i) => (
            <button
              key={f.slot}
              className={"ranura " + (i === activa ? "activa" : "")}
              aria-pressed={i === activa}
              onClick={() => elegir(i)}
            >
              <img src={f.image} alt="" draggable={false} />
              <span>{f.etiqueta}</span>
            </button>
          ))}
        </div>
      )}
      <p className="ayuda">
        Vista previa a resolución de pantalla, con marca de agua. El archivo
        original se entrega al emitir la licencia.
      </p>
    </section>
  );
}

function Condiciones({ obra, destacada }) {
  const c = obra.conditions;
  const r = obra.record || {};
  const sens = SENSIBILIDAD[obra.sensitivity] || "Clasificación sin registrar";
  return (
    <section
      className={"condiciones " + (destacada ? "destacada" : "")}
      aria-labelledby="condiciones-titulo"
    >
      <h2 id="condiciones-titulo">Condiciones de uso</h2>
      <div
        className={
          "signal " + (obra.sensitivity === "no_licenciable" ? "red" : "")
        }
      >
        {sens}
      </div>
      {c ? (
        <ul className="rules">
          <li>
            {c.min_fee != null
              ? "Tarifa mínima de S/ " + c.min_fee + " por licencia"
              : "Sin tarifa mínima acordada"}
          </li>
          <li>
            {c.max_months != null
              ? "Plazo máximo de " + c.max_months + " meses"
              : "Sin plazo máximo acordado"}
          </li>
          <li>
            {c.attribution
              ? "Atribución obligatoria al colectivo"
              : "Atribución no exigida"}
          </li>
          <li>
            {c.sublicense
              ? "Se permite sublicenciar"
              : "No se permite sublicenciar"}
          </li>
          {c.blocked?.length > 0 && (
            <li>Sectores bloqueados: {c.blocked.join(", ")}</li>
          )}
          {c.forbidden?.length > 0 && (
            <li>Usos que vuelven a asamblea: {c.forbidden.join(", ")}</li>
          )}
        </ul>
      ) : (
        <p>
          Este colectivo todavía no tiene un reglamento de uso aprobado en
          asamblea para esta obra.
        </p>
      )}
      {r.design_forbidden?.length > 0 && (
        <>
          <h3>Vetado para esta obra en concreto</h3>
          <ul className="rules">
            {r.design_forbidden.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        </>
      )}
      {r.ceremonial_note && <p className="nota">{r.ceremonial_note}</p>}
      <p className="limites">
        Estas condiciones son las que aprobó la asamblea del colectivo, no las
        que decide SHINAN. Entran en la huella del reglamento que se publica en
        la cadena.
      </p>
    </section>
  );
}

function Accion({ obra, onSolicitar }) {
  if (!puedeSolicitar(obra))
    return (
      <section className="accion no" aria-labelledby="accion-titulo">
        <h2 id="accion-titulo">Este diseño no está en venta</h2>
        <p>
          La asamblea del colectivo registró esta obra para dejar constancia de
          que es del pueblo, y decidió no autorizar ningún uso comercial. No es
          un trámite pendiente: es la decisión.
        </p>
        <p>
          Si tu proyecto necesita un motivo parecido, el colectivo puede
          orientarte hacia otra obra de su catálogo que sí admita licencia.
        </p>
      </section>
    );
  return (
    <section className="accion" aria-labelledby="accion-titulo">
      <h2 id="accion-titulo">¿Quieres usar este diseño?</h2>
      <p>
        La solicitud va al representante del colectivo. No se cierra nada aquí:
        la asamblea decide las condiciones y hacen falta dos autorizaciones
        separadas para que exista una licencia.
      </p>
      <button
        className="pill fire"
        onClick={() => onSolicitar && onSolicitar(obra.design)}
      >
        Solicitar licencia
      </button>
    </section>
  );
}

export default function ObraView({
  obra = EJEMPLO,
  onSolicitar = null,
  onVolver = null,
}) {
  const r = obra.record || {};
  const bloques = secciones(obra);
  useEffect(() => {
    document.title = (obra.title || "Ficha del diseño") + " · SHINAN";
  }, [obra.title]);

  const bloque = (b) => {
    switch (b.id) {
      case "cabecera":
        return (
          <section className="cabecera" key="cabecera">
            <small>
              PERÚ　 /　 {(obra.technique || "").toUpperCase()}
            </small>
            <h1>{obra.title}</h1>
            {r.native_name && (
              <p className="nativo">
                <em>{r.native_name}</em>
                {r.language && " · " + r.language}
              </p>
            )}
            <p className="place">
              <MapPin />
              {[r.community, r.district, obra.region]
                .filter(Boolean)
                .join(" · ")}
            </p>
            <p className="place">
              <Users />
              {obra.collective}
              {r.people && " · pueblo " + r.people}
            </p>
            {obra.demo && (
              <div className="signal">
                Ficha de demostración · datos y fotografías de ejemplo.
              </div>
            )}
          </section>
        );
      case "imagenes":
        return <Imagenes obra={obra} key="imagenes" />;
      case "relato":
        return (
          <section className="relato" key="relato" aria-labelledby="relato-titulo">
            <h2 id="relato-titulo">El relato</h2>
            <p className="texto">{obra.story}</p>
            {obra.story_by && <p className="cargo">Contado por {obra.story_by}</p>}
          </section>
        );
      case "autoria":
        return (
          <section className="autoria" key="autoria" aria-labelledby="autoria-titulo">
            <h2 id="autoria-titulo">Quién lo hizo</h2>
            <ul className="personas">
              {(r.authors || []).map((a) => (
                <li key={a.name}>
                  <span className="nombre">{a.name}</span>
                  <small>{ROL[a.role] || a.role}</small>
                </li>
              ))}
            </ul>
            {r.learned_from && (
              <p className="cargo">Aprendido de {r.learned_from}</p>
            )}
            {r.origin && <p className="cargo">{ORIGEN[r.origin] || r.origin}</p>}
          </section>
        );
      case "motivo":
        return (
          <section className="motivo" key="motivo" aria-labelledby="motivo-titulo">
            <h2 id="motivo-titulo">El motivo</h2>
            {r.motif && <h3>{r.motif}</h3>}
            {r.meaning && <p className="texto">{r.meaning}</p>}
            {lista(r.elements, ELEMENTO).length > 0 && (
              <ul className="etiquetas">
                {lista(r.elements, ELEMENTO).map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
            )}
          </section>
        );
      case "tecnica":
        return (
          <section className="tecnica" key="tecnica" aria-labelledby="tecnica-titulo">
            <h2 id="tecnica-titulo">Técnica y materiales</h2>
            <dl className="facts">
              <dt>Técnica</dt>
              <dd>{obra.technique}</dd>
              {lista(r.support, SOPORTE).length > 0 && (
                <>
                  <dt>Soporte</dt>
                  <dd>{lista(r.support, SOPORTE).join(", ")}</dd>
                </>
              )}
              {lista(r.dyes, TINTE).length > 0 && (
                <>
                  <dt>Tintes</dt>
                  <dd>{lista(r.dyes, TINTE).join(", ")}</dd>
                </>
              )}
              {r.hours != null && r.hours !== "" && (
                <>
                  <dt>Horas de trabajo</dt>
                  <dd>{r.hours}</dd>
                </>
              )}
              {r.tools && (
                <>
                  <dt>Herramientas</dt>
                  <dd>{r.tools}</dd>
                </>
              )}
            </dl>
          </section>
        );
      case "condiciones":
        return <Condiciones obra={obra} destacada={b.destacada} key="condiciones" />;
      case "accion":
        return <Accion obra={obra} onSolicitar={onSolicitar} key="accion" />;
      default:
        return null;
    }
  };

  return (
    <div className="obra">
      <header className="wrap bar">
        <a className="brand" href="/">
          <img src="/icon.svg" alt="" />
          SHINAN
        </a>
        {onVolver ? (
          <button className="back" onClick={onVolver}>
            <ArrowLeft />
            Catálogo
          </button>
        ) : (
          <a className="back" href="/#catalog">
            <ArrowLeft />
            Catálogo
          </a>
        )}
      </header>
      <a className="salto" href="#prueba">
        Ir a la prueba de autorización
      </a>
      <main>
        <div className="contenido">
          {bloques.filter((b) => b.id !== "prueba").map(bloque)}
          {/* Sin autorizacion que ensenar tampoco hay licencia que pedir: el
              caso no_licenciable se explica en Accion, no se omite. */}
          {!puedeSolicitar(obra) && <Accion obra={obra} />}
        </div>
        <Prueba obra={obra} />
      </main>
    </div>
  );
}
