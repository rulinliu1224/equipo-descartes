// Tareas programadas: los procesos automáticos de facturación.
// Solo usan las interfaces ICliente (quién factura) e ICobros (cómo se factura).
import { hoy, mesActual } from '../comun/reloj.js';
import { diasEntre } from '../comun/fechas.js';
import { ConfiguracionSistema } from '../comun/configuracion-sistema.js';
import { Cliente } from './clientes-suscripciones/index.js';
import { Factura, FacturaRecurrente } from './facturacion-cobros/index.js';

export class TareasProgramadas {
  // CU03: una factura del mes para cada cliente activo que aún no la tenga. Devuelve cuántas ha generado.
  generarFacturasRecurrentes() {
    const periodo = mesActual();
    const pendientes = Cliente.activos().filter(c => !FacturaRecurrente.existe(c.id, periodo));
    return pendientes.length ? FacturaRecurrente.generarMes(pendientes) : 0;
  }

  // CU05: marca las facturas vencidas y envía el recordatorio a las que toca según el calendario
  enviarRecordatorios() {
    const calendario = ConfiguracionSistema.getInstance().diasRecordatorio;
    let enviados = 0;
    for (const factura of Factura.todas()) {
      if (!factura.emitida || ['cobrada', 'disputa'].includes(factura.estado.clave)) continue;
      if (factura.estaVencida()) factura.marcarEnMora();
      const dias = diasEntre(factura.registro.vence, hoy());
      const yaAvisada = factura.registro.recordatorios.includes(hoy());
      if (calendario.includes(dias) && !yaAvisada && factura.enviarRecordatorio()) enviados++;
    }
    return enviados;
  }
}
