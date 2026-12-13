/*
  Archivo: InvitacionComunidadPersistencia.js (BACKEND: back/Persistencia/)
  Clase: InvitacionComunidadPersistencia
  Función: Gestiona la persistencia física de invitaciones a comunidades
           en back/Persistencia/invitaciones-comunidad.json.
*/

const PersistenciaJSON = require('./PersistenciaJSON');

class InvitacionComunidadPersistencia extends PersistenciaJSON {
  constructor(nombreArchivo = 'invitaciones-comunidad.json') {
    super(nombreArchivo, []);
  }

  crearInvitacion({ idComunidad, nombreComunidad, admin, lectorInvitado }) {
    if (!idComunidad || !nombreComunidad || !admin || !lectorInvitado) {
      throw new Error('Datos incompletos para crear la invitación.');
    }

    const lectorNorm = String(lectorInvitado).trim().toLowerCase();
    const pendienteExistente = this.buscarPorPredicado(inv =>
      String(inv.idComunidad) === String(idComunidad) &&
      String(inv.lectorInvitado).trim().toLowerCase() === lectorNorm &&
      inv.estado === 'pendiente'
    );

    if (pendienteExistente.length > 0) {
      return pendienteExistente[0];
    }

    const nueva = {
      id: `inv_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      idComunidad: String(idComunidad),
      nombreComunidad: String(nombreComunidad),
      admin: String(admin).trim(),
      lectorInvitado: String(lectorInvitado).trim(),
      estado: 'pendiente',
      notificadoAdmin: false,
      fecha: new Date().toISOString()
    };

    return this.guardar(nueva);
  }

  obtenerPendientesParaLector(usuario) {
    if (!usuario) return [];
    const u = String(usuario).trim().toLowerCase();
    return this.buscarPorPredicado(inv =>
      inv.estado === 'pendiente' &&
      String(inv.lectorInvitado || '').trim().toLowerCase() === u
    );
  }

  obtenerRespuestasRechazadasParaAdmin(admin) {
    if (!admin) return [];
    const a = String(admin).trim().toLowerCase();
    const todos = this._leerArchivo();
    const rechazadas = [];
    let huboCambio = false;

    const actualizados = todos.map(inv => {
      if (
        inv.estado === 'rechazada' &&
        !inv.notificadoAdmin &&
        String(inv.admin || '').trim().toLowerCase() === a
      ) {
        rechazadas.push({ ...inv });
        huboCambio = true;
        return { ...inv, notificadoAdmin: true };
      }
      return inv;
    });

    if (huboCambio) {
      this._escribirArchivo(actualizados);
    }
    return rechazadas;
  }

  responderInvitacion(idInvitacion, usuario, aceptar) {
    const inv = this.buscarPorId(idInvitacion);
    if (!inv) {
      throw new Error('Invitación no encontrada.');
    }

    if (usuario && String(inv.lectorInvitado).trim().toLowerCase() !== String(usuario).trim().toLowerCase()) {
      throw new Error('No tiene permisos para responder esta invitación.');
    }

    const actualizada = {
      ...inv,
      estado: aceptar ? 'aceptada' : 'rechazada',
      notificadoAdmin: Boolean(aceptar),
      fechaRespuesta: new Date().toISOString()
    };

    return this.guardar(actualizada);
  }

  eliminarPorComunidad(idComunidad) {
    if (!idComunidad) return 0;
    const todos = this._leerArchivo();
    const filtrados = todos.filter(inv => String(inv.idComunidad) !== String(idComunidad));
    const eliminadas = todos.length - filtrados.length;
    if (eliminadas > 0) {
      this._escribirArchivo(filtrados);
    }
    return eliminadas;
  }
}

module.exports = InvitacionComunidadPersistencia;
