import React, { useState, useEffect, useRef } from "react";
import { Mic, Square, ChevronLeft, ChevronRight } from "lucide-react";
import { save } from "./store";
import { Ruta } from "./RutaView";
import { nivelDe, SECCIONES, VOCAB, TECNICAS, LENGUAS } from "./expediente";
import {
  Texto,
  Area,
  Elegir,
  Varias,
  Autores,
  Fotos,
  Medidor,
  Riel,
  Vista,
} from "./ExpedienteView";

const encode = (b) =>
  new Promise((ok, bad) => {
    let r = new FileReader();
    r.onload = () => ok(r.result);
    r.onerror = bad;
    r.readAsDataURL(b);
  });

export default function Editor({ initial, done, teams = [] }) {
  const [d, update] = useState(initial),
    [error, msg] = useState(""),
    [busy, wait] = useState(false),
    [recording, record] = useState(false),
    [activa, ir] = useState("identificacion");
  const mic = useRef(null);
  const patch = (x) => update((prev) => ({ ...prev, ...x }));
  // El expediente y las fotas extra viven dentro del borrador. payload() de
  // publication.js envia solo una lista blanca de columnas, asi que estas
  // claves de mas no llegan nunca al insert de designs.
  const f = d.ficha || {};
  const fotos = d.fotos || {};
  const campo = (k) => (v) => patch({ ficha: { ...f, [k]: v } });

  const listaFotos = [
    ...(d.photo ? ["completa"] : []),
    ...Object.keys(fotos).filter((k) => fotos[k]),
  ];
  const estado = nivelDe(f, d, listaFotos);

  useEffect(
    () => () => {
      mic.current?.stream.getTracks().forEach((t) => t.stop());
    },
    [],
  );

  async function image(file, slot = "completa") {
    if (!file) return;
    wait(true);
    msg("");
    try {
      const img = await createImageBitmap(file),
        canvas = document.createElement("canvas"),
        s = Math.min(1, 1000 / Math.max(img.width, img.height));
      canvas.width = img.width * s;
      canvas.height = img.height * s;
      canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
      const photo = canvas.toDataURL("image/jpeg", 0.77);
      if (photo.length > 1200000) throw Error();
      // La foto de la pieza completa sigue siendo designs.photo: es la que ya
      // usa el catalogo y la que viaja en el insert. Las demas son del
      // expediente y no cambian el envio.
      if (slot === "completa") patch({ photo });
      else patch({ fotos: { ...fotos, [slot]: photo } });
    } catch {
      msg("Prueba con una foto JPG o PNG más pequeña.");
    } finally {
      wait(false);
    }
  }

  async function sound() {
    if (recording) {
      mic.current.stop();
      return;
    }
    let stream;
    try {
      msg("");
      wait(true);
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!document.querySelector("#edit")) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      const m = (mic.current = new MediaRecorder(stream, {
        audioBitsPerSecond: 64000,
      }));
      m.ondataavailable = async (e) => {
        if (!e.data.size || e.data.size > 740000)
          return msg("Graba un audio más corto.");
        patch({ voice: await encode(e.data), voice_permission: false });
      };
      m.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        record(false);
      };
      m.start();
      record(true);
      setTimeout(() => {
        if (m.state === "recording") m.stop();
      }, 30000);
    } catch {
      stream?.getTracks().forEach((t) => t.stop());
      msg("Comprueba el permiso de micrófono o continúa sin audio.");
    } finally {
      wait(false);
    }
  }

  // Enviar sigue exigiendo lo mismo que antes: el expediente puede quedarse
  // en nivel 1 y aun asi publicarse. Pedir el expediente completo para
  // enviar dejaria fuera a quien registra desde un telefono con mala senal.
  async function store(send) {
    if (
      send &&
      (!d.photo ||
        !d.title?.trim() ||
        !d.collective?.trim() ||
        !d.region?.trim() ||
        !d.consent ||
        d.cultural !== "green")
    ) {
      const pend = estado.falta.find((x) => x.nivel === 1);
      if (pend) ir(pend.seccion);
      return msg(
        "Completa los campos, añade una foto y confirma la autorización.",
      );
    }
    try {
      wait(true);
      await save({ ...d, state: send ? "Pendiente" : "Borrador" });
      done(send);
    } catch {
      msg("No se pudo guardar. Verifica el espacio disponible.");
      wait(false);
    }
  }

  const i = SECCIONES.findIndex((s) => s.id === activa);
  const sec = SECCIONES[i];

  return (
    <form
      id="edit"
      className="expediente"
      onSubmit={(e) => {
        e.preventDefault();
        store(true);
      }}
    >
      <header className="cabecera">
        <div>
          <h2>Expediente de registro</h2>
          <p>
            Documenta la obra con el detalle que la comunidad quiera dar. Puedes
            guardar y seguir después: solo el expediente completo se ancla.
          </p>
        </div>
        <Medidor estado={estado} />
      </header>

      <div className="taller">
        <Riel activa={activa} ir={ir} falta={estado.falta} />

        <section className="hoja" aria-labelledby="titulo-seccion">
          <p className="encabezado">
            <span className="letra">{sec.letra}</span>
            <span>
              <strong id="titulo-seccion">{sec.titulo}</strong>
              <small>
                {sec.ayuda} · Lo llena: {sec.actor}
              </small>
            </span>
          </p>

          {activa === "identificacion" && (
            <>
              <Texto
                etiqueta="Nombre del diseño"
                ayuda="Como se le conoce en castellano."
                valor={d.title}
                set={(v) => patch({ title: v })}
                max={80}
              />
              <Texto
                etiqueta="Nombre en lengua originaria"
                ayuda="Si lo tiene. Escríbelo como se dice, no importa la ortografía."
                valor={f.native_name}
                set={campo("native_name")}
                max={80}
              />
              <label className="campo">
                <span className="et">Lengua</span>
                <select
                  value={f.language || ""}
                  onChange={(e) => campo("language")(e.target.value)}
                >
                  <option value="">Elige la lengua</option>
                  {LENGUAS.map((l) => (
                    <option key={l} value={l}>
                      {l}
                    </option>
                  ))}
                </select>
              </label>
              <Texto
                etiqueta="Pueblo"
                ayuda="Asháninka, shipibo-konibo, yine…"
                valor={f.people}
                set={campo("people")}
                max={60}
              />
              <Texto
                etiqueta="Comunidad"
                valor={f.community}
                set={campo("community")}
                max={80}
              />
              <Texto
                etiqueta="Distrito"
                valor={f.district}
                set={campo("district")}
                max={80}
              />
              <Texto
                etiqueta="Localidad o región"
                valor={d.region}
                set={(v) => patch({ region: v })}
                max={50}
              />
              <label className="campo">
                <span className="et">Artista o colectivo</span>
                <datalist id="communities">
                  {(teams || [])
                    .filter((t) => t.state === "approved")
                    .map((t) => (
                      <option key={t.name}>{t.name}</option>
                    ))}
                </datalist>
                <input
                  list="communities"
                  maxLength={80}
                  value={d.collective || ""}
                  onChange={(e) => patch({ collective: e.target.value })}
                />
              </label>
              <Texto
                etiqueta="Código BDPI (opcional)"
                ayuda="De la Base de Datos de Pueblos Indígenas, si la comunidad lo tiene."
                valor={f.bdpi_code}
                set={campo("bdpi_code")}
                max={20}
              />
            </>
          )}

          {activa === "autoria" && (
            <>
              <Autores lista={f.authors || []} set={campo("authors")} />
              <Elegir
                etiqueta="Origen del motivo"
                ayuda="Es la pregunta más importante del expediente: separa lo que pertenece al pueblo de lo que creó una persona."
                valor={f.origin}
                set={campo("origin")}
                opciones={VOCAB.origen}
                vacio="Elige el origen"
              />
              <Texto
                etiqueta="Aprendí este diseño de…"
                ayuda="De quién lo recibió. Es lo que documenta la transmisión del conocimiento."
                valor={f.learned_from}
                set={campo("learned_from")}
                max={120}
              />
            </>
          )}

          {activa === "motivo" && (
            <>
              <Texto
                etiqueta="Nombre del motivo"
                ayuda="Ronin kené, por ejemplo."
                valor={f.motif}
                set={campo("motif")}
                max={80}
              />
              <Area
                etiqueta="Qué representa"
                ayuda="Qué cuenta el diseño, de dónde viene, cuándo se usa."
                valor={f.meaning}
                set={campo("meaning")}
                max={800}
              />
              <Varias
                etiqueta="Elementos de la composición"
                valores={f.elements}
                set={campo("elements")}
                opciones={VOCAB.elemento}
              />
            </>
          )}

          {activa === "tecnica" && (
            <>
              <label className="campo">
                <span className="et">Técnica</span>
                <select
                  value={d.technique || "Bordado"}
                  onChange={(e) => patch({ technique: e.target.value })}
                >
                  {TECNICAS.map((t) => (
                    <option key={t} value={t}>
                      {t === "Pintura" ? "Pintura textil" : t}
                    </option>
                  ))}
                </select>
              </label>
              <Varias
                etiqueta="Soporte o material"
                valores={f.support}
                set={campo("support")}
                opciones={VOCAB.soporte}
              />
              <Varias
                etiqueta="Tintes empleados"
                valores={f.dyes}
                set={campo("dyes")}
                opciones={VOCAB.tinte}
              />
              <label className="campo">
                <span className="et">Horas de elaboración</span>
                <span className="ayuda">
                  Aproximadas. Sostiene el precio frente a un comprador.
                </span>
                <input
                  type="number"
                  min="0"
                  max="10000"
                  value={f.hours ?? ""}
                  onChange={(e) =>
                    campo("hours")(
                      e.target.value === "" ? null : Number(e.target.value),
                    )
                  }
                />
              </label>
              <Texto
                etiqueta="Herramientas"
                valor={f.tools}
                set={campo("tools")}
                max={200}
              />
            </>
          )}

          {activa === "consentimiento" && (
            <>
              <label className="campo">
                <span className="et">Semáforo cultural</span>
                <span className="ayuda">
                  Lo decide la comunidad, no la plataforma.
                </span>
                <select
                  value={d.cultural || ""}
                  onChange={(e) =>
                    patch({ cultural: e.target.value, consent: false })
                  }
                >
                  <option value="">Elige la clasificación de la comunidad</option>
                  <option value="green">Verde · Uso comercial autorizado</option>
                  <option value="yellow">Amarillo · Permiso pendiente</option>
                  <option value="red">Rojo · Sagrado o restringido</option>
                </select>
              </label>
              <p className={"signal " + d.cultural} role="status">
                {d.cultural === "green"
                  ? "Verde · Puedes solicitar la revisión del catálogo."
                  : d.cultural === "red"
                    ? "Rojo · Solo en este dispositivo. Evita registrar material sagrado."
                    : "Pendiente · Puedes guardar un borrador privado mientras consultas a la comunidad."}
              </p>
              <Area
                etiqueta="Restricciones de uso propias de esta obra"
                ayuda="Además de las del reglamento del colectivo. Por ejemplo: no usar en calzado."
                valor={f.ceremonial_note}
                set={campo("ceremonial_note")}
                max={400}
              />
              <label className="campo acuerdo">
                <input
                  type="checkbox"
                  disabled={d.cultural !== "green"}
                  checked={!!d.consent && d.cultural === "green"}
                  required
                  onChange={(e) => patch({ consent: e.target.checked })}
                />
                <span>
                  Confirmo que la comunidad clasificó este diseño como verde
                  (comercial). Tengo permiso para enviarlo a revisión y mostrarlo
                  públicamente si se aprueba. Cada uso comercial requiere un
                  acuerdo adicional.
                </span>
              </label>
              <Ruta
                cultural={d.cultural}
                consent={d.consent}
                titulo="Qué le pasará a esta obra"
              />
            </>
          )}

          {activa === "documentacion" && (
            <>
              <Fotos
                fotos={fotos}
                principal={d.photo}
                subir={image}
                ocupado={busy}
              />
              <Area
                etiqueta="Historia (opcional)"
                ayuda="En tus palabras. También puedes grabarla en tu lengua."
                valor={d.story}
                set={(v) => patch({ story: v })}
                max={600}
              />
              <button
                type="button"
                className="pill"
                disabled={busy}
                onClick={sound}
              >
                {recording ? (
                  <>
                    <Square />
                    Detener
                  </>
                ) : (
                  <>
                    <Mic />
                    Grabar historia · 30 s
                  </>
                )}
              </button>
              {d.voice && (
                <>
                  <audio controls src={d.voice} />
                  <label className="campo acuerdo">
                    <input
                      type="checkbox"
                      checked={!!d.voice_permission}
                      onChange={(e) =>
                        patch({ voice_permission: e.target.checked })
                      }
                    />
                    <span>Autorizo subir y publicar esta voz.</span>
                  </label>
                </>
              )}
            </>
          )}

          <nav className="entre" aria-label="Navegación entre secciones">
            <button
              type="button"
              className="pill"
              disabled={i === 0}
              onClick={() => ir(SECCIONES[i - 1].id)}
            >
              <ChevronLeft /> {i > 0 ? SECCIONES[i - 1].titulo : "Anterior"}
            </button>
            <button
              type="button"
              className="pill"
              disabled={i === SECCIONES.length - 1}
              onClick={() => ir(SECCIONES[i + 1].id)}
            >
              {i < SECCIONES.length - 1 ? SECCIONES[i + 1].titulo : "Siguiente"}{" "}
              <ChevronRight />
            </button>
          </nav>
        </section>

        <Vista d={d} f={f} fotos={fotos} estado={estado} />
      </div>

      <strong role="alert" className="aviso">
        {error}
      </strong>
      <fieldset className="acciones" disabled={busy || recording}>
        <button type="button" className="pill" onClick={() => store(false)}>
          Guardar y seguir después
        </button>
        <button disabled={d.cultural !== "green"} className="pill dark">
          Enviar a revisión
        </button>
      </fieldset>
    </form>
  );
}
