const PersistenciaJSON = require('./PersistenciaJSON');

class NotificacionPersistencia extends PersistenciaJSON {
  constructor(datosIniciales = [], nombreArchivo = 'notificaciones.json') {
    super(nombreArchivo, datosIniciales);
  }

  buscarPorUsuario(usuario) {
    const usuarioNormalizado = this._normalizarUsuario(usuario);
    if (!usuarioNormalizado) return [];
    return this.obtenerTodos()
      .filter(n => this._normalizarUsuario(n.usuarioDestino) === usuarioNormalizado)
      .sort((a, b) => String(b.fechaCreacion || '').localeCompare(String(a.fechaCreacion || '')));
  }

  crear({ usuarioDestino, tipo, mensaje, idIntercambio = null }) {
    const destino = this._normalizarUsuario(usuarioDestino);
    if (!destino || !mensaje || !String(mensaje).trim()) {
      return null;
    }

    return this.guardar({
      id: `noti_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
      usuarioDestino: destino,
      tipo: String(tipo || 'intercambio'),
      mensaje: String(mensaje).trim(),
      idIntercambio: idIntercambio ? String(idIntercambio) : null,
      leida: false,
      fechaCreacion: new Date().toISOString()
    });
  }

  marcarLeida(id, usuario) {
    const usuarioNormalizado = this._normalizarUsuario(usuario);
    const notificacion = this.buscarPorId(id);
    if (!notificacion || this._normalizarUsuario(notificacion.usuarioDestino) !== usuarioNormalizado) {
      return null;
    }
    return this.guardar({ ...notificacion, leida: true });
  }

  marcarTodasLeidas(usuario) {
    const usuarioNormalizado = this._normalizarUsuario(usuario);
    if (!usuarioNormalizado) return 0;
    let actualizadas = 0;
    for (const notificacion of this.buscarPorUsuario(usuarioNormalizado)) {
      if (!notificacion.leida) {
        this.guardar({ ...notificacion, leida: true });
        actualizadas += 1;
      }
    }
    return actualizadas;
  }

  _normalizarUsuario(usuario) {
    return typeof usuario === 'string' ? usuario.trim().toLowerCase() : '';
  }
}

module.exports = NotificacionPersistencia;
