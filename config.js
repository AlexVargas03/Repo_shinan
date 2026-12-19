// A que base apunta la app. Un solo sitio donde se resuelve, y sin respaldo.
//
// Antes, si faltaban las variables, anon.js y store.js caian a los valores de
// PRODUCCION escritos en el codigo. Eso convertia un olvido de configuracion
// en algo peor que un fallo: un despliegue de prueba, o una demo publica,
// escribiendo en la base real sin que nadie lo notara. Un error silencioso
// que apunta a produccion es la peor forma de fallar.
//
// Ahora no hay respaldo. Si faltan, `faltan` las nombra y main.jsx detiene el
// arranque con un mensaje en pantalla. Fallar fuerte y temprano, y nunca
// hacia produccion.
//
// No se lanza una excepcion al importar a proposito: estos modulos se cargan
// tambien desde las pruebas de node, donde no hay import.meta.env y donde una
// excepcion al importar rompeia la suite entera.
const env = import.meta.env || {};

export const SUPABASE_URL = (env.VITE_SUPABASE_URL || "").replace(/\/+$/, "");

// La publishable es la clave de hoy; VITE_SUPABASE_ANON_KEY se sigue
// aceptando para los proyectos que todavia tienen claves heredadas (JWT).
export const SUPABASE_KEY =
  env.VITE_SUPABASE_ANON_KEY || env.VITE_SUPABASE_PUBLISHABLE_KEY || "";

export const faltan = [
  !SUPABASE_URL && "VITE_SUPABASE_URL",
  !SUPABASE_KEY && "VITE_SUPABASE_PUBLISHABLE_KEY",
].filter(Boolean);
