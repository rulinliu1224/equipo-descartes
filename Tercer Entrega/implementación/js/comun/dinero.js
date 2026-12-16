// Formato de dinero en la moneda configurada. ConfiguracionSistema la fija al arrancar y al cambiarla.
let conDecimales, sinDecimales;

export function usarMoneda(moneda) {
  const formato = decimales => new Intl.NumberFormat('es-ES', {
    style: 'currency', currency: moneda, useGrouping: 'always', maximumFractionDigits: decimales,
  });
  conDecimales = formato(2);
  sinDecimales = formato(0);
}

export const dinero = n => conDecimales.format(n);
export const dineroCorto = n => sinDecimales.format(Math.round(n));
