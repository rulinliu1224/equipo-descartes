// Raíz de composición: el único archivo que conoce a todos los componentes.
// Conecta las dependencias que los componentes no pueden importar entre sí (ver LEEME.md).
import { ConfiguracionSistema } from '../comun/configuracion-sistema.js';
import { Cliente, registrarComandosDeSuscripcion } from './clientes-suscripciones/index.js';
import { Factura, registrarComandosDeFacturacion } from './facturacion-cobros/index.js';
import { UsuarioOperativo } from './usuarios-permisos/index.js';

export function conectarComponentes() {
  registrarComandosDeSuscripcion();
  registrarComandosDeFacturacion();
  Cliente.conectarFacturas(Factura.deCliente);   // la deuda de un cliente se calcula con sus facturas
  UsuarioOperativo.conectarFacturacion(Factura); // generar facturas es una operación de usuario
  ConfiguracionSistema.getInstance().aplicarMoneda();
}
