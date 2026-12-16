// Patrón Adapter: el sistema usa PasarelaPago y solo StripeAdapter conoce la API de Stripe (NFR19).
// StripeAPI simula el servicio externo: no hay red, siempre responde bien.
class StripeAPI {
  crearPaymentLink(referencia) {
    const sello = [...referencia].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 36 ** 4, 7).toString(36).padStart(4, '0');
    return { url: `https://pago.turbineh.com/f/${sello}` };
  }

  cancelSubscription(clienteId) { return { cliente: clienteId, status: 'canceled' }; }

  verificarFirma(evento) { return Boolean(evento?.referencia); }
}

// Objetivo: lo que el sistema necesita de una pasarela de pago
export class PasarelaPago {
  crearEnlacePago(factura) { throw new Error('Sin implementar'); }
  cancelarSuscripcion(clienteId) { throw new Error('Sin implementar'); }
  validarEvento(evento) { throw new Error('Sin implementar'); }
}

export class StripeAdapter extends PasarelaPago {
  #api = new StripeAPI();

  crearEnlacePago(factura) { return this.#api.crearPaymentLink(factura.numero).url; }
  cancelarSuscripcion(clienteId) { return this.#api.cancelSubscription(clienteId).status === 'canceled'; }
  validarEvento(evento) { return this.#api.verificarFirma(evento); }
}

export const pasarelaPago = new StripeAdapter();
