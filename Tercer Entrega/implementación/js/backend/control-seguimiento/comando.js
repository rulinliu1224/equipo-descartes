// Patrón Command: una operación que necesita aprobación se guarda como objeto y se ejecuta más tarde, si se aprueba.
// Los comandos concretos los define el componente dueño del receptor (facturación, suscripciones) y se registran aquí.
export class Comando {
  // tipo, clienteId, detalle y payload son lo que se guarda en la aprobación para reconstruir el comando
  constructor({ tipo, clienteId, detalle, payload, cantidad }) {
    Object.assign(this, { tipo, clienteId, detalle, payload, cantidad });
  }

  ejecutar() { throw new Error('Sin implementar'); }

  descartar() {}  // qué hacer si se rechaza
}

const fabricas = new Map();

export const registroComandos = {
  registrar(tipo, fabrica) { fabricas.set(tipo, fabrica); },
  crear({ tipo, payload, clienteId, detalle }) { return fabricas.get(tipo)({ payload, clienteId, detalle }); },
};
