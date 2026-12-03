# Patrones de diseño utilizados

En base al diagrama de clases:

* **Factura (Builder):** Para esta clase tenemos muchos atributos, y tener un constructor para cada combinación de estos es muy costoso y poco eficiente. Para solucionarlo, podríamos utilizar el patrón Builder, que separa la construcción de un objeto, permitiendo crear distintas variantes paso a paso.
  * **Implementación:** Hemos añadido `FacturaBuilder` con los atributos obligatorios en el constructor y métodos encadenables para los opcionales (`conImpuestos`, `conEstadoFactura`, `conFechaRevision`) más `build()`, usado por `UsuarioOperativo` y `FacturaRecurrente`.

* **FacturaRecurrente y Cliente (Strategy):** En estas clases tenemos que hacer cálculos para varios de los métodos que las componen. Como estos cálculos pueden variar según el caso, utilizar el patrón Strategy vendría bien para encapsularlos y hacerlos intercambiables.
  * **Implementación:** Hemos creado `EstrategiaCalculoDeuda` (`DeudaSoloVencidas`, `DeudaTotalPendiente`, `DeudaConMora`) asociada a `Cliente`, y `EstrategiaProrrateo` (`ProrrateoPorDias`, `ProrrateoSinAjuste`) asociada a `FacturaRecurrente`.

* **Módulo de control y seguimiento (Facade):** Podríamos proporcionar una interfaz unificada a un conjunto de elementos, como en este caso los módulos de control y seguimiento desde usuario. Dado que el flujo de usuario toca varios módulos, conviene dar un punto de entrada limpio mediante el patrón Facade.
  * **Implementación:** Hemos creado `FacadeControlYSeguimiento` como punto de entrada desde `UsuarioOperativo`, centralizando las operaciones sobre `Aprobacion`, `Informe`, `Incidencia` e `Historial`.

* **Aprobación y Factura (State):** Tanto Aprobación como Factura tienen un atributo de estado, por lo que viene bien utilizar el patrón State, que permite que un objeto altere su comportamiento cuando cambia su estado interno.
  * **Implementación:** Hemos definido las interfaces `EstadoAprobacion` (`Pendiente`, `EnRevision`, `Aprobada`, `Rechazada`) y `EstadoFactura` (`Borrador`, `ListaParaEmitir`, `EmitidaEnviada`, `VencidaEnMora`, `Pagada`, `Rectificada`), asociadas a sus respectivas clases.

* **Lógica de permisos (Composite):** Podría servir para agrupar permisos por roles o paquetes que, a su vez, contengan otros permisos o grupos de permisos, tratándolos de manera uniforme.
  * **Implementación:** Hemos creado la interfaz `ComponentePermiso` implementada por `Permiso` (hoja) y `PaquetePermisos` (compuesto con `agregar`/`eliminar`), conectando `UsuarioOperativo` y `Administrador` directamente a la interfaz.

* **Historial (Observer):** Para que todas las partes involucradas se enteren de que se ha realizado alguna acción y quede registrada, podríamos utilizar el patrón Observer, donde se define una dependencia 1-M para que, al cambiar un objeto o producirse un evento, se notifique automáticamente a sus dependientes.
  * **Implementación:** Hemos añadido `Observador` (implementado por `Historial`) y `SujetoObservable` (implementado por `Aprobacion`, `Incidencia` y `Factura`) para notificar y registrar eventos automáticamente.

* **Recordatorio (Factory Method):** Cuando vamos a mandar un recordatorio, este cuenta con un método `enviar()` que podrá utilizar distintos medios para el envío (WhatsApp/Email). Para evitar tener una lógica pesada de condicionales (`if`), utilizamos el patrón Factory Method, definiendo una interfaz para crear el objeto encargado del envío y dejando que las subclases decidan qué clase instanciar.
  * **Implementación:** Hemos definido la clase abstracta `CreadorNotificacion` con `crearServicio()` y las subclases `CreadorWhatsApp` y `CreadorEmail`, que instancian el servicio concreto que utiliza `Recordatorio`.

* **Configuración (Singleton):** Teniendo en cuenta que los parámetros del sistema se utilizan o se tienen en cuenta en muchas partes distintas, es conveniente tener una configuración centralizada y global para todo el sistema. Para ello, podríamos utilizar el patrón Singleton.
  * **Implementación:** Hemos creado `ConfiguracionGlobalSistema` con constructor privado, atributo estático `instancia` y método `getInstancia()`, configurada por `Superadministrador` y consultada por `Factura` y `Recordatorio`.

* **Sistemas externos — Pasarelas de pago, sistemas de notificaciones, etc. (Adapter):** Cuando tenemos que integrar aplicaciones externas como Stripe para los pagos o WhatsApp/Email para las notificaciones, conviene utilizar el patrón Adapter para adaptar y utilizar clases de terceros sin acoplar nuestro sistema a ellas.
  * **Implementación:** Hemos creado la interfaz `PasarelaPago` con `StripeAdapter` (conectada a `StripeAPI` y usada por `Factura` y `ComprobantePago`), y `ServicioNotificacion` con `WhatsAppAdapter` y `EmailAdapter` (conectadas a `WhatsAppAPI` y `EmailAPI`, usadas por `Recordatorio`).