// ICliente: lo que el componente Clientes y suscripciones ofrece a los demás.
// Los otros componentes solo importan este archivo, nunca los de dentro.
export { Cliente, ContactoCliente } from './cliente.js';
export { Suscripcion } from './suscripcion.js';
export { Plan } from './plan.js';
export { comandoCambioDePlan, comandoDescuento, registrarComandosDeSuscripcion } from './comandos.js';
