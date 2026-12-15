/*
  Archivo: server.js (BACKEND: back/)
  FunciÃ³n: Servidor HTTP del Backend Swop-For-All.
           Recibe las solicitudes HTTPS/HTTP desde el Frontend (Angular) y las dirige
           a los Controladores correspondientes, completando el flujo MVC del diagrama.
*/

const http = require('node:http');

// Controladores y persistencias
const LibroController = require('./controllers/LibroController');
const PerfilController = require('./controllers/PerfilController');
const UsuarioPersistencia = require('./Persistencia/UsuarioPersistencia');
const AdministradorPersistencia = require('./Persistencia/AdministradorPersistencia');
const ComunidadPersistencia = require('./Persistencia/ComunidadPersistencia');
const InvitacionComunidadPersistencia = require('./Persistencia/InvitacionComunidadPersistencia');
const IntercambioPersistencia = require('./Persistencia/IntercambioPersistencia');
const ControladorIntercambio = require('./controllers/intercambioController');
const CalificacionPersistencia = require('./Persistencia/CalificacionPersistencia');
const ListaDeseadosPersistencia = require('./Persistencia/ListaDeseadosPersistencia');
const NotificacionPersistencia = require('./Persistencia/NotificacionPersistencia');
const MatchIntercambioService = require('./Service/MatchIntercambioService');
const CifradoService          = require('./Service/CifradoService');

const { Calificacion } = require('./models/Calificacion');

const libroController = new LibroController();
const perfilController = new PerfilController();
const usuarioPersistencia = new UsuarioPersistencia();
const administradorPersistencia = new AdministradorPersistencia();
const comunidadPersistencia = new ComunidadPersistencia();
const invitacionComunidadPersistencia = new InvitacionComunidadPersistencia();
const intercambioPersistencia = new IntercambioPersistencia();
const calificacionPersistencia = new CalificacionPersistencia();
const listaDeseadosPersistencia = new ListaDeseadosPersistencia();
const notificacionPersistencia = new NotificacionPersistencia();
const cifradoService          = new CifradoService();
const controladorIntercambio  = new ControladorIntercambio(
  intercambioPersistencia,
  cifradoService,
  libroController,
  libroController._libroService?._libroRepository,
  notificacionPersistencia
);
const matchIntercambioService = new MatchIntercambioService({
  libroRepository: libroController.libroRepository,
  listaDeseadosPersistencia,
  notificacionPersistencia,
  controladorIntercambio
});


const PUERTO = process.env.PORT || 3000;

// Utilidad para parsear body JSON de una peticiÃ³n HTTP
function parsearBodyJSON(req) {
  return new Promise((resolve, reject) => {
    let cuerpo = '';
    req.on('data', fragmento => { cuerpo += fragmento; });
    req.on('end', () => {
      try {
        resolve(cuerpo ? JSON.parse(cuerpo) : {});
      } catch (err) {
        reject(new Error('Formato JSON invÃ¡lido en el cuerpo de la peticiÃ³n.'));
      }
    });
    req.on('error', reject);
  });
}

// Utilidad para responder en formato JSON con cabeceras CORS habilitadas
function responderJSON(res, statusCode, data) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, x-usuario'
  });
  res.end(JSON.stringify(data));
}

const servidor = http.createServer(async (req, res) => {
  // Manejo de pre-flight CORS
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization, x-usuario'
    });
    return res.end();
  }

  const parsedUrl = new URL(req.url, 'http://localhost');
  const ruta = parsedUrl.pathname;
  const metodo = req.method;
  const usuarioSesion = req.headers['x-usuario'] || null;

  try {
    /* ---------------- 1. RUTAS DE LIBROS (Diagrama de secuencia MVC) ---------------- */
    // GET /api/libros -> CatÃ¡logo global de libros
    if (metodo === 'GET' && ruta === '/api/libros') {
      const filtro = parsedUrl.searchParams.get('filtro') || '';
      const catalogo = libroController.obtenerCatalogoGlobal(filtro);
      return responderJSON(res, 200, catalogo);
    }

    // POST /api/libros -> AÃ±adir libro al inventario (Front -> Controllers -> Models -> Service -> Repositorio -> Persistencia)
    if (metodo === 'POST' && ruta === '/api/libros') {
      const body = await parsearBodyJSON(req);
      const usuario = usuarioSesion || body.usuarioSesion || body.propietario;
      const respuesta = libroController.agregarLibroAInventario(body, usuario);
      matchIntercambioService.sincronizarMatches();
      return responderJSON(res, 201, respuesta);
    }

    const rutaLibro = ruta.match(/^\/api\/libros\/([^/]+)$/);
    if (rutaLibro && metodo === 'PUT') {
      if (!usuarioSesion || !usuarioSesion.trim()) {
        return responderJSON(res, 401, { error: 'Debe iniciar sesión para modificar libros.' });
      }
      const idLibro = decodeURIComponent(rutaLibro[1]);
      const body = await parsearBodyJSON(req);
      const respuesta = libroController.actualizarLibro(idLibro, body, usuarioSesion);
      matchIntercambioService.sincronizarMatches();
      return responderJSON(res, 200, respuesta);
    }

    if (rutaLibro && metodo === 'DELETE') {
      if (!usuarioSesion || !usuarioSesion.trim()) {
        return responderJSON(res, 401, { error: 'Debe iniciar sesión para eliminar libros.' });
      }
      const idLibro = decodeURIComponent(rutaLibro[1]);
      const respuesta = libroController.eliminarLibro(idLibro, usuarioSesion);
      matchIntercambioService.sincronizarMatches();
      return responderJSON(res, 200, respuesta);
    }

    // GET /api/libros/google -> BÃºsqueda externa en Google Books API
    if (metodo === 'GET' && ruta === '/api/libros/google') {
      const query = parsedUrl.searchParams.get('q') || '';
      const resultados = await libroController.buscarEnGoogleBooks(query);
      return responderJSON(res, 200, resultados);
    }

    // GET /api/libros/inventario/:usuario -> Inventario de un lector
    if (metodo === 'GET' && ruta.startsWith('/api/libros/inventario/')) {
      const usuario = decodeURIComponent(ruta.replace('/api/libros/inventario/', ''));
      const libros = libroController.obtenerInventarioUsuario(usuario);
      return responderJSON(res, 200, libros);
    }

    if (metodo === 'GET' && ruta === '/api/notificaciones') {
      if (!usuarioSesion || !usuarioSesion.trim()) {
        return responderJSON(res, 401, { error: 'Debe iniciar sesión para consultar sus notificaciones.' });
      }
      matchIntercambioService.sincronizarMatches();
      return responderJSON(res, 200, notificacionPersistencia.buscarPorUsuario(usuarioSesion));
    }

    const rutaNotificacion = ruta.match(/^\/api\/notificaciones\/([^/]+)$/);
    if (metodo === 'DELETE' && rutaNotificacion) {
      if (!usuarioSesion || !usuarioSesion.trim()) {
        return responderJSON(res, 401, { error: 'Debe iniciar sesión para eliminar notificaciones.' });
      }
      const notificacion = notificacionPersistencia.eliminarNotificacion(
        decodeURIComponent(rutaNotificacion[1]),
        usuarioSesion
      );
      if (!notificacion) {
        return responderJSON(res, 404, { error: 'Notificación no encontrada.' });
      }
      return responderJSON(res, 200, { mensaje: 'Notificación eliminada.' });
    }

    const rutaAceptarMatch = ruta.match(/^\/api\/notificaciones\/([^/]+)\/aceptar-match$/);
    if (metodo === 'POST' && rutaAceptarMatch) {
      if (!usuarioSesion || !usuarioSesion.trim()) {
        return responderJSON(res, 401, { error: 'Debe iniciar sesión para aceptar un match.' });
      }
      const resultado = matchIntercambioService.aceptarMatch(
        decodeURIComponent(rutaAceptarMatch[1]),
        usuarioSesion
      );
      return responderJSON(res, 201, resultado);
    }

    if (metodo === 'PATCH' && ruta === '/api/notificaciones/leer-todas') {
      if (!usuarioSesion || !usuarioSesion.trim()) {
        return responderJSON(res, 401, { error: 'Debe iniciar sesión para actualizar sus notificaciones.' });
      }
      const actualizadas = notificacionPersistencia.marcarTodasLeidas(usuarioSesion);
      return responderJSON(res, 200, { actualizadas });
    }

    if (metodo === 'PATCH' && ruta.startsWith('/api/notificaciones/') && ruta.endsWith('/leer')) {
      if (!usuarioSesion || !usuarioSesion.trim()) {
        return responderJSON(res, 401, { error: 'Debe iniciar sesión para actualizar sus notificaciones.' });
      }
      const idNoti = decodeURIComponent(
        ruta.replace('/api/notificaciones/', '').replace(/\/leer$/, '')
      );
      const actualizada = notificacionPersistencia.marcarLeida(idNoti, usuarioSesion);
      if (!actualizada) {
        return responderJSON(res, 404, { error: 'Notificación no encontrada.' });
      }
      return responderJSON(res, 200, actualizada);
    }

    // Rutas de la lista personal de libros deseados
    if (ruta === '/api/libros-deseados') {
      if (!usuarioSesion || !usuarioSesion.trim()) {
        return responderJSON(res, 401, { error: 'Debe iniciar sesión para consultar su lista de libros deseados.' });
      }

      if (metodo === 'GET') {
        return responderJSON(res, 200, listaDeseadosPersistencia.buscarPorUsuario(usuarioSesion));
      }

      if (metodo === 'POST') {
        const body = await parsearBodyJSON(req);
        const libro = listaDeseadosPersistencia.agregar(usuarioSesion, body);
        matchIntercambioService.sincronizarMatches();
        return responderJSON(res, 201, libro);
      }
    }

    if (metodo === 'GET' && ruta.startsWith('/api/libros-deseados/usuario/')) {
      if (!usuarioSesion || !usuarioSesion.trim()) {
        return responderJSON(res, 401, { error: 'Debe iniciar sesión para consultar listas de libros deseados.' });
      }
      const usuarioObjetivo = decodeURIComponent(ruta.replace('/api/libros-deseados/usuario/', '')).trim();
      if (!usuarioObjetivo) {
        return responderJSON(res, 400, { error: 'Debe indicar el usuario a consultar.' });
      }
      return responderJSON(res, 200, listaDeseadosPersistencia.buscarPorUsuario(usuarioObjetivo));
    }

    if (metodo === 'DELETE' && ruta.startsWith('/api/libros-deseados/')) {
      if (!usuarioSesion || !usuarioSesion.trim()) {
        return responderJSON(res, 401, { error: 'Debe iniciar sesión para modificar su lista de libros deseados.' });
      }
      const id = decodeURIComponent(ruta.replace('/api/libros-deseados/', ''));
      const eliminado = listaDeseadosPersistencia.eliminarDeUsuario(id, usuarioSesion);
      if (!eliminado) {
        return responderJSON(res, 404, { error: 'El libro deseado no existe en su lista.' });
      }
      matchIntercambioService.sincronizarMatches();
      return responderJSON(res, 200, { mensaje: 'Libro eliminado de la lista de deseados.' });
    }

    /* ---------------- 2. RUTAS DE USUARIOS / PERFIL ---------------- */
    // GET /api/usuarios -> Listar usuarios lectores registrados (excluye al administrador especial)
    if (metodo === 'GET' && ruta === '/api/usuarios') {
      const usuarios = usuarioPersistencia.obtenerTodos()
        .filter(u => !administradorPersistencia.esAdministrador(u.usuario))
        .map(u => {
          const { clave, correo, ...resto } = u;
          // Descifrar correo con ncrypt-js para retornar valor legible sin exponer la clave
          const correoLegible = correo && correo.includes('.') ? (() => { try { return cifradoService.descifrar(correo); } catch { return correo; } })() : correo;
          const publico = { ...resto, correo: correoLegible, rol: 'lector' };
          return publico;
        });
      return responderJSON(res, 200, usuarios);
    }

    // POST /api/usuarios/registro -> Registrar nuevo perfil
    if (metodo === 'POST' && ruta === '/api/usuarios/registro') {
      const body = await parsearBodyJSON(req);
      if (!body.usuario || !body.clave) {
        return responderJSON(res, 400, { error: 'Usuario y clave requeridos.' });
      }
      const existente = usuarioPersistencia.buscarPorUsuario(body.usuario);
      if (existente) {
        return responderJSON(res, 409, { error: 'El usuario ya se encuentra registrado.' });
      }
      const nuevo = usuarioPersistencia.guardar(body);
      const { clave: _c, correo: correoCifrado, ...resto } = nuevo;
      // Descifrar correo para la respuesta al cliente (nunca se devuelve la clave)
      const correoRespuesta = correoCifrado && correoCifrado.includes('.') ? (() => { try { return cifradoService.descifrar(correoCifrado); } catch { return correoCifrado; } })() : correoCifrado;
      const perfilSeguro = { ...resto, correo: correoRespuesta };
      return responderJSON(res, 201, { mensaje: 'Usuario registrado exitosamente', usuario: perfilSeguro });
    }

    // POST /api/usuarios/login -> Iniciar sesión (verifica Administrador primero y luego Lector)
    if (metodo === 'POST' && ruta === '/api/usuarios/login') {
      const body = await parsearBodyJSON(req);
      const adminSeguro = administradorPersistencia.verificarCredenciales(body.usuario, body.clave);
      if (adminSeguro) {
        return responderJSON(res, 200, { mensaje: 'Inicio de sesión exitoso', usuario: adminSeguro });
      }

      // verificarCredenciales() descifra clave/correo con ncrypt-js (AES-256-CBC)
      const perfilSeguro = usuarioPersistencia.verificarCredenciales(body.usuario, body.clave);
      if (!perfilSeguro) {
        return responderJSON(res, 401, { error: 'Credenciales inválidas.' });
      }
      return responderJSON(res, 200, {
        mensaje: 'Inicio de sesión exitoso',
        usuario: { ...perfilSeguro, rol: perfilSeguro.rol || 'lector' }
      });
    }

    // GET /api/perfil/:usuario/puede-eliminar -> Verifica si el lector tiene intercambios activos
    if (metodo === 'GET' && ruta.startsWith('/api/perfil/') && ruta.endsWith('/puede-eliminar')) {
      const usuario = decodeURIComponent(
        ruta.slice('/api/perfil/'.length, -'/puede-eliminar'.length)
      ).trim();
      if (!usuario) {
        return responderJSON(res, 400, { error: 'Usuario requerido.' });
      }
      const estadosActivos = ['Pendiente', 'Modificada', 'Aceptada'];
      const tieneIntercambioActivo = intercambioPersistencia
        .obtenerTodos()
        .some(i =>
          estadosActivos.includes(i.estado) &&
          (i.remitente === usuario || i.destinatario === usuario)
        );
      if (tieneIntercambioActivo) {
        return responderJSON(res, 200, {
          puedeEliminar: false,
          mensaje: 'Debes finalizar todo intercambio antes de intentar eliminar tu perfil.'
        });
      }
      return responderJSON(res, 200, { puedeEliminar: true });
    }

    // GET /api/perfil/:usuario -> Consultar perfil del lector
    if (metodo === 'GET' && ruta.startsWith('/api/perfil/')) {
      const usuario = decodeURIComponent(ruta.replace('/api/perfil/', ''));
      const respuesta = perfilController.obtenerPerfil(usuario);
      return responderJSON(res, respuesta.codigo, respuesta.datos || { error: respuesta.error });
    }

    // PUT /api/perfil -> Modificar datos del perfil activo
    if (metodo === 'PUT' && ruta === '/api/perfil') {
      const body = await parsearBodyJSON(req);
      const usuario = usuarioSesion || body.usuarioSesion || body.usuario;
      const respuesta = perfilController.actualizarPerfil(usuario, body);
      return responderJSON(res, respuesta.codigo, respuesta.datos || { error: respuesta.error });
    }

    // DELETE /api/perfil -> Eliminar perfil, libros del catálogo y todo rastro en JSON
    if (metodo === 'DELETE' && ruta === '/api/perfil') {
      const body = await parsearBodyJSON(req);
      const usuario = (usuarioSesion || body.usuarioSesion || body.usuario || '').trim();
      if (!usuario) {
        return responderJSON(res, 401, { error: 'Debes iniciar sesión para eliminar tu perfil.' });
      }

      const estadosActivos = ['Pendiente', 'Modificada', 'Aceptada'];
      const tieneIntercambioActivo = intercambioPersistencia
        .obtenerTodos()
        .some(i =>
          estadosActivos.includes(i.estado) &&
          (i.remitente === usuario || i.destinatario === usuario)
        );

      if (tieneIntercambioActivo) {
        return responderJSON(res, 409, {
          error: 'Debes finalizar todo intercambio antes de intentar eliminar tu perfil.'
        });
      }

      // 1. Retirar libros propios del catálogo global
      const libroPersistencia =
        libroController._libroService?._libroRepository?._persistencia ||
        new (require('./Persistencia/LibroPersistencia'))();
      for (const libro of libroPersistencia.obtenerTodos().filter(l => l.propietario === usuario)) {
        libroPersistencia.eliminar(libro.id);
      }

      // 2. Eliminar lista de deseos del usuario
      if (typeof listaDeseadosPersistencia !== 'undefined') {
        for (const deseo of listaDeseadosPersistencia.obtenerTodos().filter(d => d.usuario === usuario)) {
          listaDeseadosPersistencia.eliminar(deseo.id);
        }
      }

      // 3. Eliminar intercambios históricos del usuario
      for (const intercambio of intercambioPersistencia
        .obtenerTodos()
        .filter(i => i.remitente === usuario || i.destinatario === usuario)) {
        intercambioPersistencia.eliminar(intercambio.id);
      }

      // 4. Eliminar calificaciones asociadas al usuario
      if (typeof calificacionPersistencia !== 'undefined') {
        for (const cal of calificacionPersistencia
          .obtenerTodos()
          .filter(c => c.calificador === usuario || c.calificado === usuario)) {
          calificacionPersistencia.eliminar(cal.id);
        }
      }

      // 5. Eliminar comunidades creadas por el usuario y removerlo de membresías
      for (const com of comunidadPersistencia.obtenerTodos()) {
        if (com.creador === usuario || com.administrador === usuario) {
          comunidadPersistencia.eliminar(com.id);
        } else if (Array.isArray(com.miembros) && com.miembros.includes(usuario)) {
          com.miembros = com.miembros.filter(m => m !== usuario);
          comunidadPersistencia.guardar(com);
        }
      }

      // 6. Eliminar invitaciones de comunidad asociadas al usuario
      if (typeof invitacionComunidadPersistencia !== 'undefined') {
        for (const inv of invitacionComunidadPersistencia
          .obtenerTodos()
          .filter(i => i.usuario === usuario || i.remitente === usuario || i.invitadoPor === usuario)) {
          invitacionComunidadPersistencia.eliminar(inv.id);
        }
      }

      // 7. Eliminar perfil y usuario
      const perfilPersistencia =
        perfilController.servicio?.persistencia ||
        new (require('./Persistencia/PerfilPersistencia'))();
      for (const perfil of perfilPersistencia.obtenerTodos().filter(p => p.usuario === usuario)) {
        perfilPersistencia.eliminar(perfil.id);
      }

      for (const u of usuarioPersistencia.obtenerTodos().filter(usr => usr.usuario === usuario)) {
        usuarioPersistencia.eliminar(u.id);
      }

      return responderJSON(res, 200, {
        mensaje: 'Perfil, libros y datos asociados eliminados correctamente.'
      });
    }

    /* ---------------- 3. RUTAS DE COMUNIDADES ---------------- */
    // GET /api/comunidades -> Listar todas las comunidades disponibles
    if (metodo === 'GET' && ruta === '/api/comunidades') {
      return responderJSON(res, 200, comunidadPersistencia.obtenerTodos());
    }

    // GET /api/comunidades/mis-comunidades/:usuario -> Comunidades creadas por el lector
    if (metodo === 'GET' && ruta.startsWith('/api/comunidades/mis-comunidades/')) {
      const usuario = decodeURIComponent(ruta.replace('/api/comunidades/mis-comunidades/', ''));
      const misComunidades = comunidadPersistencia.buscarPorCreador(usuario);
      return responderJSON(res, 200, misComunidades);
    }

    // GET /api/comunidades/invitaciones/pendientes/:usuario -> Invitaciones pendientes del lector
    if (metodo === 'GET' && ruta.startsWith('/api/comunidades/invitaciones/pendientes/')) {
      const usuario = decodeURIComponent(ruta.replace('/api/comunidades/invitaciones/pendientes/', ''));
      return responderJSON(res, 200, invitacionComunidadPersistencia.obtenerPendientesParaLector(usuario));
    }

    // GET /api/comunidades/invitaciones/respuestas/:admin -> Invitaciones rechazadas pendientes de notificar al admin
    if (metodo === 'GET' && ruta.startsWith('/api/comunidades/invitaciones/respuestas/')) {
      const admin = decodeURIComponent(ruta.replace('/api/comunidades/invitaciones/respuestas/', ''));
      return responderJSON(res, 200, invitacionComunidadPersistencia.obtenerRespuestasRechazadasParaAdmin(admin));
    }

    // POST /api/comunidades/invitaciones/:id/responder -> Aceptar o rechazar invitación
    if (metodo === 'POST' && ruta.startsWith('/api/comunidades/invitaciones/') && ruta.endsWith('/responder')) {
      const partes = ruta.split('/');
      const idInv = decodeURIComponent(partes[4]);
      const body = await parsearBodyJSON(req);
      const aceptar = Boolean(body.aceptar);
      const usuario = usuarioSesion || body.usuario;

      try {
        const inv = invitacionComunidadPersistencia.responderInvitacion(idInv, usuario, aceptar);
        if (aceptar) {
          const resultado = comunidadPersistencia.unirMiembro(inv.idComunidad, inv.lectorInvitado);
          return responderJSON(res, 200, {
            mensaje: 'Bienvenido a la comunidad',
            aceptada: true,
            comunidad: resultado.comunidad
          });
        }
        return responderJSON(res, 200, {
          mensaje: 'INVITACIÓN RECHAZADA',
          aceptada: false,
          invitacion: inv
        });
      } catch (err) {
        return responderJSON(res, 400, { error: err.message });
      }
    }

    // POST /api/comunidades/eliminar-masivo -> Eliminación múltiple por Administrador de la página
    if (metodo === 'POST' && ruta === '/api/comunidades/eliminar-masivo') {
      if (!administradorPersistencia.esAdministrador(usuarioSesion)) {
        return responderJSON(res, 403, { error: 'Acceso denegado: solo el administrador de la página puede eliminar comunidades.' });
      }
      const body = await parsearBodyJSON(req);
      try {
        const resultado = comunidadPersistencia.eliminarComunidadesPorAdmin(body.ids);
        for (const com of resultado.eliminadas) {
          invitacionComunidadPersistencia.eliminarPorComunidad(com.id);
        }
        return responderJSON(res, 200, {
          mensaje: 'Comunidades eliminadas con éxito',
          eliminadas: resultado.eliminadas
        });
      } catch (err) {
        return responderJSON(res, 400, { error: err.message });
      }
    }

    // GET /api/comunidades/:id -> Obtener detalle de una comunidad
    if (metodo === 'GET' && ruta.startsWith('/api/comunidades/') && !ruta.includes('/unir') && !ruta.includes('/mensajes') && !ruta.includes('/invitar') && !ruta.includes('/miembros') && !ruta.includes('/abandonar')) {
      const id = decodeURIComponent(ruta.replace('/api/comunidades/', ''));
      const comunidad = comunidadPersistencia.buscarPorId(id);
      if (!comunidad) {
        return responderJSON(res, 404, { error: 'Comunidad no encontrada.' });
      }
      return responderJSON(res, 200, comunidad);
    }

    // DELETE /api/comunidades/:id -> Eliminar comunidad (creador o administrador de la página)
    if (metodo === 'DELETE' && ruta.startsWith('/api/comunidades/')) {
      const id = decodeURIComponent(ruta.replace('/api/comunidades/', ''));
      const esAdminPagina = administradorPersistencia.esAdministrador(usuarioSesion);
      try {
        const resultado = comunidadPersistencia.eliminarComunidad(id, usuarioSesion, esAdminPagina);
        invitacionComunidadPersistencia.eliminarPorComunidad(id);
        return responderJSON(res, 200, {
          mensaje: 'Comunidad eliminada exitosamente',
          comunidadEliminada: resultado.comunidadEliminada
        });
      } catch (err) {
        const codigo = err.message.includes('solo para el creador') ? 403 : 400;
        return responderJSON(res, codigo, { error: err.message });
      }
    }

    // POST /api/comunidades -> Crear nueva comunidad
    if (metodo === 'POST' && ruta === '/api/comunidades') {
      const body = await parsearBodyJSON(req);
      if (!body.nombre || !body.descripcion || !body.genero) {
        return responderJSON(res, 400, { error: 'Nombre, descripción y género son requeridos.' });
      }
      if (comunidadPersistencia.buscarPorNombre(body.nombre)) {
        return responderJSON(res, 400, { error: 'Este nombre ya existe, por favor intente con otro' });
      }

      const creador = usuarioSesion || body.creador || body.admin || 'usuario_activo';
      const nueva = {
        id: body.id || `com_${Date.now().toString(36)}`,
        nombre: body.nombre.trim(),
        descripcion: body.descripcion.trim(),
        genero: body.genero,
        tipo: body.tipo || 'publico',
        creador: creador,
        administradores: [creador],
        miembros: [creador],
        maxMiembros: 20,
        fechaCreacion: new Date().toISOString(),
        mensajes: []
      };

      const guardada = comunidadPersistencia.guardar(nueva);
      return responderJSON(res, 201, { mensaje: 'comunidad creada con éxito', comunidad: guardada });
    }

    // POST /api/comunidades/:id/unir -> Unirse a una comunidad
    if (metodo === 'POST' && ruta.startsWith('/api/comunidades/') && ruta.endsWith('/unir')) {
      const partes = ruta.split('/');
      const id = partes[3];
      const body = await parsearBodyJSON(req);
      const usuario = usuarioSesion || body.usuario;

      if (!usuario) {
        return responderJSON(res, 400, { error: 'Debe especificar el usuario que desea unirse.' });
      }

      try {
        const resultado = comunidadPersistencia.unirMiembro(id, usuario);
        return responderJSON(res, 200, {
          mensaje: resultado.yaEsMiembro ? 'Ya eres miembro de esta comunidad' : 'Te has unido exitosamente',
          comunidad: resultado.comunidad
        });
      } catch (err) {
        if (err.message === 'Comunidad llena') {
          return responderJSON(res, 400, { error: 'Comunidad llena' });
        }
        return responderJSON(res, 400, { error: err.message });
      }
    }

    // POST /api/comunidades/:id/mensajes -> Enviar mensaje al chat general de la comunidad
    if (metodo === 'POST' && ruta.startsWith('/api/comunidades/') && ruta.endsWith('/mensajes')) {
      const partes = ruta.split('/');
      const id = partes[3];
      const body = await parsearBodyJSON(req);
      const emisor = usuarioSesion || body.emisor || 'Miembro';
      const texto = body.texto || '';

      if (!texto.trim()) {
        return responderJSON(res, 400, { error: 'El mensaje no puede estar vacío.' });
      }

      const mensajeGuardado = comunidadPersistencia.agregarMensaje(id, emisor, texto);
      return responderJSON(res, 201, { mensaje: 'Mensaje enviado', data: mensajeGuardado });
    }

    // POST /api/comunidades/:id/invitar -> Enviar invitación a un lector (solo admin/creador)
    if (metodo === 'POST' && ruta.startsWith('/api/comunidades/') && ruta.endsWith('/invitar')) {
      const partes = ruta.split('/');
      const id = decodeURIComponent(partes[3]);
      const body = await parsearBodyJSON(req);
      const comunidad = comunidadPersistencia.buscarPorId(id);
      if (!comunidad) {
        return responderJSON(res, 404, { error: 'Comunidad no encontrada.' });
      }
      if (!comunidadPersistencia.esAdminComunidad(comunidad, usuarioSesion)) {
        return responderJSON(res, 403, { error: 'Acción no permitida, solo el admin puede añadir/eliminar' });
      }
      const limite = comunidad.maxMiembros || 20;
      if (Array.isArray(comunidad.miembros) && comunidad.miembros.length >= limite) {
        return responderJSON(res, 400, { error: 'La comunidad está llena' });
      }
      if (!body.lector) {
        return responderJSON(res, 400, { error: 'Debe seleccionar un lector para invitar.' });
      }
      try {
        const invitacion = invitacionComunidadPersistencia.crearInvitacion({
          idComunidad: comunidad.id,
          nombreComunidad: comunidad.nombre,
          admin: usuarioSesion || comunidad.creador,
          lectorInvitado: body.lector
        });
        return responderJSON(res, 201, { mensaje: 'Invitación enviada exitosamente', invitacion });
      } catch (err) {
        return responderJSON(res, 400, { error: err.message });
      }
    }

    // POST /api/comunidades/:id/miembros/eliminar -> Eliminar miembros seleccionados (solo admin/creador)
    if (metodo === 'POST' && ruta.startsWith('/api/comunidades/') && ruta.endsWith('/miembros/eliminar')) {
      const partes = ruta.split('/');
      const id = decodeURIComponent(partes[3]);
      const body = await parsearBodyJSON(req);
      try {
        const comunidadActualizada = comunidadPersistencia.eliminarMiembros(id, body.miembros, usuarioSesion);
        return responderJSON(res, 200, {
          mensaje: 'Miembros eliminados de la comunidad exitosamente',
          comunidad: comunidadActualizada
        });
      } catch (err) {
        const codigo = err.message.includes('solo el admin') ? 403 : 400;
        return responderJSON(res, codigo, { error: err.message });
      }
    }

    // POST /api/comunidades/:id/abandonar -> Abandonar comunidad (solo miembros)
    if (metodo === 'POST' && ruta.startsWith('/api/comunidades/') && ruta.endsWith('/abandonar')) {
      const partes = ruta.split('/');
      const id = decodeURIComponent(partes[3]);
      const body = await parsearBodyJSON(req);
      const usuario = usuarioSesion || body.usuario;
      try {
        const resultado = comunidadPersistencia.abandonarComunidad(id, usuario);
        return responderJSON(res, 200, resultado);
      } catch (err) {
        const codigo = err.message.includes('Solo los miembros') ? 403 : 400;
        return responderJSON(res, codigo, { error: err.message });
      }
    }

    /* ---------------- 4. RUTAS DE INTERCAMBIOS ---------------- */
    // GET /api/intercambios/usuario/:usuario -> Intercambios del usuario
    if (metodo === 'GET' && ruta.startsWith('/api/intercambios/usuario/')) {
      const usuario = decodeURIComponent(ruta.replace('/api/intercambios/usuario/', ''));
      const ofertas = controladorIntercambio.obtenerOfertasUsuario(usuario);
      return responderJSON(res, 200, ofertas);
    }

    // GET /api/intercambios/:id/mensajes -> Consultar historial del chat de negociación
    if (metodo === 'GET' && ruta.startsWith('/api/intercambios/') && ruta.endsWith('/mensajes')) {
      const id = ruta.replace('/api/intercambios/', '').replace('/mensajes', '');
      const mensajes = controladorIntercambio.obtenerMensajesChat(id, usuarioSesion);
      return responderJSON(res, 200, mensajes);
    }

    // POST /api/intercambios/:id/mensajes -> Enviar mensaje al chat de negociación
    if (metodo === 'POST' && ruta.startsWith('/api/intercambios/') && ruta.endsWith('/mensajes')) {
      const id = ruta.replace('/api/intercambios/', '').replace('/mensajes', '');
      const body = await parsearBodyJSON(req);
      const emisor = usuarioSesion || body.remitente || body.usuario;
      const resultado = controladorIntercambio.enviarMensajeChat(id, body, emisor);
      return responderJSON(res, 201, resultado);
    }

    // POST /api/intercambios/:id/confirmar -> Confirmar oferta
    if (metodo === 'POST' && ruta.startsWith('/api/intercambios/') && ruta.endsWith('/confirmar')) {
      if (!usuarioSesion) {
        return responderJSON(res, 401, { error: 'Debe iniciar sesión para confirmar el intercambio.' });
      }
      const idIntercambio = decodeURIComponent(ruta.slice('/api/intercambios/'.length, -'/confirmar'.length));
      const oferta = controladorIntercambio.confirmarOferta(idIntercambio, usuarioSesion);
      matchIntercambioService.sincronizarMatches();
      return responderJSON(res, 200, { oferta });
    }

    // POST /api/intercambios/:id/cancelar -> Cancelar intercambio
    if (metodo === 'POST' && ruta.startsWith('/api/intercambios/') && ruta.endsWith('/cancelar')) {
      if (!usuarioSesion) {
        return responderJSON(res, 401, { error: 'Debe iniciar sesión para cancelar el intercambio.' });
      }
      const idIntercambio = decodeURIComponent(ruta.slice('/api/intercambios/'.length, -'/cancelar'.length));
      const oferta = controladorIntercambio.cancelarOferta(idIntercambio, usuarioSesion);
      matchIntercambioService.sincronizarMatches();
      return responderJSON(res, 200, { oferta });
    }

    // GET /api/intercambios/:id -> Detalle de una oferta específica
    if (metodo === 'GET' && ruta.startsWith('/api/intercambios/') && ruta !== '/api/intercambios') {
      const id = ruta.replace('/api/intercambios/', '');
      const oferta = controladorIntercambio.obtenerOfertaPorId(id);
      if (!oferta) {
        return responderJSON(res, 404, { error: 'Intercambio no encontrado.' });
      }
      return responderJSON(res, 200, oferta);
    }

    // GET /api/intercambios -> Listar intercambios del participante o todos
    if (metodo === 'GET' && ruta === '/api/intercambios') {
      if (!usuarioSesion) {
        return responderJSON(res, 401, { error: 'Debe iniciar sesión para consultar intercambios.' });
      }
      const incluirOcultas = parsedUrl.searchParams.get('incluirOcultas') === 'true';
      return responderJSON(res, 200, controladorIntercambio.obtenerOfertasPorParticipante(
        usuarioSesion,
        { incluirOcultas }
      ));
    }

    // POST /api/intercambios -> Crear nueva oferta de intercambio desde catálogo
    if (metodo === 'POST' && ruta === '/api/intercambios') {
      if (!usuarioSesion) {
        return responderJSON(res, 401, { error: 'Debe iniciar sesión para crear una solicitud.' });
      }
      const body = await parsearBodyJSON(req);
      const emisor = usuarioSesion || body.usuarioSesion || body.usuarioEmisor || body.ofertante;
      const guardado = controladorIntercambio.crearOferta({
        id: body.id,
        idIntercambio: body.idIntercambio,
        usuarioReceptor: body.usuarioReceptor || body.receptor,
        librosOfrecidos: body.librosOfrecidos || (body.libroOfrecido ? [body.libroOfrecido] : []),
        librosSolicitados: body.librosSolicitados || (body.libroSolicitado ? [body.libroSolicitado] : []),
        mensajeInicial: body.mensajeInicial || ''
      }, emisor);
      matchIntercambioService.sincronizarMatches();
      return responderJSON(res, 201, { mensaje: 'Oferta registrada con éxito', oferta: guardado });
    }

    // PUT /api/intercambios/:id -> Modificar términos de la oferta
    if (metodo === 'PUT' && ruta.startsWith('/api/intercambios/')) {
      if (!usuarioSesion) {
        return responderJSON(res, 401, { error: 'Debe iniciar sesión para modificar una oferta.' });
      }
      const idIntercambio = decodeURIComponent(ruta.replace('/api/intercambios/', ''));
      if (idIntercambio.endsWith('/confirmar') || idIntercambio.endsWith('/cancelar')) {
        return responderJSON(res, 404, { error: `Ruta ${metodo} ${ruta} no encontrada.` });
      }
      const body = await parsearBodyJSON(req);
      const oferta = controladorIntercambio.modificarOferta(idIntercambio, body, usuarioSesion);
      matchIntercambioService.sincronizarMatches();
      return responderJSON(res, 200, { mensaje: 'Oferta modificada con éxito', oferta });
    }

    /* ---------------- 5. RUTAS DE CALIFICACIONES / REPUTACIÃ“N ---------------- */
    if (metodo === 'DELETE' && ruta.startsWith('/api/intercambios/')) {
      if (!usuarioSesion) {
        return responderJSON(res, 401, { error: 'Debe iniciar sesión para eliminar un intercambio.' });
      }
      const idIntercambio = decodeURIComponent(ruta.replace('/api/intercambios/', ''));
      const resultado = controladorIntercambio.eliminarOfertaDeLista(idIntercambio, usuarioSesion);
      const mensaje = resultado.oculto
        ? 'Intercambio quitado de tu lista; sigue disponible para calificar.'
        : 'Intercambio cancelado eliminado.';
      return responderJSON(res, 200, { mensaje, ...resultado });
    }

    if (metodo === 'GET' && ruta === '/api/calificaciones') {
      if (!usuarioSesion) {
        return responderJSON(res, 401, { error: 'Debe iniciar sesión para consultar reseñas.' });
      }

      const evaluado = parsedUrl.searchParams.get('evaluado');
      const evaluador = parsedUrl.searchParams.get('evaluador');
      if ((!evaluado && !evaluador) || (evaluado && evaluador)) {
        return responderJSON(res, 400, { error: 'Especifique si desea consultar reseñas recibidas o enviadas.' });
      }
      if ((evaluado && evaluado !== usuarioSesion) || (evaluador && evaluador !== usuarioSesion)) {
        return responderJSON(res, 403, { error: 'Solo puede consultar sus propias reseñas.' });
      }

      const filtro = parsedUrl.searchParams.get('filtro');
      const idIntercambio = parsedUrl.searchParams.get('idIntercambio');
      const tipo = evaluado ? 'evaluado' : 'evaluador';
      const resenas = calificacionPersistencia.buscarPorPredicado(calificacion =>
        calificacion[tipo] === usuarioSesion &&
        (!filtro || filtro === 'todas' || calificacion.tipo === filtro) &&
        (!idIntercambio || calificacion.idIntercambio === idIntercambio)
      );
      return responderJSON(res, 200, resenas);
    }

    if (metodo === 'POST' && ruta === '/api/calificaciones') {
      if (!usuarioSesion) {
        return responderJSON(res, 401, { error: 'Debe iniciar sesión para calificar.' });
      }
      const body = await parsearBodyJSON(req);
      if (body.evaluador && body.evaluador !== usuarioSesion) {
        return responderJSON(res, 403, { error: 'No puede calificar en nombre de otro usuario.' });
      }

      const calificacion = new Calificacion({
        ...body,
        id: body.id || `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`,
        evaluador: usuarioSesion
      });
      const errorValidacion = calificacion.validar();
      if (errorValidacion) {
        return responderJSON(res, 400, { error: errorValidacion });
      }

      const intercambio = controladorIntercambio.obtenerOfertaPorId(calificacion.idIntercambio);
      if (!intercambio || intercambio.estado !== 'Finalizado') {
        return responderJSON(res, 400, { error: 'Solo se pueden calificar intercambios finalizados.' });
      }
      const participantes = [intercambio.usuarioEmisor, intercambio.usuarioReceptor];
      if (!participantes.some(usuario => String(usuario).toLowerCase() === usuarioSesion.toLowerCase())) {
        return responderJSON(res, 403, { error: 'Usted no participó en este intercambio.' });
      }
      const contraparte = participantes.find(usuario =>
        String(usuario).toLowerCase() !== usuarioSesion.toLowerCase()
      );
      if (!contraparte || contraparte.toLowerCase() !== calificacion.evaluado.toLowerCase()) {
        return responderJSON(res, 400, { error: 'El lector evaluado no corresponde a este intercambio.' });
      }

      const duplicada = calificacionPersistencia.buscarPorPredicado(registro =>
        registro.evaluador === usuarioSesion &&
        registro.idIntercambio === calificacion.idIntercambio &&
        registro.tipo === calificacion.tipo
      ).length > 0;
      if (duplicada) {
        return responderJSON(res, 409, { error: 'Usted ya calificó este intercambio.' });
      }

      const guardada = calificacionPersistencia.guardar(calificacion);
      return responderJSON(res, 201, { mensaje: 'Calificacion registrada con exito', calificacion: guardada });
    }

    // Ruta no encontrada
    return responderJSON(res, 404, { error: `Ruta ${metodo} ${ruta} no encontrada.` });

  } catch (error) {
    console.error(`[Servidor] Error al procesar ${metodo} ${ruta}:`, error.message);
    const mensaje = ruta.startsWith('/api/calificaciones')
      ? 'No se pudo completar la operación de calificación. Intente nuevamente más tarde.'
      : error.message;
    return responderJSON(res, 400, { error: mensaje });
  }
});

// Si se ejecuta directamente desde node:
if (require.main === module) {
  servidor.listen(PUERTO, () => {
    console.log(`ðŸš€ Servidor Swop-For-All escuchando en http://localhost:${PUERTO}`);
  });
}

module.exports = servidor;

