# Prototipo de facturación TurbineH

## Cómo abrirlo

La aplicación lee sus datos de `datos.json`, así que hay que abrirla desde un servidor
(haciendo doble clic en `index.html` no funciona). Desde esta carpeta:

```
npx serve .
```

y abrir la dirección que muestra. Cuentas de demostración: en la pantalla de acceso (contraseña `demo1234`).

## Arquitectura

El código sigue el diagrama de componentes de la entrega: la interfaz solo habla con una
API REST, y la API solo con los componentes del backend, que comparten la base de datos.

```
Interfaz de usuario  ->  API REST  ->  Backend (componentes)  ->  Base de datos
js/interfaz              js/api        js/backend                 js/comun/base-datos.js
```

Todo corre en el navegador: la "API" es una tabla de rutas (`GET /clientes/:id`, `POST /facturas`…)
que se llama de forma síncrona, autentica, comprueba permisos, traduce los errores a códigos HTTP
(401, 403, 404, 422) y guarda tras cada operación que modifica datos.

| Carpeta | Contenido |
| --- | --- |
| `js/interfaz/` | Pantallas (`vistas/`), piezas comunes (`componentes.js`) y arranque (`app.js`). No importa nada del backend. |
| `js/api/` | Rutas por componente (`rutas-*.js`), sesión, permisos y DTOs. |
| `js/backend/clientes-suscripciones/` | Componente Clientes y Suscripciones (interfaz `ICliente`): Cliente, Plan, Suscripcion. |
| `js/backend/facturacion-cobros/` | Facturación y Cobros (`ICobros`): Factura, estados, impuestos, recordatorios, facturas recurrentes. |
| `js/backend/control-seguimiento/` | Control y Seguimiento (`IControl`): Historial, Aprobacion, Incidencia, Informe, estado del sistema. |
| `js/backend/usuarios-permisos/` | Usuarios y Permisos: roles, sesión y `ProxyControlAcceso`. |
| `js/backend/tareas-programadas.js` | Tareas programadas: solo usa `ICliente` e `ICobros`. |
| `js/backend/externos/` | Adaptadores de servicios externos: pasarela de pago (Stripe) y notificaciones. |
| `js/backend/sistema.js` | Raíz de composición: conecta los componentes entre sí. |
| `js/comun/` | Utilidades compartidas: fechas, dinero, errores, contexto, configuración del sistema. |

Un componente solo importa a otro a través de su `index.js` (su interfaz pública).

## Patrones de diseño

| Patrón | Dónde |
| --- | --- |
| Factory Method | `externos/notificaciones.js` (creación de notificadores por canal) |
| Adapter | `externos/pasarela-pago.js` (Stripe) y notificadores |
| Singleton | `comun/configuracion-sistema.js` |
| Strategy | `facturacion-cobros/estrategias-impuesto.js` |
| State | `facturacion-cobros/estados-factura.js` e `Incidencia` |
| Observer | `comun/sujeto-observable.js`: Historial y Cliente observan a Factura |
| Command | `control-seguimiento/comando.js`; `Aprobacion` es el invocador |
| Proxy | `usuarios-permisos/proxy-control-acceso.js` (permisos y bloqueo de autoaprobación) |

## Otros archivos

| Archivo | Contenido |
| --- | --- |
| `datos.json` | Todos los datos (usuarios, clientes, facturas…). La fecha "hoy" está en `hoy`. |
| `index.html` | Acceso y marco de la aplicación |
| `styles.css` | Estilos |
| `iconos.svg` | Iconos |

Los cambios que se hacen en la aplicación se guardan en el navegador. Si se edita
`datos.json`, se vuelve a cargar desde el archivo.
