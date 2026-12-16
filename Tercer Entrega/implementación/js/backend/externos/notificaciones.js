// Patrones Factory Method y Adapter. Cada canal tiene su creador, que decide qué notificador usar;
// el notificador adapta la llamada a la API del servicio (simulada: siempre entrega).
class EmailAPI {
  enviar({ para, asunto, cuerpo }) { return { entregado: Boolean(para) }; }
}

class WhatsAppAPI {
  enviarMensaje({ telefono, texto }) { return { entregado: Boolean(telefono) }; }
}

// Producto
export class Notificador {
  enviar(destino, mensaje) { throw new Error('Sin implementar'); }
}

export class NotificadorEmail extends Notificador {
  #api = new EmailAPI();
  enviar(destino, { asunto = '', cuerpo }) { return this.#api.enviar({ para: destino, asunto, cuerpo }).entregado; }
}

export class NotificadorWhatsApp extends Notificador {
  #api = new WhatsAppAPI();
  enviar(destino, { cuerpo }) { return this.#api.enviarMensaje({ telefono: destino, texto: cuerpo }).entregado; }
}

// Creador
export class CreadorNotificador {
  crearNotificador() { throw new Error('Sin implementar'); }  // factory method

  notificar(destino, mensaje) { return this.crearNotificador().enviar(destino, mensaje); }

  static paraCanal(canal) { return CREADORES[canal]; }
}

class CreadorEmail extends CreadorNotificador {
  crearNotificador() { return new NotificadorEmail(); }
}

class CreadorWhatsApp extends CreadorNotificador {
  crearNotificador() { return new NotificadorWhatsApp(); }
}

// Un canal nuevo (SMS) es un creador y un notificador más, sin tocar nada de lo anterior
const CREADORES = { email: new CreadorEmail(), whatsapp: new CreadorWhatsApp() };
