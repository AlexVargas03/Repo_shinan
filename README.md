# SHINAN
Prototipo de un catálogo de arte amazónico con licencias por acuerdo. React, Vite, IndexedDB, service worker y Supabase. Imágenes de portada de la presentación del proyecto. Las seis muestras textiles son generadas, con descripciones ficticias. No conceden derechos comerciales.

## Desarrollo
Con Node 22 o 24, ejecutar `npm ci` y `npm run dev`. Para probar sin señal usar `npm run build` y `npx vite preview` en localhost o publicar dist en HTTPS. El cliente apunta al proyecto SHINAN mediante una clave pública en store.js. Para otra instalación, aplicar schema.sql en una base nueva y sustituir URL y clave pública. Nunca incluir claves privadas.

## Demostración
1. Abrir con conexión y esperar la instalación del service worker. Activar modo avión y recargar.
2. En Mi espacio registrar una obra de prueba, guardar borrador y reabrir. Se guarda en el navegador local. Evitar equipos compartidos, datos privados y material restringido.
3. Elegir Preparar publicación con consentimiento. Autorizar el envío al recuperar conexión o aplazarlo con Ahora no. Con la aplicación abierta, recuperar conexión. Revisar la cola en Mi espacio. El UUID evita duplicados. La foto se comprime y el audio se omite salvo permiso específico.
4. En Mi taller, abrir Autorización colectiva con otra cuenta delegada. Revisar procedencia, consentimiento y alcance antes de decidir. La aprobación del diseño permite mostrarlo. La autorización de uso se decide aparte por solicitud.
5. Sincronizar de nuevo. Las solicitudes de obras aprobadas llegan a requests. Las simulaciones se guardan en requests con sample y sin design_id. El acceso de lectura se limita al comprador.

## Alcance
Piloto con cuentas de empresa por correo y contraseña. Los borradores artesanales y favoritos siguen ligados al navegador. Sin pagos, contratos ni licencias emitidas. Antes de abrir a datos reales se requieren validación de identidad de las personas delegadas, protección antiabuso y cuotas, gestión de retiro y eliminación, política de privacidad, revisión de derechos de imágenes y almacenamiento multimedia privado. Las obras aprobadas se descargan para consulta offline. El almacenamiento del navegador puede borrarse. No hay envío garantizado con la aplicación cerrada.

## Cotización v2
En Supabase Auth configurar la URL del sitio y las redirecciones permitidas para https://shinan.onrender.com y el entorno de desarrollo. Los registros nuevos usan la función register, sin comprobar la propiedad del correo. Las cuentas pendientes anteriores conservan su estado. El perfil se reutiliza tras guardar la primera propuesta. La empresa declara su tamaño, sin verificación independiente. Cada solicitud conserva sus parámetros y la interfaz recalcula el estimado. Las simulaciones no se derivan a la comunidad.

El informe 4.2 solo aporta rangos preliminares. Fórmula piloto en pricing.js, con interpolación lineal y peso igual de plazo y volumen para MYPE. Medianas usan volumen a 12 meses. Otros alcances requieren evaluación manual. Probar los límites con npm test. Antes de emitir licencias se necesita validar tarifas, congelar los importes acordados en servidor y aplicar las restricciones de cada comunidad.

## Delegación y registro
Desplegar supabase/functions/register con verificación JWT y la clave anon pública del proyecto en anon.js. El secreto de administración solo está disponible en la función. No tomar el correo ni el perfil elegido como prueba de identidad. Tras validar por separado el mandato colectivo, un administrador registra el UUID de la cuenta en delegates.member y el nombre exacto en delegates.collective. Cada resolución registra responsable, objeto, fecha y veredicto en decisions. Los perfiles de compra y publicación son preferencias de navegación. Solo la delegación permite decidir. Los anuncios anteriores sin propietario requieren revisión manual.

Los borradores creados sin cuenta están disponibles en el dispositivo compartido. Los iniciados con sesión se filtran por cuenta y permanecen en IndexedDB sin cifrado adicional. Al recuperar conexión o volver a abrir, se solicita autorización por anuncio preparado. Los borradores simples nunca se suben.

## Actualización y semáforo
Abrir /actualizar.html con conexión en el mismo navegador para recuperar anuncios pendientes de la primera versión sin borrar IndexedDB. Revisar clasificación, confirmar permiso y autorizar el envío con sesión. El semáforo es local. Amarillo y rojo no se envían. Verde requiere consentimiento y revisión del colectivo antes de hacerse público. La base exige consentimiento y no almacena la clasificación privada.

## Lista roja por colectivo
Mi espacio → Autorización colectiva → Lista roja. Cada delegado puede seleccionar sectores vetados para su propio colectivo. Una lista nueva empieza vacía. La versión evita sobrescribir otra edición concurrente. Supabase comprueba el rubro declarado tanto al crear una solicitud real como al aprobarla. Una restricción nueva deja las solicitudes pendientes disponibles para rechazo y no anula decisiones anteriores. Confirmar el rubro y el uso manualmente antes de aprobar. La clasificación no verifica la actividad real de una empresa.

La comunidad de prueba usa almacenamiento local y rige únicamente las muestras ficticias. Para actualizar la taxonomía mantener sectors.js y la función sector_options en sincronía.

## Pasaporte digital
Desde la ficha de un diseño o una publicación aprobada del taller se abre /?pasaporte=ID. El QR se genera localmente y contiene solo esa URL. Permite descargar PNG, copiar enlace e imprimir. Para diseños reales se consulta el registro público aprobado en línea y se respeta el permiso de voz. La ficha acredita únicamente el estado de publicación en el catálogo. No certifica licencias, pagos ni prendas individuales. Las muestras demo0 a demo5 indican que son ficticias.

## Contratos y liquidación de prueba
En Mis solicitudes, abrir Revisar contrato de prueba, revisar el alcance, aceptar y simular el pago. Las muestras permiten ensayar el flujo sin delegación. Las solicitudes reales requieren aprobación del colectivo con precio acordado. La función simulate_checkout comprueba al comprador, el precio y las restricciones vigentes antes de registrar una simulación única por solicitud. La vigencia usa meses calendario en Lima. Se puede imprimir desde el navegador o guardar como PDF.

El enlace /?licencia=UUID muestra estado y fechas sin sesión. Para muestras se oculta la empresa. En solicitudes de obras publicadas el nombre empresarial es público con aceptación explícita. Se excluyen contacto, propósito, importes y datos de cuenta. El código de licencia es distinto del QR de origen.

El panel colectivo resume importes de prueba por colectivo y muestra lo recibido integro: la comision la paga la empresa por separado y se calcula con public.platform_fee, que lee el reglamento del colectivo. Las muestras se suman aparte en el historial privado del comprador. Ningún registro representa fondos disponibles, firma electrónica ni licencia legalmente exigible. Antes de producción se requieren identidad verificada, revisión jurídica, proveedor de pagos con confirmación de transacciones y conciliación de desembolsos.

## Anclaje de consentimiento

Las licencias emitidas y sus autorizaciones se agrupan en un arbol de Merkle y su raiz se publica en una cadena publica, para que la prueba no dependa de confiar en este servidor. Solo viajan hashes: ningun dato personal sale de Postgres y los registros siguen siendo borrables. La pagina de verificacion recalcula la prueba en el navegador y muestra el resultado sin adornos. Funciona en fase de prueba y no sustituye la verificacion humana del mandato colectivo. Ver ANCLAJE.md para el orden de despliegue, los secretos y los limites.

## Comunidades y perfiles

En una base nueva ejecutar schema.sql y después community.sql. El perfil en Mi cuenta cambia el panel inicial, sin conceder permisos. El registro de demostración crea un colectivo con identificador único y delegación limitada al fundador. Para colectivos reales, verificar el mandato fuera de la plataforma antes de registrar al representante en delegates. El correo sin confirmar no demuestra identidad.

El artesano solicita ingreso y el representante admite o rechaza. La publicación directa está desactivada por defecto. Si se habilita, se aplica a nuevos envíos autorizados de integrantes admitidos. Obras en tu cuenta permite vincular a la comunidad una obra pendiente con autoría registrada. Nunca se asignan automáticamente obras antiguas sin autor conocido.

En una solicitud de una obra publicada, approve_quote registra la primera autorización y el importe. La persona autora acepta o rechaza desde el taller con author_reply. Sin ambas aprobaciones, simulate_checkout no se habilita. Las cuentas de autoría, representación y compra deben ser distintas. El pago sigue siendo una simulación. Las muestras demo0 a demo5 mantienen el circuito individual de práctica.

Los paneles se actualizan con la app abierta cada 30 segundos o al pulsar Actualizar. Los avisos son internos. Para ensayar se recomienda utilizar tres perfiles de navegador y una obra propia de ejemplo. Nunca subir archivos de credenciales.
