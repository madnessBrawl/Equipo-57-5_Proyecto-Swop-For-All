/*
  Archivo: ComunidadPersistencia.js (BACKEND: back/Persistencia/)
  Clase: ComunidadPersistencia
  Función: Gestiona la persistencia física de comunidades en back/Persistencia/comunidades.json
           incluyendo membresías, límite de 20 miembros, roles y chat general.
*/

const PersistenciaJSON = require('./PersistenciaJSON');

class ComunidadPersistencia extends PersistenciaJSON {
  constructor(nombreArchivo = 'comunidades.json') {
    super(nombreArchivo, []);
  }

  buscarPorNombre(nombre) {
    if (!nombre) return null;
    const n = String(nombre).trim().toLowerCase();
    const todas = this.obtenerTodos();
    return todas.find(c => c.nombre && c.nombre.toLowerCase() === n) || null;
  }

  buscarPorCreador(usuario) {
    if (!usuario) return [];
    const u = String(usuario).trim().toLowerCase();
    return this.buscarPorPredicado(c => c.creador && c.creador.toLowerCase() === u);
  }

  buscarPorMiembro(usuario) {
    if (!usuario) return [];
    const u = String(usuario).trim().toLowerCase();
    return this.buscarPorPredicado(c =>
      Array.isArray(c.miembros) && c.miembros.some(m => String(m).toLowerCase() === u)
    );
  }

  // Unir a un nuevo lector a la comunidad
  unirMiembro(idComunidad, usuario) {
    if (!usuario) {
      throw new Error('Usuario inválido.');
    }

    const comunidad = this.buscarPorId(idComunidad);
    if (!comunidad) {
      throw new Error('La comunidad no existe.');
    }

    if (!Array.isArray(comunidad.miembros)) {
      comunidad.miembros = [comunidad.creador];
    }

    const u = String(usuario).trim();

    // Validar si ya es miembro
    if (comunidad.miembros.includes(u)) {
      return { yaEsMiembro: true, comunidad };
    }

    // Condición del límite de 20 miembros
    const limite = comunidad.maxMiembros || 20;
    if (comunidad.miembros.length >= limite) {
      throw new Error('Comunidad llena');
    }

    comunidad.miembros.push(u);
    this.guardar(comunidad);

    return { yaEsMiembro: false, comunidad };
  }

  // Agregar mensaje al chat de la comunidad
  agregarMensaje(idComunidad, emisor, texto) {
    const comunidad = this.buscarPorId(idComunidad);
    if (!comunidad) {
      throw new Error('Comunidad no encontrada');
    }

    if (!Array.isArray(comunidad.mensajes)) {
      comunidad.mensajes = [];
    }

    const nuevoMensaje = {
      emisor: String(emisor || 'Anónimo').trim(),
      texto: String(texto || '').trim(),
      fecha: new Date().toISOString()
    };

    comunidad.mensajes.push(nuevoMensaje);
    this.guardar(comunidad);
    return nuevoMensaje;
  }

  esAdminComunidad(comunidad, usuario) {
    if (!comunidad || !usuario) return false;
    const u = String(usuario).trim().toLowerCase();
    if (comunidad.creador && String(comunidad.creador).trim().toLowerCase() === u) {
      return true;
    }
    return Array.isArray(comunidad.administradores) &&
      comunidad.administradores.some(a => String(a).trim().toLowerCase() === u);
  }

  // Eliminar comunidad (por el creador/admin de la comunidad o por el administrador de la página)
  eliminarComunidad(idComunidad, usuarioSolicitante, esAdminPagina = false) {
    const comunidad = this.buscarPorId(idComunidad);
    if (!comunidad) {
      throw new Error('Comunidad no encontrada.');
    }

    if (!esAdminPagina && !this.esAdminComunidad(comunidad, usuarioSolicitante)) {
      throw new Error('No puede hacer la acción, solo para el creador de la comunidad');
    }

    const miembrosExpulsados = Array.isArray(comunidad.miembros) ? [...comunidad.miembros] : [];
    comunidad.miembros = [];
    this.eliminar(idComunidad);

    return {
      exito: true,
      comunidadEliminada: comunidad,
      miembrosExpulsados
    };
  }

  // Eliminación masiva por el administrador de la página
  eliminarComunidadesPorAdmin(idsComunidades) {
    if (!Array.isArray(idsComunidades) || idsComunidades.length === 0) {
      throw new Error('Debe seleccionar al menos una comunidad para eliminar.');
    }

    const idsSet = new Set(idsComunidades.map(id => String(id)));
    const todos = this._leerArchivo();
    const eliminadas = todos.filter(c => idsSet.has(String(c.id)));
    const restantes = todos.filter(c => !idsSet.has(String(c.id)));

    this._escribirArchivo(restantes);
    return {
      exito: true,
      eliminadas
    };
  }

  // Eliminar uno o más miembros de la comunidad (solo admin/creador)
  eliminarMiembros(idComunidad, miembrosAEliminar, usuarioSolicitante) {
    const comunidad = this.buscarPorId(idComunidad);
    if (!comunidad) {
      throw new Error('Comunidad no encontrada.');
    }

    if (!this.esAdminComunidad(comunidad, usuarioSolicitante)) {
      throw new Error('Acción no permitida, solo el admin puede añadir/eliminar');
    }

    const miembrosActuales = Array.isArray(comunidad.miembros) ? comunidad.miembros : [];
    const creadorNorm = String(comunidad.creador || '').trim().toLowerCase();
    const miembrosSinAdmin = miembrosActuales.filter(m => String(m).trim().toLowerCase() !== creadorNorm);

    if (miembrosSinAdmin.length === 0) {
      throw new Error('No hay miembros dentro de la comunidad');
    }

    if (!Array.isArray(miembrosAEliminar) || miembrosAEliminar.length === 0) {
      throw new Error('Debe seleccionar al menos un miembro para eliminar.');
    }

    const aEliminarSet = new Set(miembrosAEliminar.map(m => String(m).trim().toLowerCase()));
    comunidad.miembros = miembrosActuales.filter(m => {
      const mNorm = String(m).trim().toLowerCase();
      if (mNorm === creadorNorm) return true; // El creador permanece
      return !aEliminarSet.has(mNorm);
    });

    this.guardar(comunidad);
    return comunidad;
  }

  // Abandonar comunidad (solo miembros, no el admin/creador)
  abandonarComunidad(idComunidad, usuarioSolicitante) {
    if (!usuarioSolicitante) {
      throw new Error('Usuario inválido.');
    }

    const comunidad = this.buscarPorId(idComunidad);
    if (!comunidad) {
      throw new Error('Comunidad no encontrada.');
    }

    if (this.esAdminComunidad(comunidad, usuarioSolicitante)) {
      throw new Error('Solo los miembros pueden abandonar la comunidad; como creador debes eliminarla.');
    }

    const uNorm = String(usuarioSolicitante).trim().toLowerCase();
    const miembrosActuales = Array.isArray(comunidad.miembros) ? comunidad.miembros : [];
    comunidad.miembros = miembrosActuales.filter(m => String(m).trim().toLowerCase() !== uNorm);
    this.guardar(comunidad);

    return {
      exito: true,
      mensaje: 'Saliste existosamente de la comunidad',
      comunidad
    };
  }

  // Saca automáticamente de la comunidad a perfiles que ya no existen en el sistema
  limpiarMiembrosInexistentes(usuariosValidos) {
    if (!Array.isArray(usuariosValidos)) return 0;
    const validosSet = new Set(usuariosValidos.map(u => String(u).trim().toLowerCase()));
    const todas = this._leerArchivo();
    let cambios = 0;

    const actualizadas = todas.map(c => {
      if (!Array.isArray(c.miembros)) return c;
      const filtrados = c.miembros.filter(m => validosSet.has(String(m).trim().toLowerCase()));
      if (filtrados.length !== c.miembros.length) {
        cambios++;
        return { ...c, miembros: filtrados };
      }
      return c;
    });

    if (cambios > 0) {
      this._escribirArchivo(actualizadas);
    }
    return cambios;
  }
}

module.exports = ComunidadPersistencia;
