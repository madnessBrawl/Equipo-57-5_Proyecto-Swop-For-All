const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const AdministradorPersistencia = require('../Persistencia/AdministradorPersistencia');
const ComunidadPersistencia = require('../Persistencia/ComunidadPersistencia');
const InvitacionComunidadPersistencia = require('../Persistencia/InvitacionComunidadPersistencia');

const archivosTemp = [];

function archivoTemporal(prefijo) {
  const nombre = `${prefijo}-sprint2-${process.pid}-${Date.now()}-${archivosTemp.length}.json`;
  archivosTemp.push(path.join(__dirname, '..', 'Persistencia', nombre));
  return nombre;
}

test.after(() => {
  for (const archivo of archivosTemp) {
    if (fs.existsSync(archivo)) fs.unlinkSync(archivo);
  }
});

test('AdministradorPersistencia: autentica administrador01 con clave cifrada en espacio aparte', () => {
  const adminPers = new AdministradorPersistencia(archivoTemporal('admin'));

  const ok = adminPers.verificarCredenciales('administrador01', 'MrBadguy005');
  assert.ok(ok);
  assert.equal(ok.rol, 'administrador');
  assert.equal(ok.clave, undefined);

  assert.equal(adminPers.verificarCredenciales('administrador01', 'incorrecta'), null);
  assert.equal(adminPers.esAdministrador('administrador01'), true);
  assert.equal(adminPers.esAdministrador('lector_normal'), false);
});

test('Historia 1: Solo el creador o el administrador de página pueden eliminar una comunidad', () => {
  const comPers = new ComunidadPersistencia(archivoTemporal('comunidades'));
  comPers.guardar({
    id: 'com_1',
    nombre: 'Lectores Nocturnos',
    descripcion: 'Club de lectura',
    genero: 'Misterio',
    tipo: 'publico',
    creador: 'ana_lectora',
    administradores: ['ana_lectora'],
    miembros: ['ana_lectora', 'carlos_lector']
  });

  // Miembro no creador no puede eliminar
  assert.throws(
    () => comPers.eliminarComunidad('com_1', 'carlos_lector', false),
    /No puede hacer la acción, solo para el creador de la comunidad/
  );
  assert.ok(comPers.buscarPorId('com_1'));

  // Creador sí puede eliminar y expulsa a los miembros
  const res = comPers.eliminarComunidad('com_1', 'ana_lectora', false);
  assert.equal(res.exito, true);
  assert.deepEqual(res.miembrosExpulsados, ['ana_lectora', 'carlos_lector']);
  assert.equal(comPers.buscarPorId('com_1'), null);
});

test('Historia 2: Invitaciones y eliminación múltiple de miembros con validaciones de rol y estado', () => {
  const comPers = new ComunidadPersistencia(archivoTemporal('comunidades'));
  const invPers = new InvitacionComunidadPersistencia(archivoTemporal('invitaciones'));

  comPers.guardar({
    id: 'com_2',
    nombre: 'Club Sci-Fi',
    descripcion: 'Ciencia ficción',
    genero: 'Ciencia-ficción',
    tipo: 'publico',
    creador: 'ana_lectora',
    administradores: ['ana_lectora'],
    miembros: ['ana_lectora']
  });

  // Sin miembros (solo admin) no puede eliminar miembros
  assert.throws(
    () => comPers.eliminarMiembros('com_2', ['carlos_lector'], 'ana_lectora'),
    /No hay miembros dentro de la comunidad/
  );

  // Enviar invitación, aceptar y unir a la comunidad
  const inv1 = invPers.crearInvitacion({
    idComunidad: 'com_2',
    nombreComunidad: 'Club Sci-Fi',
    admin: 'ana_lectora',
    lectorInvitado: 'carlos_lector'
  });
  assert.equal(invPers.obtenerPendientesParaLector('carlos_lector').length, 1);

  invPers.responderInvitacion(inv1.id, 'carlos_lector', true);
  comPers.unirMiembro('com_2', 'carlos_lector');
  assert.equal(comPers.buscarPorId('com_2').miembros.length, 2);

  // Enviar segunda invitación y rechazar -> notifica al admin una sola vez
  const inv2 = invPers.crearInvitacion({
    idComunidad: 'com_2',
    nombreComunidad: 'Club Sci-Fi',
    admin: 'ana_lectora',
    lectorInvitado: 'maria_books'
  });
  invPers.responderInvitacion(inv2.id, 'maria_books', false);
  const rechazadas = invPers.obtenerRespuestasRechazadasParaAdmin('ana_lectora');
  assert.equal(rechazadas.length, 1);
  assert.equal(invPers.obtenerRespuestasRechazadasParaAdmin('ana_lectora').length, 0);

  // Un miembro normal no puede eliminar miembros
  assert.throws(
    () => comPers.eliminarMiembros('com_2', ['carlos_lector'], 'carlos_lector'),
    /Acción no permitida, solo el admin puede añadir\/eliminar/
  );

  // El admin sí puede eliminar al miembro
  const actualizada = comPers.eliminarMiembros('com_2', ['carlos_lector'], 'ana_lectora');
  assert.deepEqual(actualizada.miembros, ['ana_lectora']);
});

test('Historia 3: Eliminación masiva por administrador y limpieza automática de perfiles borrados', () => {
  const comPers = new ComunidadPersistencia(archivoTemporal('comunidades'));
  comPers.guardar({
    id: 'com_a',
    nombre: 'Comunidad A',
    creador: 'ana_lectora',
    miembros: ['ana_lectora', 'perfil_borrado']
  });
  comPers.guardar({
    id: 'com_b',
    nombre: 'Comunidad B',
    creador: 'carlos_lector',
    miembros: ['carlos_lector']
  });

  // Limpiar perfiles eliminados
  const cambios = comPers.limpiarMiembrosInexistentes(['ana_lectora', 'carlos_lector']);
  assert.equal(cambios, 1);
  assert.deepEqual(comPers.buscarPorId('com_a').miembros, ['ana_lectora']);

  // Eliminación masiva por administrador de la página
  const res = comPers.eliminarComunidadesPorAdmin(['com_a', 'com_b']);
  assert.equal(res.exito, true);
  assert.equal(res.eliminadas.length, 2);
  assert.deepEqual(comPers.obtenerTodos(), []);
});

test('Abandonar comunidad: solo los miembros pueden abandonar, no el admin', () => {
  const comPers = new ComunidadPersistencia(archivoTemporal('comunidades'));
  comPers.guardar({
    id: 'com_leave',
    nombre: 'Lectores Unidos',
    creador: 'ana_lectora',
    administradores: ['ana_lectora'],
    miembros: ['ana_lectora', 'carlos_lector']
  });

  // El admin no puede abandonar su propia comunidad
  assert.throws(
    () => comPers.abandonarComunidad('com_leave', 'ana_lectora'),
    /Solo los miembros pueden abandonar la comunidad/
  );

  // El miembro sí puede abandonar
  const res = comPers.abandonarComunidad('com_leave', 'carlos_lector');
  assert.equal(res.exito, true);
  assert.equal(res.mensaje, 'Saliste existosamente de la comunidad');
  assert.deepEqual(comPers.buscarPorId('com_leave').miembros, ['ana_lectora']);
});
