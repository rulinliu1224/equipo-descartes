// Patrón Proxy: toda operación pasa por aquí antes de ejecutarse, aunque no venga de la interfaz (NFR11).
// El proxy tiene la misma interfaz que el servicio real, comprueba permisos y delega.
import { ErrorPermiso } from '../../comun/errores.js';

// Sujeto. Una operación es { nombre, permiso, ejecutar(), solicitanteId?, mensajeDenegado? }
export class ServicioOperaciones {
  ejecutar(usuario, operacion) { throw new Error('Sin implementar'); }
}

export class ServicioOperacionesReal extends ServicioOperaciones {
  ejecutar(usuario, operacion) { return operacion.ejecutar(); }
}

export class ProxyControlAcceso extends ServicioOperaciones {
  #real;

  constructor(real = new ServicioOperacionesReal()) {
    super();
    this.#real = real;
  }

  verificarPermiso(usuario, operacion) {
    if (operacion.permiso && !usuario.tienePermiso(operacion.permiso)) {
      throw new ErrorPermiso(operacion.mensajeDenegado ?? 'No tienes permiso para hacer esto');
    }
    // nadie aprueba su propia solicitud
    if (operacion.solicitanteId && operacion.solicitanteId === usuario.id) {
      throw new ErrorPermiso('Debe resolverla otro administrador');
    }
  }

  ejecutar(usuario, operacion) {
    this.verificarPermiso(usuario, operacion);
    return this.#real.ejecutar(usuario, operacion);
  }
}
