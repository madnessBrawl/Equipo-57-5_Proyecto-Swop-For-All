const PersistenciaJSON = require('./PersistenciaJSON');

class NotificacionPersistencia extends PersistenciaJSON {
  constructor(datosIniciales = [], nombreArchivo = 'notificaciones.json') {
    super(nombreArchivo, datosIniciales);
  }

  buscarPorUsuario(usuario) {
    const usuarioNormalizado = this._normalizarUsuario(usuario);
    if (!usuarioNormalizado) return [];
    return this.obtenerTodos()
      .filter(n =>
        this._normalizarUsuario(n.usuarioDestino) === usuarioNormalizado &&
        n.tipo !== 'match_intercambio_descartado'
      )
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

  guardarMatch({ usuarioDestino, idMatch, mensaje, datos }) {
    const destino = this._normalizarUsuario(usuarioDestino);
    if (!destino || !idMatch || !mensaje || !String(mensaje).trim()) {
      throw new Error('Los datos de la notificación de match no son válidos.');
    }

    const notificaciones = this.obtenerTodos();
    const descartado = notificaciones.some(notificacion =>
      notificacion.tipo === 'match_intercambio_descartado' &&
      this._normalizarUsuario(notificacion.usuarioDestino) === destino &&
      notificacion.idMatch === idMatch
    );
    if (descartado) return null;

    const existente = notificaciones.find(notificacion =>
      notificacion.tipo === 'match_intercambio' && notificacion.idMatch === idMatch
      && this._normalizarUsuario(notificacion.usuarioDestino) === destino
    );
    if (existente) {
      return this.guardar({
        ...existente,
        mensaje: String(mensaje).trim(),
        datos
      });
    }

    return this.guardar({
      id: `noti_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
      usuarioDestino: destino,
      tipo: 'match_intercambio',
      mensaje: String(mensaje).trim(),
      idIntercambio: null,
      idMatch: String(idMatch),
      datos,
      leida: false,
      fechaCreacion: new Date().toISOString()
    });
  }

  eliminarMatch(idMatch) {
    if (!idMatch) return 0;
    const actuales = this.obtenerTodos();
    const restantes = actuales.filter(notificacion =>
      !(notificacion.tipo === 'match_intercambio' && notificacion.idMatch === idMatch)
    );
    const eliminadas = actuales.length - restantes.length;
    if (eliminadas > 0) this._escribirArchivo(restantes);
    return eliminadas;
  }

  eliminarMatchesExcepto(idMatchesValidos) {
    const validos = idMatchesValidos instanceof Set ? idMatchesValidos : new Set();
    const actuales = this.obtenerTodos();
    const restantes = actuales.filter(notificacion =>
      (notificacion.tipo !== 'match_intercambio' &&
        notificacion.tipo !== 'match_intercambio_descartado') ||
      validos.has(notificacion.idMatch)
    );
    const eliminadas = actuales.length - restantes.length;
    if (eliminadas > 0) this._escribirArchivo(restantes);
    return eliminadas;
  }

  eliminarNotificacion(id, usuario) {
    const usuarioNormalizado = this._normalizarUsuario(usuario);
    const notificacion = this.buscarPorId(id);
    if (!usuarioNormalizado ||
        !notificacion ||
        this._normalizarUsuario(notificacion.usuarioDestino) !== usuarioNormalizado ||
        notificacion.tipo === 'match_intercambio_descartado') {
      return null;
    }

    if (notificacion.tipo === 'match_intercambio' && notificacion.idMatch) {
      this.guardar({
        ...notificacion,
        tipo: 'match_intercambio_descartado',
        mensaje: ''
      });
      return notificacion;
    }

    return this.eliminar(id) ? notificacion : null;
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
