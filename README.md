# SHINAN
Prototipo de un catálogo de arte amazónico con licencias por acuerdo. React, Vite, IndexedDB, service worker y Supabase. Imágenes de portada de la presentación del proyecto. Las seis muestras textiles son generadas, con descripciones ficticias. No conceden derechos comerciales.

## Desarrollo
Con Node 22 o 24, ejecutar `npm ci` y `npm run dev`. Para probar sin señal usar `npm run build` y `npx vite preview` en localhost o publicar dist en HTTPS. El cliente apunta al proyecto SHINAN mediante una clave pública en store.js. Para otra instalación, aplicar schema.sql en una base nueva y sustituir URL y clave pública. Nunca incluir claves privadas.

## Demostración
1. Abrir con conexión y esperar la instalación del service worker. Activar modo avión y recargar.
2. En Mi espacio registrar una obra de prueba, guardar borrador y reabrir. Se guarda en el navegador local. Evitar equipos compartidos, datos privados y material restringido.
3. Elegir Enviar a revisión con consentimiento. Con la aplicación abierta, recuperar conexión. Revisar la cola en Mi espacio. El UUID evita duplicados. La foto se comprime y el audio se omite salvo permiso específico.
4. Moderación manual en Supabase Table Editor, tabla designs. Verificar consentimiento, procedencia, permisos colectivos y datos antes de cambiar status de pending a approved. rejected mantiene la pieza privada. El cliente público no conoce el motivo de rechazo ni distingue rechazado de pendiente.
5. Sincronizar de nuevo. Las solicitudes de obras aprobadas llegan a requests. Las simulaciones se guardan en requests con sample y sin design_id. El acceso de lectura se limita al comprador.

## Alcance
Piloto con cuentas de empresa por correo y contraseña. Los borradores artesanales y favoritos siguen ligados al navegador. Sin pagos, contratos ni licencias emitidas. Antes de abrir a datos reales se requieren cuentas de artesanos y roles de revisión comunitaria, protección antiabuso y cuotas, gestión de retiro y eliminación, política de privacidad, revisión de derechos de imágenes y almacenamiento multimedia privado. Las obras aprobadas se descargan para consulta offline. El almacenamiento del navegador puede borrarse. No hay envío garantizado con la aplicación cerrada.

## Cotización v2
En Supabase Auth configurar la URL del sitio y las redirecciones permitidas para https://shinan.onrender.com y el entorno de desarrollo. Confirmar el correo antes de entrar. El perfil se reutiliza tras guardar la primera propuesta. La empresa declara su tamaño, sin verificación independiente. Cada solicitud conserva sus parámetros y la interfaz recalcula el estimado. Las simulaciones no se derivan a la comunidad.

El informe 4.2 solo aporta rangos preliminares. Fórmula piloto en pricing.js, con interpolación lineal y peso igual de plazo y volumen para MYPE. Medianas usan volumen a 12 meses. Otros alcances requieren evaluación manual. Probar los límites con npm test. Antes de emitir licencias se necesita validar tarifas, congelar los importes acordados en servidor y aplicar las restricciones de cada comunidad.
