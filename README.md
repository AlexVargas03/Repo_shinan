# SHINAN
Prototipo de un catálogo de arte amazónico con licencias por acuerdo. React, Vite, IndexedDB, service worker y Supabase. Imágenes de portada de la presentación del proyecto. Las seis muestras textiles son generadas, con descripciones ficticias. No conceden derechos comerciales.

## Desarrollo
Con Node 22 o 24, ejecutar `npm ci` y `npm run dev`. Para probar sin señal usar `npm run build` y `npx vite preview` en localhost o publicar dist en HTTPS. El cliente apunta al proyecto SHINAN mediante una clave pública en store.js. Para otra instalación, aplicar schema.sql en una base nueva y sustituir URL y clave pública. Nunca incluir claves privadas.

## Demostración
1. Abrir con conexión y esperar la instalación del service worker. Activar modo avión y recargar.
2. En Mi espacio registrar una obra de prueba, guardar borrador y reabrir. Se guarda en el navegador local. Evitar equipos compartidos, datos privados y material restringido.
3. Elegir Enviar a revisión con consentimiento. Con la aplicación abierta, recuperar conexión. Revisar la cola en Mi espacio. El UUID evita duplicados. La foto se comprime y el audio se omite salvo permiso específico.
4. Moderación manual en Supabase Table Editor, tabla designs. Verificar consentimiento, procedencia, permisos colectivos y datos antes de cambiar status de pending a approved. rejected mantiene la pieza privada. El cliente público no conoce el motivo de rechazo ni distingue rechazado de pendiente.
5. Sincronizar de nuevo. Las solicitudes de obras aprobadas llegan a requests. Las simulaciones quedan locales.

## Alcance
Piloto sin cuentas. Sin pagos, contratos ni licencias emitidas. Antes de abrir a datos reales se requieren autenticación y roles de revisión comunitaria, protección antiabuso y cuotas, gestión de retiro y eliminación, política de privacidad, revisión de derechos de imágenes y almacenamiento multimedia privado. Las obras aprobadas se descargan para consulta offline. El almacenamiento del navegador puede borrarse. No hay envío garantizado con la aplicación cerrada.
