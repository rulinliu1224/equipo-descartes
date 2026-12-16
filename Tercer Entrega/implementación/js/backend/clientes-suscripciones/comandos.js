// Comandos concretos del patrón Command cuyo receptor es la suscripción de un cliente.
import { Comando, registroComandos } from '../control-seguimiento/index.js';
import { Cliente } from './cliente.js';

export class CambiarPlanComando extends Comando {
  constructor({ clienteId, detalle, payload }) { super({ tipo: 'tarifa', clienteId, detalle, payload }); }

  ejecutar() { Cliente.buscar(this.clienteId).suscripcion.cambiarPlan(this.payload.plan, this.payload.tarifa); }
}

export class AplicarDescuentoComando extends Comando {
  constructor({ clienteId, detalle, payload }) { super({ tipo: 'descuento', clienteId, detalle, payload }); }

  ejecutar() { Cliente.buscar(this.clienteId).suscripcion.aplicarDescuento(this.payload.pct, this.payload.meses); }
}

export function registrarComandosDeSuscripcion() {
  registroComandos.registrar('tarifa', datos => new CambiarPlanComando(datos));
  registroComandos.registrar('descuento', datos => new AplicarDescuentoComando(datos));
}

export function comandoCambioDePlan(cliente, plan, tarifa) {
  return new CambiarPlanComando({ clienteId: cliente.id, ...cliente.validarCambioDePlan(plan, tarifa) });
}

export function comandoDescuento(cliente, pct, meses) {
  return new AplicarDescuentoComando({ clienteId: cliente.id, ...cliente.validarDescuento(pct, meses) });
}
