// Comprobante de un pago registrado sobre una factura (en Stripe o a mano).
import { idAleatorio } from '../../comun/numeros.js';
import { pasarelaPago } from '../externos/pasarela-pago.js';

export class ComprobantePago {
  constructor({ importe, fecha, medio, referencia = '' }) {
    Object.assign(this, { idPago: idAleatorio(), importe, fecha, medio, referencia });
  }

  validar() {
    // un pago con referencia viene de la pasarela: hay que comprobar que el aviso es auténtico
    const autentico = !this.referencia || pasarelaPago.validarEvento({ referencia: this.referencia });
    return this.importe > 0 && Boolean(this.fecha) && autentico;
  }

  registrarPagoManual(factura) { factura.registrarPago(this); }
}
