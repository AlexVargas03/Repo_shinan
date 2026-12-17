import React, { useEffect, useState } from "react";
import { sectors } from "./sectors";

const demoKey = "shinan.demo.sectors";
export function useRules(client, group) {
  const [state, put] = useState(null),
    [tick, bump] = useState(0);
  useEffect(() => {
    let active = true;
    if (group === null) {
      put({
        group,
        blocked: JSON.parse(localStorage.getItem(demoKey) || "[]"),
      });
      return;
    }
    client
      .rpc("read_sectors", { group_name: group })
      .then(({ data, error }) => {
        if (active) put({ group, ...data, error: !!error });
      });
    return () => {
      active = false;
    };
  }, [group, tick]);
  return [
    state?.group === group ? state : null,
    () => {
      put(null);
      bump((x) => x + 1);
    },
  ];
}
export function RulesEditor({ client, group, onSaved, onRules }) {
  const [rules, reload] = useRules(client, group);
  useEffect(() => {
    if (onRules)
      onRules((previous) => ({ ...previous, [group]: rules?.blocked }));
  }, [rules, group, onRules]);
  const [draft, set] = useState(null),
    [busy, wait] = useState(false),
    [notice, msg] = useState("");
  const selected = draft || rules?.blocked || [];
  async function save() {
    wait(true);
    try {
      if (group === null)
        localStorage.setItem(demoKey, JSON.stringify(selected));
      else {
        const { error } = await client.rpc("set_sectors", {
          group_name: group,
          restrictions: selected,
          previous: rules.version,
        });
        if (error) {
          msg(
            error.message === "stale"
              ? "Otro representante actualizó la lista. Recarga antes de editar."
              : "No se pudo guardar. Comprueba tus permisos y conexión.",
          );
          return;
        }
      }
      msg(
        group === null
          ? "Simulación guardada en este navegador."
          : "Lista actualizada para el colectivo.",
      );
      set(null);
      reload();
      onSaved?.();
    } catch {
      msg("No se pudo guardar la lista.");
    } finally {
      wait(false);
    }
  }
  return (
    <details className="restrictions">
      <summary>Lista roja · {group ?? "Comunidad de prueba"}</summary>
      <p>
        {group === null
          ? "Simulación local para las seis muestras del catálogo. Los cambios solo afectan a este navegador."
          : "Aplica los acuerdos de tu comunidad. Los cambios afectan a solicitudes nuevas y pendientes."}
      </p>
      {rules?.blocked ? (
        <>
          <strong>
            {selected.includes(sectors[0])
              ? "Licencias textiles bloqueadas"
              : "Se admiten solicitudes textiles"}
          </strong>
          <div className="choices">
            {sectors.map((s) => (
              <label key={s}>
                <input
                  type="checkbox"
                  disabled={busy}
                  checked={selected.includes(s)}
                  onChange={(e) => {
                    msg("");
                    set(
                      e.target.checked
                        ? [...selected, s]
                        : selected.filter((x) => x !== s),
                    );
                  }}
                />
                Bloquear {s}
              </label>
            ))}
          </div>
          <button
            className="pill dark"
            disabled={!draft || busy}
            onClick={save}
          >
            {group === null ? "Guardar simulación" : "Guardar vetos"}
          </button>
        </>
      ) : (
        <p>
          {rules?.error ? "No se pudo consultar la lista." : "Consultando…"}
        </p>
      )}
      <button
        className="pill"
        disabled={busy}
        onClick={() => {
          set(null);
          msg("");
          reload();
        }}
      >
        Recargar
      </button>
      <p role="status">{notice}</p>
    </details>
  );
}
