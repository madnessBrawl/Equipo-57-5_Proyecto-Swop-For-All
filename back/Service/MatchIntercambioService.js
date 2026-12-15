class MatchIntercambioService {
  constructor({ libroRepository, listaDeseadosPersistencia, notificacionPersistencia, controladorIntercambio }) {
    if (!libroRepository?.persistencia ||
        typeof libroRepository.persistencia.buscarTodos !== 'function' ||
        typeof listaDeseadosPersistencia?.obtenerTodos !== 'function' ||
        typeof notificacionPersistencia?.guardarMatch !== 'function' ||
        typeof controladorIntercambio?.crearOferta !== 'function') {
      throw new Error('Las dependencias para gestionar matches de intercambio no son válidas.');
    }
    this._libroRepository = libroRepository;
    this._listaDeseadosPersistencia = listaDeseadosPersistencia;
    this._notificacionPersistencia = notificacionPersistencia;
    this._controladorIntercambio = controladorIntercambio;
  }

  sincronizarMatches() {
    const matches = this._calcularMatches();
    for (const match of matches.values()) {
      const datos = {
        usuarioA: match.usuarioA,
        usuarioB: match.usuarioB,
        librosUsuarioA: match.librosUsuarioA,
        librosUsuarioB: match.librosUsuarioB
      };
      this._notificacionPersistencia.guardarMatch({
        usuarioDestino: match.usuarioA,
        idMatch: match.idMatch,
        mensaje: this._mensajeMatch(match.usuarioB, match.librosUsuarioA, match.librosUsuarioB),
        datos
      });
      this._notificacionPersistencia.guardarMatch({
        usuarioDestino: match.usuarioB,
        idMatch: match.idMatch,
        mensaje: this._mensajeMatch(match.usuarioA, match.librosUsuarioB, match.librosUsuarioA),
        datos
      });
    }
    this._notificacionPersistencia.eliminarMatchesExcepto(new Set(matches.keys()));
    return matches.size;
  }

  aceptarMatch(idNotificacion, usuarioSesion) {
    const usuario = this._normalizarUsuario(usuarioSesion);
    if (!usuario) {
      throw new Error('Debe iniciar sesión para aceptar un match de intercambio.');
    }

    const notificacion = this._notificacionPersistencia.buscarPorId(idNotificacion);
    if (!notificacion ||
        this._normalizarUsuario(notificacion.usuarioDestino) !== usuario ||
        notificacion.tipo !== 'match_intercambio' ||
        !notificacion.idMatch) {
      throw new Error('El match no existe o no pertenece a este usuario.');
    }

    const match = this._calcularMatches().get(notificacion.idMatch);
    if (!match) {
      this._notificacionPersistencia.eliminarMatch(notificacion.idMatch);
      throw new Error('Este match ya no está disponible porque los libros cambiaron o dejaron de estar disponibles.');
    }

    const esUsuarioA = usuario === match.usuarioA;
    const usuarioReceptor = esUsuarioA ? match.usuarioB : match.usuarioA;
    const librosOfrecidos = esUsuarioA ? match.librosUsuarioA : match.librosUsuarioB;
    const librosSolicitados = esUsuarioA ? match.librosUsuarioB : match.librosUsuarioA;
    const oferta = this._controladorIntercambio.crearOferta({
      usuarioReceptor,
      librosOfrecidos,
      librosSolicitados
    }, usuarioSesion);

    this._notificacionPersistencia.eliminarMatch(match.idMatch);
    this.sincronizarMatches();
    return {
      mensaje: 'Match aceptado. Se envió una solicitud de intercambio.',
      oferta
    };
  }

  _calcularMatches() {
    const inventario = this._libroRepository.persistencia.buscarTodos()
      .map(libro => typeof libro.toJSON === 'function' ? libro.toJSON() : libro)
      .filter(libro =>
        libro &&
        libro.id &&
        libro.titulo &&
        libro.disponible !== false &&
        this._normalizarUsuario(libro.propietario) &&
        !this._estaEnIntercambioActivo(libro.id)
      );
    const deseados = this._listaDeseadosPersistencia.obtenerTodos()
      .filter(libro => libro && libro.titulo && this._normalizarUsuario(libro.usuario));
    const usuarios = [...new Set([
      ...inventario.map(libro => this._normalizarUsuario(libro.propietario)),
      ...deseados.map(libro => this._normalizarUsuario(libro.usuario))
    ])].sort();
    const matches = new Map();

    for (let indiceA = 0; indiceA < usuarios.length; indiceA += 1) {
      for (let indiceB = indiceA + 1; indiceB < usuarios.length; indiceB += 1) {
        const usuarioA = usuarios[indiceA];
        const usuarioB = usuarios[indiceB];
        const inventarioA = inventario.filter(libro =>
          this._normalizarUsuario(libro.propietario) === usuarioA
        );
        const inventarioB = inventario.filter(libro =>
          this._normalizarUsuario(libro.propietario) === usuarioB
        );
        const titulosDeseadosA = new Set(deseados
          .filter(libro => this._normalizarUsuario(libro.usuario) === usuarioA)
          .map(libro => this._normalizarTitulo(libro.titulo)));
        const titulosDeseadosB = new Set(deseados
          .filter(libro => this._normalizarUsuario(libro.usuario) === usuarioB)
          .map(libro => this._normalizarTitulo(libro.titulo)));
        const librosUsuarioA = inventarioA.filter(libro =>
          titulosDeseadosB.has(this._normalizarTitulo(libro.titulo))
        );
        const librosUsuarioB = inventarioB.filter(libro =>
          titulosDeseadosA.has(this._normalizarTitulo(libro.titulo))
        );

        if (librosUsuarioA.length === 0 || librosUsuarioB.length === 0) continue;

        const idMatch = `match_${encodeURIComponent(JSON.stringify([usuarioA, usuarioB]))}`;
        matches.set(idMatch, { idMatch, usuarioA, usuarioB, librosUsuarioA, librosUsuarioB });
      }
    }
    return matches;
  }

  _estaEnIntercambioActivo(idLibro) {
    const persistencia = this._controladorIntercambio.persistencia;
    return Boolean(
      persistencia &&
      typeof persistencia.buscarIntercambioActivoPorLibro === 'function' &&
      persistencia.buscarIntercambioActivoPorLibro(idLibro)
    );
  }

  _mensajeMatch(contraparte, librosPropios, librosAjeno) {
    const propios = librosPropios.map(libro => `"${libro.titulo}"`).join(', ');
    const ajenos = librosAjeno.map(libro => `"${libro.titulo}"`).join(', ');
    return `Tienes un match de intercambio con ${contraparte}: ofreces ${propios} y recibirías ${ajenos}.`;
  }

  _normalizarUsuario(usuario) {
    return typeof usuario === 'string' ? usuario.trim().toLowerCase() : '';
  }

  _normalizarTitulo(titulo) {
    return String(titulo || '').trim().replace(/\s+/g, ' ').toLocaleLowerCase('es');
  }
}

module.exports = MatchIntercambioService;
