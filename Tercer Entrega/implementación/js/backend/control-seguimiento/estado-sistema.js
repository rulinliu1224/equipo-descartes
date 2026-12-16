// Estado del sistema (CU13): salud de los servicios conectados y resultado de los procesos automáticos.
import { baseDatos } from '../../comun/base-datos.js';
import { ahoraISO } from '../../comun/reloj.js';
import { ConfiguracionSistema } from '../../comun/configuracion-sistema.js';
import { ErrorNoEncontrado } from '../../comun/errores.js';
import { historial } from './historial.js';

const resultadoDe = proceso => {
  const sinResolver = proceso.detalle.filter(d => !d.resuelto);
  return sinResolver.some(d => d.nivel === 'error') ? 'error' : sinResolver.length ? 'aviso' : 'ok';
};

export class EstadoSistema {
  consultar() {
    const { servicios, procesos, comprobado } = baseDatos.db.sistema;
    return {
      servicios, comprobado,
      procesos: procesos.map(p => ({
        ...p,
        resultado: resultadoDe(p),
        sinResolver: p.detalle.filter(d => !d.resuelto).length,
        // la hora de facturación es configurable
        programa: p.id === 'p1' ? `Día 1 de cada mes · ${ConfiguracionSistema.getInstance().horaFacturacion}` : p.programa,
      })),
    };
  }

  serviciosFallando() { return baseDatos.db.sistema.servicios.filter(s => s.estado !== 'operativo'); }

  comprobar() {
    const { sistema } = baseDatos.db;
    sistema.comprobado = ahoraISO();
    sistema.servicios.forEach(s => s.ultima = sistema.comprobado);
    historial.registrar('Comprobó el estado del sistema', null, { tipo: 'datos' });
    return { operativos: sistema.servicios.filter(s => s.estado === 'operativo').length, total: sistema.servicios.length };
  }

  // deja constancia de la última ejecución de un proceso automático
  registrarEjecucion(procesoId, resumen) {
    const proceso = baseDatos.db.sistema.procesos.find(p => p.id === procesoId);
    Object.assign(proceso, { ultima: ahoraISO(), duracion: '2 s', resumen });
  }

  resolverIncidencia(procesoId, detalleId) {
    const proceso = baseDatos.db.sistema.procesos.find(p => p.id === procesoId);
    const detalle = proceso?.detalle.find(d => d.id === detalleId);
    if (!detalle) throw new ErrorNoEncontrado('La incidencia del proceso no existe');
    detalle.resuelto = true;
    historial.registrar(`Incidencia del proceso «${proceso.nombre}» marcada como resuelta`, detalle.clienteId, { tipo: 'datos' });
  }
}

export const estadoSistema = new EstadoSistema();
