// Recordatorio de cobro de una factura. Elige el canal con el Factory Method y, si falla, prueba con el otro.
import { hoy } from '../../comun/reloj.js';
import { fecha } from '../../comun/fechas.js';
import { dinero } from '../../comun/dinero.js';
import { ConfiguracionSistema } from '../../comun/configuracion-sistema.js';
import { CreadorNotificador } from '../externos/notificaciones.js';
import { pasarelaPago } from '../externos/pasarela-pago.js';
import { historial } from '../control-seguimiento/index.js';

const OTRO_CANAL = { email: 'whatsapp', whatsapp: 'email' };

export class Recordatorio {
  intentos = 0;
  estado = 'pendiente';

  constructor(factura, canal = ConfiguracionSistema.getInstance().canalPreferente, tipo = 'cobro') {
    Object.assign(this, { factura, tipo, canal });
  }

  #mensaje() {
    const f = this.factura;
    const plantilla = ConfiguracionSistema.getInstance().plantillasEmail[this.canal === 'email' ? 'recordatorio' : 'whatsapp'];
    const valores = {
      '{cliente}': f.cliente.registro.nombre, '{numero}': f.registro.num, '{importe}': dinero(f.calcularTotal()),
      '{vencimiento}': fecha(f.registro.vence), '{enlace_pago}': pasarelaPago.crearEnlacePago({ numero: f.registro.num }),
    };
    const rellenar = texto => texto.replace(/\{\w+\}/g, variable => valores[variable] ?? variable);
    return { asunto: plantilla.asunto && rellenar(plantilla.asunto), cuerpo: rellenar(plantilla.cuerpo) };
  }

  #destino() {
    const cliente = this.factura.cliente.registro;
    return this.canal === 'email' ? cliente.email : cliente.telefono;
  }

  enviar() {
    this.intentos++;
    const entregado = CreadorNotificador.paraCanal(this.canal).notificar(this.#destino(), this.#mensaje());
    this.estado = entregado ? 'enviado' : 'fallido';
    if (entregado) {
      this.factura.registro.recordatorios.push(hoy());
      historial.registrar(`Envió un recordatorio de cobro de ${this.factura.registro.num}`, this.factura.registro.clienteId);
    }
    return entregado;
  }

  reintentar() {
    this.canal = OTRO_CANAL[this.canal];
    return this.enviar();
  }
}
