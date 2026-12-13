/*
  Archivo: AdministradorPersistencia.js (BACKEND: back/Persistencia/)
  Clase: AdministradorPersistencia
  Función: Gestiona la persistencia exclusiva del perfil de Administrador de la página
           en un archivo separado (administradores.json) para aislarlo de la limpieza
           de datos de lectores, cifrando la contraseña con ncrypt-js (AES-256-CBC).
*/

const PersistenciaJSON = require('./PersistenciaJSON');
const CifradoService = require('../Service/CifradoService');

class AdministradorPersistencia extends PersistenciaJSON {
  constructor(nombreArchivo = 'administradores.json') {
    const semilla = [
      {
        id: 'admin_01',
        usuario: 'administrador01',
        clave: 'MrBadguy005',
        rol: 'administrador',
        nombre: 'Administrador',
        apellido: 'Sistema'
      }
    ];

    super(nombreArchivo, semilla);
    this._cifrado = new CifradoService();
    this._cifrarSemillaEnDisco();
  }

  _cifrarSemillaEnDisco() {
    try {
      const todos = this._leerArchivo();
      let modificado = false;
      const actualizados = todos.map(admin => {
        const nuevo = { ...admin };
        if (admin.clave && !this._cifrado.esCifradoValido(admin.clave)) {
          nuevo.clave = this._cifrado.cifrar(admin.clave);
          modificado = true;
        }
        return nuevo;
      });
      if (modificado) {
        this._escribirArchivo(actualizados);
      }
    } catch (e) {
      console.warn('[AdministradorPersistencia] Advertencia al cifrar semilla:', e.message);
    }
  }

  buscarPorUsuario(nombreUsuario) {
    if (!nombreUsuario) return null;
    const u = String(nombreUsuario).trim().toLowerCase();
    const todos = this._leerArchivo();
    const encontrado = todos.find(a => a.usuario && a.usuario.toLowerCase() === u) || null;
    if (!encontrado) return null;

    const copia = { ...encontrado };
    try {
      if (copia.clave && this._cifrado.esCifradoValido(copia.clave)) {
        copia.clave = this._cifrado.descifrar(copia.clave);
      }
    } catch (e) {
      console.warn('[AdministradorPersistencia] Error al descifrar clave:', e.message);
    }
    return copia;
  }

  verificarCredenciales(nombreUsuario, claveTextoPlano) {
    const admin = this.buscarPorUsuario(nombreUsuario);
    if (!admin) return null;
    if (admin.clave !== String(claveTextoPlano)) return null;
    const { clave, ...perfilSeguro } = admin;
    return { ...perfilSeguro, rol: 'administrador' };
  }

  esAdministrador(nombreUsuario) {
    if (!nombreUsuario) return false;
    const admin = this.buscarPorUsuario(nombreUsuario);
    return Boolean(admin && admin.rol === 'administrador');
  }
}

module.exports = AdministradorPersistencia;
