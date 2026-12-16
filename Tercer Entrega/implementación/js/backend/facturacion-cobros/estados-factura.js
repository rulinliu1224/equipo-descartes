// Patrón State: cada estado de la factura es una clase que dice qué acciones permite y a qué estado pasa.
// El estado "En mora" no se guarda al vencer: se deduce de la fecha al leer la factura (ver Factura.estado).
import { ErrorDominio } from '../../comun/errores.js';

class EstadoFactura {
  // emitida: ya tiene número oficial; conDeuda: cuenta en lo que debe el cliente
  constructor(clave, { emitida = true, conDeuda = true } = {}) { Object.assign(this, { clave, emitida, conDeuda }); }

  emitir(f) { throw new ErrorDominio('La factura ya está emitida'); }
  rechazarEmision(f) { throw new ErrorDominio('La factura no está pendiente de aprobación'); }
  registrarPago(f, comprobante) { throw new ErrorDominio('La factura no admite pagos en este estado'); }
  marcarEnMora(f) { throw new ErrorDominio('Solo una factura pendiente de pago puede pasar a mora'); }
  pausarRecordatorios(f, fechaRevision) { throw new ErrorDominio('Solo se pueden pausar los recordatorios de una factura pendiente o en mora'); }
  reanudarRecordatorios(f) { throw new ErrorDominio('Los recordatorios de esta factura no están pausados'); }
}

class EstadoBorrador extends EstadoFactura {
  constructor() { super('borrador', { emitida: false, conDeuda: false }); }

  emitir(f) { return f.necesitaAprobacion() ? f.enviarAAprobacion() : f.emitirDefinitivamente(); }
  registrarPago() { throw new ErrorDominio('La factura todavía no se ha emitido'); }
}

class EstadoPendienteAprobacion extends EstadoFactura {
  constructor() { super('aprobacion', { emitida: false, conDeuda: false }); }

  emitir(f) { return f.emitirDefinitivamente(); }     // la aprobación libera la emisión
  rechazarEmision(f) { f.volverABorrador(); }
  registrarPago() { throw new ErrorDominio('La factura todavía no se ha emitido'); }
}

class EstadoPendientePago extends EstadoFactura {
  constructor(clave = 'pendiente') { super(clave); }

  registrarPago(f, comprobante) { f.aplicarPago(comprobante); }
  marcarEnMora(f) { f.cambiarEstado(ESTADOS.mora, `La factura ${f.registro.num} pasa a estado En mora`); }
  pausarRecordatorios(f, fechaRevision) { f.iniciarDisputa(fechaRevision); }
}

class EstadoParcial extends EstadoPendientePago {
  constructor() { super('parcial'); }
}

class EstadoMora extends EstadoPendientePago {
  constructor() { super('mora'); }

  // al leerla una factura vencida ya se ve en mora; aquí se deja guardado
  marcarEnMora(f) {
    if (f.registro.estado !== 'mora') f.cambiarEstado(ESTADOS.mora, `La factura ${f.registro.num} pasa a estado En mora`);
  }
}

class EstadoEnDisputa extends EstadoFactura {
  constructor() { super('disputa'); }

  registrarPago(f, comprobante) { f.aplicarPago(comprobante); }
  reanudarRecordatorios(f) { f.reanudarTrasDisputa(); }
}

class EstadoPagada extends EstadoFactura {
  constructor() { super('cobrada', { conDeuda: false }); }

  registrarPago() { throw new ErrorDominio('La factura ya está cobrada'); }
}

export const ESTADOS = {
  borrador: new EstadoBorrador(),
  aprobacion: new EstadoPendienteAprobacion(),
  pendiente: new EstadoPendientePago(),
  parcial: new EstadoParcial(),
  mora: new EstadoMora(),
  disputa: new EstadoEnDisputa(),
  cobrada: new EstadoPagada(),
};
