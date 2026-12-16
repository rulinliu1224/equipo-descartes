// Patrón Strategy: cada forma de calcular el impuesto es una clase. Un país nuevo es una clase nueva.
import { redondear } from '../../comun/numeros.js';

export class EstrategiaImpuesto {
  constructor(porcentaje) { this.porcentaje = porcentaje; }
  calcular(base) { return redondear(base * this.porcentaje / 100); }
}

export class ImpuestoEspana extends EstrategiaImpuesto {}                       // IVA configurado

export class ImpuestoUE extends EstrategiaImpuesto {                            // empresa de la UE: inversión del sujeto pasivo
  constructor() { super(0); }
}

export class ImpuestoExento extends EstrategiaImpuesto {                        // fuera de la UE
  constructor() { super(0); }
}

const UE = ['PT', 'FR', 'DE', 'IT', 'NL', 'BE', 'IE', 'AT', 'LU', 'PL'];

// iva: el porcentaje de IVA que aplica España (el de la factura, o el configurado si es un borrador)
export function estrategiaPara(pais, iva) {
  if (pais === 'ES') return new ImpuestoEspana(iva);
  return UE.includes(pais) ? new ImpuestoUE() : new ImpuestoExento();
}
