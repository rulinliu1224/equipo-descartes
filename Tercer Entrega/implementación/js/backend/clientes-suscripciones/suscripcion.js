// Suscripción de un cliente. Su estado (activo, en pausa, baja) es el del cliente.
import { fecha } from '../../comun/fechas.js';
import { ErrorDominio } from '../../comun/errores.js';
import { pasarelaPago } from '../externos/pasarela-pago.js';
import { historial } from '../control-seguimiento/index.js';

export class Suscripcion {
  // cliente: el registro del cliente; la suscripción es su campo sub
  constructor(cliente) {
    this.cliente = cliente;
    this.sub = cliente.sub;
  }

  pausar(desde, hasta, motivo = '') {
    if (hasta <= desde) throw new ErrorDominio('La fecha final debe ser posterior a la inicial');
    this.cliente.estado = 'pausa';
    Object.assign(this.sub, { pausaDesde: desde, pausaHasta: hasta });
    historial.registrar(`Pausó la suscripción (${fecha(desde)} → ${fecha(hasta)})${motivo ? ': ' + motivo : ''}`, this.cliente.id);
  }

  reanudar() {
    this.cliente.estado = 'activo';
    this.sub.pausaDesde = this.sub.pausaHasta = null;
    historial.registrar('Reanudó la suscripción', this.cliente.id);
  }

  // Cancela la recurrencia en la pasarela. conDeuda: el cliente queda en "Baja con deuda" y el recobro sigue.
  cancelar({ fechaBaja, motivo = '', conDeuda }) {
    pasarelaPago.cancelarSuscripcion(this.cliente.id);
    this.cliente.estado = conDeuda ? 'baja_deuda' : 'baja';
    Object.assign(this.sub, { bajaFecha: fechaBaja, pausaDesde: null, pausaHasta: null });
    historial.registrar(`Tramitó la baja de la recurrencia${conDeuda ? ' (con deuda pendiente)' : ''}${motivo ? ': ' + motivo : ''}`, this.cliente.id);
  }

  cambiarPlan(plan, tarifa) { Object.assign(this.sub, { plan, tarifa }); }

  aplicarDescuento(pct, meses) { this.sub.descuento = { pct, meses }; }
}
