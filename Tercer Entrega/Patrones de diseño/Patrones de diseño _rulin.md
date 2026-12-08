# Patrones de diseño – TurbineH

Aquí tienes los **8 patrones de diseño** aplicados al sistema de **TurbineH** (`UsuarioOperativo`, `Administrador`, `Superadministrador`, `Cliente`, `Plan`, `Suscripcion`, `ContactoCliente`, `Factura`, `FacturaRecurrente`, `ComprobantePago`, `Recordatorio`, `Incidencia`, `Aprobacion`, `Informe`, `Historial`). Va en un español B2 claro y fluido, breve en la base y sin referencias a `CU`.

## 1. Proxy
- **Problema y patrón:** En TurbineH hay que comprobar permisos, rol y acceso a clientes antes de ejecutar acciones sensibles, y evitar autoaprobaciones. Sin este patrón, habría que repetir muchos `if` de permisos al inicio de cada método. Con `Proxy`, un intermediario valida los permisos antes de delegar en la operación real.
- **Clases añadidas y funciones:**
  - `ServicioOperacionesSistema` (interfaz): declara las operaciones protegidas del sistema.
  - `ProxyControlAcceso`: implementa `verificarPermiso()` y `ejecutar()` para comprobar permisos y bloquear accesos indebidos antes de llamar al objeto real.
- **Clases y funciones afectadas:**
  - `UsuarioOperativo.tienePermiso()`
  - `Administrador.crearUsuario()`, `desactivarUsuario()`, `asignarPermiso()`, `revocarPermiso()`
  - `Superadministrador.configurarSistema()`, `consultarEstadoSistema()`

## 2. Command
- **Problema y patrón:** Las operaciones sensibles (como facturas por encima del umbral o cambios de plan/tarifa) exigen aprobación previa antes de aplicarse. Sin este patrón, harían falta `if/else` o `switch` largos según el tipo de acción. Con `Command`, cada acción pendiente se guarda como un objeto: si se aprueba se ejecuta, y si se rechaza se descarta.
- **Clases añadidas y funciones:**
  - `ComandoOperacion` (interfaz): define `ejecutar()`.
  - `EmitirFacturaComando` y `CambiarSuscripcionComando`: implementan `ejecutar()` delegando en la acción real sobre `Factura` o `Suscripcion`.
- **Clases y funciones afectadas:**
  - `UsuarioOperativo.solicitarAprobacion()`, `generarFactura()`
  - `Aprobacion.aprobar()`, `rechazar()`
  - `Factura.emitir()`, `Suscripcion.cambiarPlan()`, `cancelar()`

## 3. State
- **Problema y patrón:** Facturas, incidencias y suscripciones cambian de comportamiento según su estado y no pueden pasar a cualquier estado sin control. Sin `State`, habría que encadenar muchos `if/else` comprobando estados a mano. Con `State`, cada fase encapsula las acciones permitidas y las transiciones válidas.
- **Clases añadidas y funciones:**
  - `EstadoFactura` (`EstadoBorrador`, `EstadoPendientePago`, `EstadoParcial`, `EstadoPagada`, `EstadoMora`, `EstadoEnDisputa`): definen las transiciones y acciones válidas de cada estado de `Factura`.
  - `EstadoIncidencia` (`IncidenciaAbierta`, `IncidenciaEnCurso`, `IncidenciaCerrada`): controlan los cambios de estado válidos de `Incidencia`.
- **Clases y funciones afectadas:**
  - `Factura.emitir()`, `registrarPago()`, `marcarEnMora()`, `pausarRecordatorios()`, `reanudarRecordatorios()`
  - `Incidencia.ponerEnCurso()`, `cerrar()`, `reabrir()`, `actualizarEstado()`
  - `Suscripcion.pausar()`, `reanudar()`, `cancelar()`

## 4. Template Method
- **Problema y patrón:** Procesos como la generación mensual recurrente o la generación y exportación de informes siguen pasos fijos, pero cambian en ciertos detalles (prorrateo o formato CSV/PDF). Sin este patrón, se repetiría el mismo flujo en varios sitios. Con `Template Method`, la clase base fija el orden general y deja los pasos variables a las subclases.
- **Clases añadidas y funciones:**
  - `GeneradorProcesoFacturacion`: define el método plantilla `procesar()` y las subclases `ProcesoFacturaRecurrente` y `ProcesoFacturaPuntual` concretan los pasos propios.
  - `ExportadorInforme`: define `exportar()` y las subclases `ExportadorCSV` y `ExportadorPDF` implementan la salida en cada formato.
- **Clases y funciones afectadas:**
  - `FacturaRecurrente.generarMensual()`
  - `Informe.generar()`, `exportarCSV()`, `exportarPDF()`
  - `Factura.calcularTotal()`, `generarPDF()`

## 5. Iterator
- **Problema y patrón:** Al recorrer clientes, suscripciones o facturas para facturar, importar CSV o buscar, recorrer las listas directamente y mezclar filtros en cada bucle complica el código y expone datos internos. Con `Iterator`, el recorrido y los filtros van en un iterador aparte.
- **Clases añadidas y funciones:**
  - `IteradorColeccion` (interfaz): declara `tieneSiguiente()` y `siguiente()`.
  - `IteradorSuscripcionesActivas` e `IteradorFacturasCliente`: implementan `tieneSiguiente()` y `siguiente()` aplicando filtros y saltando registros inválidos o ya procesados.
- **Clases y funciones afectadas:**
  - `Cliente.consultarFacturas()`, `importarCSV()`
  - `FacturaRecurrente.generarMensual()` (recorrido de suscripciones activas)

## 6. Strategy
- **Problema y patrón:** Calcular impuestos, prorrateo o deuda depende de reglas que pueden cambiar o ampliarse, y cada cálculo necesita datos distintos. Sin `Strategy`, se acumularían `if/else` o se crearían demasiadas subclases. Separando las interfaces según el tipo de cálculo, cada regla se puede cambiar sin tocar el resto.
- **Clases añadidas y funciones:**
  - `EstrategiaImpuestosTotal` (interfaz con `calcular()`): implementada por `CalculoImpuestosYTotal` para `Factura`.
  - `EstrategiaProrrateo` (interfaz con `calcularProrrateo()`): implementada por `ProrrateoPorDias` y `SinProrrateo` para `FacturaRecurrente`.
  - `EstrategiaDeuda` (interfaz con `calcularDeuda()`): implementada por `DeudaPendienteTotal` para `Cliente`.
- **Clases y funciones afectadas:**
  - `Factura.calcularImpuestos()`, `calcularTotal()`
  - `FacturaRecurrente.calcularProrrateo()`
  - `Cliente.calcularDeuda()`, `recalcularDeuda()`

## 7. Decorator
- **Problema y patrón:** Al enviar recordatorios por correo o WhatsApp, a veces hay que añadir un PDF, un enlace de pago o avisos extra. Sin `Decorator`, hacer una subclase por cada combinación crearía demasiadas clases. Con `Decorator`, se van sumando extras sobre el mensaje base antes de enviarlo por el canal externo.
- **Clases añadidas y funciones:**
  - `ComponenteRecordatorio` (interfaz) y `DecoradorRecordatorio` (base): definen `preparar()`.
  - `ConAdjuntoPDFDecorator` y `ConEnlacePagoDecorator`: amplían `preparar()` añadiendo el PDF o el enlace de pago al contenido base.
- **Clases y funciones afectadas:**
  - `Recordatorio.enviar()`, `reintentar()`
  - `Factura.generarPDF()`

## 8. Observer
- **Problema y patrón:** TurbineH necesita registrar cambios, cobros y acciones en el historial sin que cada método tenga que llamarlo a mano. Con `Observer`, cuando pasa algo importante (incluidos eventos de pago o cambios externos) se avisa automáticamente a `Historial` y a quienes estén pendientes.
- **Clases añadidas y funciones:**
  - `SujetoEvento` (interfaz): define `agregarObservador()`, `eliminarObservador()` y `notificar()`.
  - `ObservadorEvento` (interfaz): define `actualizar(evento)`, implementado por `Historial` para invocar `registrarAccion()`.
- **Clases y funciones afectadas:**
  - `Historial.registrarAccion()`
  - `Factura.emitir()`, `registrarPago()`, `marcarEnMora()`, `pausarRecordatorios()`, `reanudarRecordatorios()`
  - `Aprobacion.aprobar()`, `rechazar()`
  - `Incidencia.ponerEnCurso()`, `cerrar()`, `reabrir()`, `actualizarEstado()`
  - `Cliente.darDeAlta()`, `darDeBaja()`, `reactivar()`, `recalcularDeuda()`

## Conexiones externas y relación general
El sistema se conecta con servicios y APIs externas para pagos (Stripe), envío de avisos (email o WhatsApp) y consultas o bajas desde sistemas externos autorizados, apoyándose en las clases y métodos del dominio (`Factura`, `ComprobantePago`, `Recordatorio`, `Cliente`, `Suscripcion` e `Historial`). En conjunto, `Proxy`, `Command` y `State` ordenan el acceso, las aprobaciones y los estados; `Strategy`, `Template Method` e `Iterator` resuelven los cálculos y recorridos; y `Decorator` y `Observer` completan el envío y el registro en el historial.
