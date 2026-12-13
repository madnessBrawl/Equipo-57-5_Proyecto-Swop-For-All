import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Libro } from '../modelos/intercambio.model';
import { GoogleBooksService } from './google-books.service';

describe('GoogleBooksService', () => {
  let servicio: GoogleBooksService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [GoogleBooksService, provideHttpClient(), provideHttpClientTesting()]
    });
    servicio = TestBed.inject(GoogleBooksService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  const respuestaLibro = {
    id: 'libro-1',
    titulo: 'Rayuela',
    autores: ['Julio Cortázar'],
    descripcion: '',
    portadaUrl: '',
    isbn: '',
    categorias: ['General'],
    disponible: true
  };

  it('normaliza la respuesta anidada del backend', () => {
    let idGuardado: string | undefined;
    servicio.añadirLibroAInventario(new Libro('', 'Rayuela', 'Julio Cortázar'), 'ana')
      .subscribe(respuesta => idGuardado = respuesta.libro.id);

    const request = http.expectOne('http://localhost:3000/api/libros');
    expect(request.request.method).toBe('POST');
    expect(request.request.headers.get('x-usuario')).toBe('ana');
    request.flush({ mensaje: 'libro añadido exitosamente', libro: respuestaLibro });

    expect(idGuardado).toBe('libro-1');
  });

  it('normaliza una respuesta plana para evitar dejar el formulario en guardado', () => {
    let idGuardado: string | undefined;
    servicio.añadirLibroAInventario(new Libro('', 'Rayuela', 'Julio Cortázar'), 'ana')
      .subscribe(respuesta => idGuardado = respuesta.libro.id);

    const request = http.expectOne('http://localhost:3000/api/libros');
    request.flush({ mensaje: 'libro añadido exitosamente', ...respuestaLibro });

    expect(idGuardado).toBe('libro-1');
  });

  it('rechaza respuestas que no confirman el libro persistido', () => {
    let mensajeError = '';
    servicio.añadirLibroAInventario(new Libro('', 'Rayuela', 'Julio Cortázar'), 'ana')
      .subscribe({ error: error => mensajeError = error.message });

    const request = http.expectOne('http://localhost:3000/api/libros');
    request.flush({ mensaje: 'libro añadido exitosamente' });

    expect(mensajeError).toContain('no confirmó el libro guardado');
  });

  it('consulta el catálogo global compartido y conserva el propietario', () => {
    let propietario = '';
    servicio.obtenerCatalogoGlobal().subscribe(libros => propietario = libros[0].propietario);

    const request = http.expectOne('http://localhost:3000/api/libros');
    expect(request.request.method).toBe('GET');
    request.flush([{ ...respuestaLibro, propietario: 'maria' }]);

    expect(propietario).toBe('maria');
  });

  it('carga el inventario del backend en lugar de depender solo del almacenamiento local', () => {
    let titulo = '';
    servicio.obtenerInventarioUsuario('ana').subscribe(libros => titulo = libros[0].titulo);

    const request = http.expectOne('http://localhost:3000/api/libros/inventario/ana');
    expect(request.request.method).toBe('GET');
    expect(request.request.headers.get('x-usuario')).toBe('ana');
    request.flush([respuestaLibro]);

    expect(titulo).toBe('Rayuela');
  });

  it('actualiza el libro y sincroniza la caché tras confirmación del backend', () => {
    let tituloActualizado = '';
    servicio.actualizarInventarioEnCache('ana', [new Libro('libro-1', 'Rayuela', 'Julio Cortázar')]);
    servicio.actualizarLibroEnInventario(
      new Libro('libro-1', 'Rayuela editada', 'Julio Cortázar'),
      'ana'
    ).subscribe(libro => tituloActualizado = libro.titulo);

    const request = http.expectOne('http://localhost:3000/api/libros/libro-1');
    expect(request.request.method).toBe('PUT');
    expect(request.request.headers.get('x-usuario')).toBe('ana');
    request.flush({ libro: { ...respuestaLibro, titulo: 'Rayuela editada' } });

    expect(tituloActualizado).toBe('Rayuela editada');
    expect(servicio.obtenerInventarioEnCache('ana')?.[0].titulo).toBe('Rayuela editada');
  });

  it('elimina el libro de la caché después de una respuesta satisfactoria', () => {
    servicio.actualizarInventarioEnCache('ana', [new Libro('libro-1', 'Rayuela', 'Julio Cortázar')]);
    servicio.eliminarLibroDelInventario('libro-1', 'ana').subscribe();

    const request = http.expectOne('http://localhost:3000/api/libros/libro-1');
    expect(request.request.method).toBe('DELETE');
    expect(request.request.headers.get('x-usuario')).toBe('ana');
    request.flush({ mensaje: 'Libro eliminado exitosamente.' });

    expect(servicio.obtenerInventarioEnCache('ana')).toEqual([]);
  });
});
