\# Patrones de diseño aplicados al sistema (TurbineH)

&nbsp;

A continuación se detallan los \*\*8 patrones de diseño\*\* aplicados sobre el diagrama de clases del sistema de facturación y suscripciones de \*\*TurbineH\*\* (\`UsuarioOperativo\`, \`Administrador\`, \`Superadministrador\`, \`Cliente\`, \`Plan\`, \`Suscripcion\`, \`ContactoCliente\`, \`Factura\`, \`FacturaRecurrente\`, \`ComprobantePago\`, \`Recordatorio\`, \`Incidencia\`, \`Aprobacion\`, \`Informe\`, \`Historial\`). Cada patrón sigue la lógica de \*\*detectar el problema inicial en el código/diseño\*\*

&nbsp;

\---

&nbsp;

\#\# 1\. Proxy

\* \*\*Problema detectado y por qué se usa este patrón:\*\* En TurbineH las operaciones sensibles exigen comprobar permisos, rol, pertenencia de clientes y evitar autoaprobaciones antes de ejecutarse (\`CU-06\`, \`CU-08\`, \`CU-13\`, \`CU-16\`, \`CU-17\`). Sin \`Proxy\`, habría que repetir largas comprobaciones \`if\` de permisos y validaciones de acceso al inicio de cada método sensible, mezclando seguridad con lógica de negocio. \`Proxy\` actúa como intermediario con la misma interfaz para interceptar la llamada, validar permisos y bloquear accesos indebidos antes de delegar en el objeto real.

\* \*\*Clases y funciones afectadas (con su \`CU\`):\*\*

&nbsp;&nbsp;\* \`UsuarioOperativo.tienePermiso()\` — \*\*CU-06\*\* (permiso de informes), \*\*CU-08\*\* (gestión de usuarios y permisos), \*\*CU-13\*\* (acceso a dashboard/estado del sistema), \*\*CU-16\*\* (permiso de aprobación), \*\*CU-17\*\* (permiso de configuración)\[cite: 118, 120\].

&nbsp;&nbsp;\* \`Administrador.crearUsuario()\`, \`Administrador.desactivarUsuario()\`, \`Administrador.asignarPermiso()\`, \`Administrador.revocarPermiso()\` — \*\*CU-08\*\* (alta, baja, asignación de roles/permisos y permisos temporales)\[cite: 118\].

&nbsp;&nbsp;\* \`Superadministrador.configurarSistema()\` — \*\*CU-17\*\* (configuración de parámetros del sistema exclusiva del Superadministrador)\[cite: 118, 120\].

&nbsp;&nbsp;\* \`Superadministrador.consultarEstadoSistema()\` — \*\*CU-13\*\* (consulta de estado del sistema y logs de procesos/integraciones)\[cite: 118\].

&nbsp;

\#\# 2\. Command

\* \*\*Problema detectado y por qué se usa este patrón:\*\* Aunque TurbineH busca automatizar y resolver procesos de forma ágil, las operaciones sensibles (como facturas por encima del umbral en \`CU-04\` o cambios de plan/tarifa en \`CU-02\` y \`CU-14\`) requieren confirmación humana previa (\`CU-15\`, \`CU-16\`). Sin \`Command\`, la resolución de aprobaciones dependería de largas cadenas \`if/else\` o \`switch\` según el tipo de operación para decidir qué ejecutar. Encapsulando cada acción pendiente y sus datos en un objeto comando, la aprobación solo ejecuta \`ejecutar()\` si se aprueba o descarta el comando si se rechaza.

\* \*\*Clases y funciones afectadas (con su \`CU\`):\*\*

&nbsp;&nbsp;\* \`UsuarioOperativo.solicitarAprobacion()\` — \*\*CU-15\*\* (solicitar aprobación, activado desde \*\*CU-04\*\* por importe \> umbral o \*\*CU-14\*\* por cambio de rango/tarifa)\[cite: 118, 120\].

&nbsp;&nbsp;\* \`UsuarioOperativo.generarFactura()\` — \*\*CU-04\*\* (gestión de facturas puntuales y bloqueo si supera el umbral)\[cite: 118\].

&nbsp;&nbsp;\* \`Aprobacion.aprobar()\`, \`Aprobacion.rechazar()\` — \*\*CU-16\*\* (aprobar o rechazar operaciones sensibles en la bandeja de aprobaciones)\[cite: 118\].

&nbsp;&nbsp;\* \`Factura.emitir()\` — \*\*CU-04\*\* (emisión efectiva de la factura puntual una vez aprobada o llegada la fecha)\[cite: 118\].

&nbsp;&nbsp;\* \`Suscripcion.cambiarPlan()\`, \`Suscripcion.cancelar()\` — \*\*CU-02\*\* (cambio de plan/tarifa sujeto a aprobación o baja de la suscripción)\[cite: 118\].

&nbsp;

\#\# 3\. State

\* \*\*Problema detectado y por qué se usa este patrón:\*\* Tanto \`Factura\` como \`Incidencia\` (y \`Suscripcion\`) atraviesan distintos estados donde cambian las operaciones permitidas y las transiciones válidas (\`CU-02\`, \`CU-04\`, \`CU-05\`, \`CU-07\`, \`CU-12\`). Sin \`State\`, cada método tendría que encadenar múltiples \`if/else\` comprobando cadenas o estados de forma manual, con alto riesgo de permitir cambios inválidos (por ejemplo, alterar una factura ya emitida o cerrar una incidencia sin resolución). Con \`State\`, el comportamiento propio de cada fase se encapsula en su estado correspondiente y las transiciones quedan controladas.

\* \*\*Clases y funciones afectadas (con su \`CU\`):\*\*

&nbsp;&nbsp;\* \`Factura.emitir()\` — \*\*CU-04\*\* (paso de borrador/aprobada a emitida/pendiente de pago)\[cite: 118\].

&nbsp;&nbsp;\* \`Factura.registrarPago()\` — \*\*CU-07\*\* (actualización a \*Pagada\*, \*Parcial\* o \*Mora\* según el cobro)\[cite: 118\].

&nbsp;&nbsp;\* \`Factura.marcarEnMora()\` — \*\*CU-05\*\* y \*\*CU-07\*\* (facturas vencidas impagas que pasan a \*Mora\*)\[cite: 118\].

&nbsp;&nbsp;\* \`Factura.pausarRecordatorios()\`, \`Factura.reanudarRecordatorios()\` — \*\*CU-07\*\* y \*\*CU-12\*\* (pausar o reanudar recordatorios cuando una factura está en disputa o incidencia)\[cite: 118\].

&nbsp;&nbsp;\* \`Incidencia.ponerEnCurso()\`, \`Incidencia.cerrar()\`, \`Incidencia.reabrir()\`, \`Incidencia.actualizarEstado()\` — \*\*CU-12\*\* (ciclo de vida de incidencias: \*Abierta\*, \*En curso\*, \*Cerrada\* y reapertura)\[cite: 118\].

&nbsp;&nbsp;\* \`Suscripcion.pausar()\`, \`Suscripcion.reanudar()\`, \`Suscripcion.cancelar()\` — \*\*CU-02\*\* (pausa temporal, reactivación o baja de suscripción, incluyendo \*Baja con deuda\*)\[cite: 118\].

&nbsp;

\#\# 4\. Template Method

\* \*\*Problema detectado y por qué se usa este patrón:\*\* En procesos como la generación mensual de facturas recurrentes (\`CU-03\`) o la generación y exportación de informes (\`CU-06\`) y dashboard (\`CU-13\`), el flujo general sigue una secuencia fija (validación/consulta, cálculo o consolidación y obtención del resultado), pero ciertos pasos varían según el caso (prorrateo mensual o formato CSV/PDF). Sin \`Template Method\`, se duplicaría el esqueleto del proceso en varios métodos o flujos. El patrón fija la secuencia común y delega los pasos variables a implementaciones concretas.

\* \*\*Clases y funciones afectadas (con su \`CU\`):\*\*

&nbsp;&nbsp;\* \`FacturaRecurrente.generarMensual()\` — \*\*CU-03\*\* (generación automática el día 1 o manual de facturas recurrentes)\[cite: 118\].

&nbsp;&nbsp;\* \`Informe.generar()\`, \`Informe.exportarCSV()\`, \`Informe.exportarPDF()\` — \*\*CU-06\*\* (consulta y exportación de informes en CSV/PDF) y \*\*CU-13\*\* (exportación del dashboard)\[cite: 118\].

&nbsp;&nbsp;\* \`Factura.calcularTotal()\`, \`Factura.generarPDF()\` — \*\*CU-03\*\* y \*\*CU-04\*\* (cálculo de importes y generación del PDF de la factura)\[cite: 118\].

&nbsp;

\#\# 5\. Iterator

\* \*\*Problema detectado y por qué se usa este patrón:\*\* Al recorrer colecciones de clientes, suscripciones o facturas para facturación automática (\`CU-03\`), importación por lotes (\`CU-10\`) o consultas y filtros (\`CU-11\`), recorrer directamente las estructuras internas y mezclar filtros o saltos por registro en cada bucle complica el código y expone detalles internos. \`Iterator\` encapsula el recorrido secuencial y filtrado de elementos sin acoplar el llamador a la representación interna de la colección.

\* \*\*Clases y funciones afectadas (con su \`CU\`):\*\*

&nbsp;&nbsp;\* \`Cliente.consultarFacturas()\` — \*\*CU-11\*\* (consulta de facturas y detalle del cliente) y \*\*CU-13\*\* (análisis de facturas por cliente en el dashboard)\[cite: 118\].

&nbsp;&nbsp;\* \`Cliente.importarCSV()\` — \*\*CU-10\*\* (importación masiva de clientes desde CSV, fila por fila con previsualización y rechazo de filas inválidas)\[cite: 118\].

&nbsp;&nbsp;\* Recorrido de suscripciones activas para emisión periódica — \*\*CU-03\*\* (iterar suscripciones activas omitiendo pausadas, dadas de baja o ya facturadas en el periodo)\[cite: 118\].

&nbsp;

\#\# 6\. Strategy

\* \*\*Problema detectado y por qué se usa este patrón:\*\* El cálculo de impuestos según el país/configuración, el cálculo de prorrateo en suscripciones y el cálculo de la deuda de un cliente responden a reglas que pueden variar o ampliarse (\`CU-03\`, \`CU-04\`, \`CU-07\`, \`CU-17\`, \`CU-18\`). Sin \`Strategy\`, habría que acumular \`if/else\` dentro de los métodos de cálculo o crear múltiples subclases combinatorias. Encapsulando cada regla de cálculo en una estrategia intercambiable, se pueden cambiar o añadir algoritmos sin modificar las clases principales.

\* \*\*Clases y funciones afectadas (con su \`CU\`):\*\*

&nbsp;&nbsp;\* \`Factura.calcularImpuestos()\`, \`Factura.calcularTotal()\` — \*\*CU-03\*\*, \*\*CU-04\*\* y \*\*CU-17\*\* (cálculo de impuestos, descuentos, redondeo y total según configuración/cliente)\[cite: 118\].

&nbsp;&nbsp;\* \`FacturaRecurrente.calcularProrrateo()\` — \*\*CU-03\*\* (extensión 3a: cálculo proporcional por alta a mitad de mes)\[cite: 118\].

&nbsp;&nbsp;\* \`Cliente.calcularDeuda()\`, \`Cliente.recalcularDeuda()\` — \*\*CU-03\*\*, \*\*CU-04\*\*, \*\*CU-07\*\*, \*\*CU-13\*\* y \*\*CU-18\*\* (cálculo y actualización de deuda pendiente o consulta de deuda por API)\[cite: 118\].

&nbsp;

\#\# 7\. Decorator

\* \*\*Problema detectado y por qué se usa este patrón:\*\* Al enviar recordatorios o notificaciones de facturas (\`CU-05\`), el contenido puede necesitar añadidos dinámicos (como adjuntar el PDF de la factura, incluir enlace de pago o aviso de vencimiento/disputa). Si se intentara cubrir cada combinación mediante herencia rígida, aparecerían demasiadas subclases para cada mezcla posible. \`Decorator\` permite añadir responsabilidades de forma dinámica y acumulativa sobre el recordatorio base sin multiplicar subclases.

\* \*\*Clases y funciones afectadas (con su \`CU\`):\*\*

&nbsp;&nbsp;\* \`Recordatorio.enviar()\`, \`Recordatorio.reintentar()\` — \*\*CU-05\*\* (envío de facturas y recordatorios de pago, y reintentos/canal alternativo ante fallo)\[cite: 118\].

&nbsp;&nbsp;\* \`Factura.generarPDF()\` — \*\*CU-03\*\* y \*\*CU-04\*\* (generación del PDF de la factura para adjuntarlo en el envío de \*\*CU-05\*\*)\[cite: 118\].

&nbsp;

\#\# 8\. Observer

\* \*\*Problema detectado y por qué se usa este patrón:\*\* TurbineH exige trazabilidad y auditoría constante de las acciones y cambios de estado en el sistema (\`CU-01\`, \`CU-02\`, \`CU-04\`, \`CU-05\`, \`CU-07\`, \`CU-09\`, \`CU-11\`, \`CU-12\`, \`CU-16\`). Si cada operación llama explícitamente a \`Historial\` o a dependientes de forma manual, el acoplamiento crece y es fácil olvidar algún registro. Con \`Observer\`, las clases emisoras de eventos notifican automáticamente a \`Historial\` (y a observadores interesados) cuando ocurre un cambio relevante, manteniendo el registro desacoplado.

\* \*\*Clases y funciones afectadas (con su \`CU\`):\*\*

&nbsp;&nbsp;\* \`Historial.registrarAccion()\` — \*\*CU-11\*\* (consulta del historial del cliente) y registro de auditoría transversal en los casos de uso del sistema\[cite: 118\].

&nbsp;&nbsp;\* \`Factura.emitir()\`, \`Factura.registrarPago()\`, \`Factura.marcarEnMora()\`, \`Factura.pausarRecordatorios()\`, \`Factura.reanudarRecordatorios()\` — \*\*CU-04\*\*, \*\*CU-05\*\* y \*\*CU-07\*\*\[cite: 118\].

&nbsp;&nbsp;\* \`Aprobacion.aprobar()\`, \`Aprobacion.rechazar()\` — \*\*CU-16\*\* (registro de decisión de aprobar o rechazar en el historial del cliente)\[cite: 118\].

&nbsp;&nbsp;\* \`Incidencia.ponerEnCurso()\`, \`Incidencia.cerrar()\`, \`Incidencia.reabrir()\`, \`Incidencia.actualizarEstado()\` — \*\*CU-12\*\* (seguimiento y cambios de estado de incidencias en el historial)\[cite: 118\].

&nbsp;&nbsp;\* \`Cliente.darDeAlta()\`, \`Cliente.darDeBaja()\`, \`Cliente.reactivar()\`, \`Cliente.recalcularDeuda()\` — \*\*CU-02\*\*, \*\*CU-07\*\* y \*\*CU-09\*\* (alta, baja, reactivación y cambios de deuda del cliente)\[cite: 118\].

&nbsp;