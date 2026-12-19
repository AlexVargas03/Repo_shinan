import React, { useState, useEffect, useRef } from "react";
import { Mic, ImagePlus, Square } from "lucide-react";
import { save } from "./store";
import { Ruta } from "./RutaView";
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
    [recording, record] = useState(false);
  const mic = useRef(null);
  const patch = (x) => update((prev) => ({ ...prev, ...x }));
  useEffect(
    () => () => {
      mic.current?.stream.getTracks().forEach((t) => t.stop());
    },
    [],
  );
  async function image(file) {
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
      patch({ photo });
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
  async function store(send) {
    if (
      send &&
      (!d.photo ||
        !d.title?.trim() ||
        !d.collective?.trim() ||
        !d.region?.trim() ||
        !d.consent ||
        d.cultural !== "green")
    )
      return msg(
        "Completa los campos, añade una foto y confirma la autorización.",
      );
    try {
      wait(true);
      await save({ ...d, state: send ? "Pendiente" : "Borrador" });
      done(send);
    } catch {
      msg("No se pudo guardar. Verifica el espacio disponible.");
      wait(false);
    }
  }
  return (
    <form
      id="edit"
      onSubmit={(e) => {
        e.preventDefault();
        store(true);
      }}
    >
      <h2>Registrar diseño</h2>
      <p>
        Guarda un borrador privado en este equipo. Evita incluir motivos
        sagrados o restringidos.
      </p>
      {/* Registrar es el primero de seis pasos y los otros cinco no dependen
          de quien llena este formulario. Mostrarlos aqui evita la impresion
          de que enviar la obra ya la publica o ya la ancla. */}
      <Ruta
        cultural={d.cultural}
        consent={d.consent}
        titulo="Qué le pasará a esta obra"
      />
      <label>
        Semáforo cultural
        <select
          value={d.cultural || ""}
          onChange={(e) => patch({ cultural: e.target.value, consent: false })}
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
      <label className="upload">
        {d.photo ? <img src={d.photo} alt="Vista previa" /> : <ImagePlus />}{" "}
        {d.photo ? "Cambiar foto" : "Añadir foto"}
        <input
          hidden
          type="file"
          accept="image/*"
          onChange={(e) => image(e.target.files[0])}
        />
      </label>
      {[
        ["title", "Nombre del diseño", 80],
        ["collective", "Artista o colectivo", 80],
        ["region", "Localidad o región", 50],
      ].map(([k, l, n]) => (
        <label key={k}>
          {l}
          <input
            list={k === "collective" ? "communities" : undefined}
            maxLength={n}
            value={d[k] || ""}
            onChange={(e) => patch({ [k]: e.target.value })}
            required
          />
        </label>
      ))}
      <label>
        <datalist id="communities">
          {(teams || [])
            .filter((t) => t.state === "approved")
            .map((t) => (
              <option key={t.name}>{t.name}</option>
            ))}
        </datalist>
        Técnica
        <select
          value={d.technique}
          onChange={(e) => patch({ technique: e.target.value })}
        >
          {["Bordado", "Tejido", "Pintura"].map((t) => (
            <option key={t} value={t}>
              {t === "Pintura" ? "Pintura textil" : t}
            </option>
          ))}
        </select>
      </label>
      <label>
        Historia (opcional)
        <textarea
          value={d.story}
          maxLength={600}
          onChange={(e) => patch({ story: e.target.value })}
        />
      </label>
      <button type="button" className="pill" disabled={busy} onClick={sound}>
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
          <label>
            <input
              type="checkbox"
              checked={!!d.voice_permission}
              onChange={(e) => patch({ voice_permission: e.target.checked })}
            />{" "}
            Autorizo subir y publicar esta voz.
          </label>
        </>
      )}
      <label>
        <input
          type="checkbox"
          disabled={d.cultural !== "green"}
          checked={!!d.consent && d.cultural === "green"}
          required
          onChange={(e) => patch({ consent: e.target.checked })}
        />{" "}
        Confirmo que la comunidad clasificó este diseño como verde (comercial).
        Tengo permiso para enviarlo a revisión y mostrarlo públicamente si se
        aprueba. Cada uso comercial requiere un acuerdo adicional.
      </label>
      <strong role="alert">{error}</strong>
      <fieldset disabled={busy || recording}>
        <button type="button" className="pill" onClick={() => store(false)}>
          Guardar borrador
        </button>
        <button disabled={d.cultural !== "green"} className="pill dark">
          Preparar publicación
        </button>
      </fieldset>
    </form>
  );
}
