# Patrones de diseño – Explicación
 
## 1. Factory Method
 
`Recordatorio` tiene el atributo `canal` (Email, WhatsApp). Sin el patrón, el método `enviar()` usaría muchos `if` para decidir cómo enviar según el canal, y si se quisiera agregar un canal nuevo (por ejemplo, SMS) habría que modificarlo.
 
Con el patrón, la decisión de **qué notificador crear** la toma una fábrica, y `Recordatorio` solo usa lo que la fábrica le devuelve.
 
**Clases:**
- `Notificador`: es la interfaz, con el método `enviar(destino, mensaje)`.
- `NotificadorEmail`: se encarga solo de enviar el email.
- `NotificadorWhatsApp`: se encarga solo de enviar el WhatsApp.
- `NotificadorFactory`: es la fábrica. Según el canal, decide qué notificador crear con `crear(canal)`. Para agregar un canal nuevo solo hay que crear una clase nueva y sumar una línea en la fábrica.
- `Recordatorio`: es el que envía (`enviar()`) y reintenta el envío (`reintentar()`). En los dos casos le pide el notificador a la fábrica, sin usar `if`.

## 2. Singleton
 
Los parámetros de configuración los utilizan varios módulos (facturación, recordatorios, inicio de sesión). Si cada módulo creara su propio objeto de configuración, al cambiar un valor algunos módulos seguirían usando el valor antiguo.
 
Con el patrón existe **una sola instancia** de la configuración y todos los módulos usan la misma.
 
**Clase `ConfiguracionSistema`:**
- `instancia`: atributo estático que guarda la única copia.
- `ConfiguracionSistema()`: constructor privado, para que nadie pueda hacer `new` desde afuera.
- `getInstance()`: método estático que devuelve siempre la misma instancia.
- `getUmbralAprobacion()`, `getPlazoVencimientoDias()`, `getMinutosInactividad()`: sirven para leer los parámetros.

**Métodos que lo aplican:**
- `Superadministrador.configurarSistema()` modifica la configuración y `Superadministrador.consultarEstadoSistema()` la consulta.
- `UsuarioOperativo.generarFactura()` lee el plazo de vencimiento.
- `Factura` lee el umbral y, si lo supera, hace falta `solicitarAprobacion()`.
Usar Singleton en todas partes no es recomendable, porque crea dependencias ocultas y complica las pruebas. En este caso está justificado porque la configuración es una sola por naturaleza.
 
## 3. Adapter
 
El sistema depende de servicios externos (Stripe, Email y WhatsApp), y cada uno tiene su propia API, con nombres y formatos distintos. Si las clases del sistema los llamaran directamente, cambiar de proveedor obligaría a modificarlas (el requisito NFR19 pide que las integraciones sean sustituibles).
 
Por eso se define una interfaz `PasarelaPago` con lo que el sistema necesita, y un adaptador que la implementa traduciendo cada llamada a la API real.
 
**Clases:**
- `PasarelaPago`: es la interfaz, con `crearEnlacePago()`, `cancelarSuscripcion()` y `validarEvento()`.
- `StripeAdapter`: implementa los tres métodos de la interfaz, traduciéndolos a lo que entiende Stripe.
- `StripeAPI`: es el servicio externo.

**Se aplica en los métodos:**
- `Suscripcion.cancelar()`: usa `cancelarSuscripcion()`.
- `ComprobantePago.validar()`: usa `validarEvento()` para comprobar el aviso de pago.
- `Recordatorio.enviar()`: usa `crearEnlacePago()` para incluir el enlace de pago.
Se utilizó porque es el uso típico de este patrón: conectar librerías de terceros con el propio sistema.
 
`NotificadorEmail` y `NotificadorWhatsApp` también son adaptadores, ya que traducen la interfaz `Notificador` a la API de cada servicio. Así Factory Method y Adapter trabajan juntos: la fábrica **elige** el notificador y el adaptador **traduce** al servicio externo.
 
## 4. Strategy
 
`Factura.calcularImpuestos(paisCliente)` debe calcular el impuesto de forma distinta según el país del cliente. Se utiliza este patrón para no llenar el método de condicionales por país, que además crecería con cada país nuevo.
 
**Clases:**
- `EstrategiaImpuesto`: es la interfaz, con el método `calcular(base)`.
- `ImpuestoEspana`, `ImpuestoUE`, `ImpuestoExento`: son las estrategias concretas, una por cada forma de calcular.
- `Factura`: es el contexto, la que usa la estrategia.

**Métodos:**
- `Factura.calcularImpuestos(paisCliente)`: elige la estrategia según el país y delega en `calcular()`.
- `Factura.calcularTotal()`: usa el resultado de `calcularImpuestos()` para obtener el total con impuestos.
- `Factura` incorpora el atributo `estrategiaImpuesto`.
Los cálculos de impuestos deben ser intercambiables, por lo tanto cada país nuevo es una clase nueva y `Factura` no se modifica.
 
## 5. State
 
Una factura pasa por varios estados y, según el estado, los métodos deben comportarse de forma diferente. Se utiliza State para no tener un `switch` o una cadena de `if` sobre el estado, y así manejar el flujo de la factura por fases.
 
**Ejemplo: `registrarPago()` según el estado actual:**
- Pendiente de pago / Mora: registra el pago y pasa a **Pagada** (o a **Parcial** si el pago no cubre el total).
- Borrador: da error, porque la factura todavía no se emitió.
- Pagada: da error, porque la factura ya está cobrada.

**Clases:**
- `EstadoFactura`: es la interfaz.
- `EstadoBorrador`, `EstadoPendienteAprobacion`, `EstadoPendientePago`, `EstadoMora`, `EstadoParcial`, `EstadoPagada`: son los estados concretos.
- `Factura`: es el contexto.

**Métodos:**
- `Factura.emitir()`, `registrarPago()`, `marcarEnMora()`, `pausarRecordatorios()`, `reanudarRecordatorios()`: delegan en el estado actual.
- `Factura.cambiarEstado()`: lo usan los estados para pasar la factura al siguiente estado.
- El atributo `estadoFactura : String` pasa a ser `estado : EstadoFactura`.

## 6. Observer
 
Cuando la factura cambia, otras partes del sistema tienen que enterarse (`Historial` y `Cliente`). Si `Factura` llamara directamente a cada una, quedaría acoplada a todas, y cada nuevo interesado obligaría a modificarla.
 
Con Observer, los interesados se suscriben como observadores y deciden qué hacer con el aviso. De esta forma se reduce el acoplamiento, porque la factura no conoce los detalles de sus observadores, y es más sencillo agregar un nuevo interesado.
 
**Clases:**
- `Factura`: es el sujeto. Tiene los métodos `agregarObservador()`, `eliminarObservador()` y `notificarObservadores()`.
- `ObservadorFactura`: es la interfaz, con el método `actualizar(f, evento)`.
- `Historial` y `Cliente`: son los observadores suscritos.

**Métodos:**
- `Factura.emitir()`, `registrarPago()`, `marcarEnMora()`, `pausarRecordatorios()`: al terminar, avisan a los observadores con `notificarObservadores()`.
- `Historial.actualizar()`: reacciona al aviso registrando la acción con `registrar()`.
- `Cliente.actualizar()`: reacciona al aviso recalculando la deuda con `recalcularDeuda()`.
State y Observer se complementan: State decide **cómo** cambia la factura y Observer **avisa** a los demás que cambió.
 
## 7. Command
 
Se usa para las operaciones que no se ejecutan en el momento, porque dependen de otra acción. Por ejemplo, emitir una factura cuyo importe supera el umbral, o cambiar el plan o la tarifa de una suscripción, depende de que un Administrador apruebe el cambio.
 
Con el patrón, la operación se guarda como un objeto (un comando) y se ejecuta más tarde, cuando se aprueba.
 
**Clases:**
- `Comando`: es la interfaz, con el método `ejecutar()`.
- `EmitirFacturaComando`, `CambiarPlanComando`: son los comandos concretos.
- `Factura`, `Suscripcion`: son los receptores, los que realizan el trabajo real (`emitir()` y `cambiarPlan()`).
- `Aprobacion`: es el invocador. Guarda el comando y lo ejecuta si se aprueba, o lo descarta si se rechaza.
- `UsuarioOperativo`: es el que crea el comando al pedir la aprobación.

**Métodos:**
- `UsuarioOperativo.solicitarAprobacion()`: se le añade el parámetro de tipo `Comando`.
- `Aprobacion` incorpora el atributo `comando`.
- `Aprobacion.aprobar()`: ejecuta el comando con `comando.ejecutar()`.
- `Aprobacion.rechazar()`: descarta el comando.
