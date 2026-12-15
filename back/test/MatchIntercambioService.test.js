const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const IntercambioPersistencia = require('../Persistencia/IntercambioPersistencia');
const Libro = require('../models/Libro');
const LibroPersistencia = require('../Persistencia/LibroPersistencia');
const LibroRepository = require('../Repositorio/LibroRepository');
const ListaDeseadosPersistencia = require('../Persistencia/ListaDeseadosPersistencia');
const NotificacionPersistencia = require('../Persistencia/NotificacionPersistencia');
const ControladorIntercambio = require('../controllers/intercambioController');
const MatchIntercambioService = require('../Service/MatchIntercambioService');

const nombreBase = `match-test-${process.pid}`;
const archivos = new Set();
test.after(() => {
  for (const archivo of archivos) {
    fs.rmSync(path.join(__dirname, '..', 'Persistencia', archivo), { force: true });
  }
});

function crearEscenario(sufijo) {
  const archivosEscenario = [
    `${nombreBase}-${sufijo}-libros.json`,
    `${nombreBase}-${sufijo}-deseados.json`,
    `${nombreBase}-${sufijo}-notificaciones.json`,
    `${nombreBase}-${sufijo}-intercambios.json`
  ];
  archivosEscenario.forEach(archivo => archivos.add(archivo));
  const persistenciaLibros = new LibroPersistencia([], undefined, archivosEscenario[0]);
  const libroRepository = new LibroRepository({ persistencia: persistenciaLibros });
  const deseados = new ListaDeseadosPersistencia([], archivosEscenario[1]);
  const notificaciones = new NotificacionPersistencia([], archivosEscenario[2]);
  const intercambios = new IntercambioPersistencia(archivosEscenario[3]);
  const controladorIntercambio = new ControladorIntercambio(
    intercambios,
    undefined,
    null,
    libroRepository,
    notificaciones
  );
  const servicio = new MatchIntercambioService({
    libroRepository,
    listaDeseadosPersistencia: deseados,
    notificacionPersistencia: notificaciones,
    controladorIntercambio
  });
  libroRepository.registrarLibro(new Libro({
    id: 'ana-dune',
    titulo: 'DUNE',
    autores: ['Frank Herbert'],
    propietario: 'ana'
  }));
  libroRepository.registrarLibro(new Libro({
    id: 'luis-principito',
    titulo: 'El Principito',
    autores: ['Antoine de Saint-Exupéry'],
    propietario: 'luis'
  }));
  deseados.agregar('ana', { titulo: 'el principito', autor: 'Cualquier autor', anio: 1900 });
  deseados.agregar('luis', { titulo: 'dune', autor: '', anio: null });
  return { servicio, deseados, libroRepository, notificaciones, controladorIntercambio };
}

test('crea y mantiene una sola notificación para cada usuario con títulos recíprocos sin distinguir mayúsculas', () => {
  const escenario = crearEscenario('dedupe');

  assert.equal(escenario.servicio.sincronizarMatches(), 1);
  assert.equal(escenario.servicio.sincronizarMatches(), 1);

  const ana = escenario.notificaciones.buscarPorUsuario('ana');
  const luis = escenario.notificaciones.buscarPorUsuario('luis');
  assert.equal(ana.length, 1);
  assert.equal(luis.length, 1);
  assert.equal(ana[0].tipo, 'match_intercambio');
  assert.equal(ana[0].idMatch, luis[0].idMatch);
  assert.match(ana[0].mensaje, /DUNE/);
  assert.match(ana[0].mensaje, /El Principito/);
});

test('elimina una notificación solo para su dueño y mantiene descartado su match', () => {
  const escenario = crearEscenario('descartar');
  escenario.servicio.sincronizarMatches();
  const matchAna = escenario.notificaciones.buscarPorUsuario('ana')[0];
  const matchLuis = escenario.notificaciones.buscarPorUsuario('luis')[0];
  const normalAna = escenario.notificaciones.crear({
    usuarioDestino: 'ana',
    tipo: 'nueva_oferta',
    mensaje: 'Tienes una nueva oferta.'
  });

  assert.equal(escenario.notificaciones.eliminarNotificacion(normalAna.id, 'otra-persona'), null);
  assert.equal(escenario.notificaciones.eliminarNotificacion(normalAna.id, 'ana').id, normalAna.id);
  assert.equal(escenario.notificaciones.eliminarNotificacion(matchAna.id, 'ana').id, matchAna.id);

  escenario.servicio.sincronizarMatches();
  assert.deepEqual(escenario.notificaciones.buscarPorUsuario('ana'), []);
  assert.equal(escenario.notificaciones.buscarPorUsuario('luis')[0].id, matchLuis.id);

  const deseoDeLuis = escenario.deseados.buscarPorUsuario('luis')[0];
  escenario.deseados.eliminarDeUsuario(deseoDeLuis.id, 'luis');
  escenario.servicio.sincronizarMatches();
  escenario.deseados.agregar('luis', { titulo: 'dune' });
  escenario.servicio.sincronizarMatches();
  assert.equal(escenario.notificaciones.buscarPorUsuario('ana').length, 1);
});

test('solo crea notificaciones si las dos listas se corresponden con inventarios mutuos', () => {
  const escenario = crearEscenario('reciproco');
  const deseoDeLuis = escenario.deseados.buscarPorUsuario('luis')[0];
  escenario.deseados.eliminarDeUsuario(deseoDeLuis.id, 'luis');

  assert.equal(escenario.servicio.sincronizarMatches(), 0);
  assert.deepEqual(escenario.notificaciones.buscarPorUsuario('ana'), []);
  assert.deepEqual(escenario.notificaciones.buscarPorUsuario('luis'), []);

  escenario.deseados.agregar('luis', { titulo: 'dune' });
  assert.equal(escenario.servicio.sincronizarMatches(), 1);
  assert.equal(escenario.notificaciones.buscarPorUsuario('ana').length, 1);
  assert.equal(escenario.notificaciones.buscarPorUsuario('luis').length, 1);
});

test('al aceptar el match crea una oferta normal para la contraparte y elimina ambas notificaciones de match', () => {
  const escenario = crearEscenario('aceptar');
  escenario.servicio.sincronizarMatches();
  const notificacion = escenario.notificaciones.buscarPorUsuario('ana')[0];

  const respuesta = escenario.servicio.aceptarMatch(notificacion.id, 'ana');

  assert.equal(respuesta.oferta.usuarioEmisor, 'ana');
  assert.equal(respuesta.oferta.usuarioReceptor, 'luis');
  assert.deepEqual(respuesta.oferta.librosOfrecidos.map(libro => libro.id), ['ana-dune']);
  assert.deepEqual(respuesta.oferta.librosSolicitados.map(libro => libro.id), ['luis-principito']);
  assert.deepEqual(escenario.notificaciones.buscarPorUsuario('ana'), []);
  const notificacionesLuis = escenario.notificaciones.buscarPorUsuario('luis');
  assert.equal(notificacionesLuis.length, 1);
  assert.equal(notificacionesLuis[0].tipo, 'nueva_oferta');
  assert.equal(notificacionesLuis[0].idIntercambio, respuesta.oferta.idIntercambio);
});

test('rechaza la aceptación de una notificación ajena y elimina matches que ya no están vigentes', () => {
  const escenario = crearEscenario('obsoleto');
  escenario.servicio.sincronizarMatches();
  const notificacion = escenario.notificaciones.buscarPorUsuario('ana')[0];

  assert.throws(
    () => escenario.servicio.aceptarMatch(notificacion.id, 'otra-persona'),
    /no existe o no pertenece/
  );

  escenario.libroRepository.actualizarDisponibilidad('luis-principito', false);
  assert.throws(
    () => escenario.servicio.aceptarMatch(notificacion.id, 'ana'),
    /ya no está disponible/
  );
  assert.deepEqual(escenario.notificaciones.buscarPorUsuario('ana'), []);
  assert.deepEqual(escenario.notificaciones.buscarPorUsuario('luis'), []);
});
