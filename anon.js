// Clave publica del proyecto. Configurable para apuntar a la base de PRUEBA;
// si no se define, queda la de produccion. Ver DEMO.md.
const env = import.meta.env || {};
export const anon =
  env.VITE_SUPABASE_ANON_KEY ||
  env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImdhdWFwemZ5YXlxbHJ4aWN5bHVlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTc0Mzk0ODEsImV4cCI6MjExMzAxNTQ4MX0.qbAULA2a0gsdHAl0mtmLh7xWO-NnB4U_Ylz_JC3IrDw';
