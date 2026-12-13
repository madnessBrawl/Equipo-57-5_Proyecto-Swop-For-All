import { provideRouter } from '@angular/router';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NEVER, Observable, of } from 'rxjs';
import { InventarioComponent } from './inventario.component';
import { Libro } from '../modelos/intercambio.model';
import { GoogleBooksService } from '../servicios/google-books.service';

describe('InventarioComponent', () => {
  let inventarioCache: Libro[] | null;
  let inventarioRespuesta: Observable<Libro[]>;
  let solicitudesDeAlta: number;
  let solicitudesDeActualizacion: number;
  let solicitudesDeEliminacion: number;
  let fixture: ComponentFixture<InventarioComponent>;

  beforeEach(() => {
    const valores = new Map<string, string>();
    const almacenamiento: Storage = {
      get length() { return valores.size; },
      clear: () => valores.clear(),
      getItem: clave => valores.get(clave) ?? null,
      key: indice => [...valores.keys()][indice] ?? null,
      removeItem: clave => valores.delete(clave),
      setItem: (clave, valor) => valores.set(clave, String(valor))
    };
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: almacenamiento });
    localStorage.setItem('usuarioLogueado', JSON.stringify({ usuario: 'ana' }));

    inventarioCache = null;
    inventarioRespuesta = of([]);
    solicitudesDeAlta = 0;
    solicitudesDeActualizacion = 0;
    solicitudesDeEliminacion = 0;
    const servicioMock = {
      obtenerInventarioEnCache: () => inventarioCache ? [...inventarioCache] : null,
      actualizarInventarioEnCache: (_usuario: string, libros: Libro[]) => inventarioCache = [...libros],
      obtenerInventarioUsuario: () => inventarioRespuesta,
      añadirLibroAInventario: () => {
        solicitudesDeAlta += 1;
        return of({
          mensaje: 'libro añadido exitosamente',
          libro: {
            id: 'libro-1',
            titulo: 'Rayuela',
            autores: ['Julio Cortázar'],
            disponible: true
          }
        });
      },
      actualizarLibroEnInventario: (libro: Libro) => {
        solicitudesDeActualizacion += 1;
        return of(libro);
      },
      eliminarLibroDelInventario: () => {
        solicitudesDeEliminacion += 1;
        return of(undefined);
      }
    };

    TestBed.configureTestingModule({
      imports: [InventarioComponent],
      providers: [
        provideRouter([]),
        { provide: GoogleBooksService, useValue: servicioMock }
      ]
    });
  });

  it('muestra el inventario en caché mientras actualiza los datos del backend', () => {
    inventarioCache = [new Libro('libro-cache', 'Libro en caché', 'Autora')];
    inventarioRespuesta = NEVER;
    fixture = TestBed.createComponent(InventarioComponent);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Libro en caché');
    expect(fixture.componentInstance.cargando).toBe(false);
  });

  it('rechaza un ISBN que no tenga exactamente 13 dígitos', () => {
    fixture = TestBed.createComponent(InventarioComponent);
    fixture.detectChanges();
    fixture.componentInstance.titulo = 'Rayuela';
    fixture.componentInstance.isbn = '978123';

    fixture.componentInstance.agregarLibro();

    expect(fixture.componentInstance.error).toContain('exactamente 13 dígitos');
    expect(solicitudesDeAlta).toBe(0);
  });

  it('permite intentar guardar sin obligatorios y los marca en rojo', () => {
    fixture = TestBed.createComponent(InventarioComponent);
    fixture.componentInstance.mostrarFormulario = true;
    fixture.detectChanges();

    const boton = fixture.nativeElement.querySelector('button[type="submit"]') as HTMLButtonElement;
    expect(boton.disabled).toBe(false);
    boton.click();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[name="titulo"]').classList).toContain('campo-invalido');
    expect(fixture.nativeElement.querySelector('[name="isbn"]').classList).toContain('campo-invalido');
    expect(fixture.componentInstance.error).toContain('título y el ISBN');
    expect(solicitudesDeAlta).toBe(0);
  });

  it('permite guardar con título e ISBN aunque los campos opcionales estén vacíos', () => {
    fixture = TestBed.createComponent(InventarioComponent);
    fixture.detectChanges();
    fixture.componentInstance.titulo = 'Rayuela';
    fixture.componentInstance.isbn = '9781234567890';

    fixture.componentInstance.agregarLibro();

    expect(solicitudesDeAlta).toBe(1);
    expect(fixture.componentInstance.mostrarConfirmacion).toBe(true);
  });

  it('advierte y descarta los cambios si se cancela una edición sin guardar', () => {
    const libro = new Libro('libro-1', 'Rayuela', 'Julio Cortázar');
    inventarioCache = [libro];
    inventarioRespuesta = of([libro]);
    fixture = TestBed.createComponent(InventarioComponent);
    fixture.detectChanges();

    const componente = fixture.componentInstance;
    componente.iniciarEdicion(libro);
    componente.borradorLibro!.titulo = 'Rayuela modificada';
    componente.solicitarCancelarEdicion();

    expect(componente.mostrarConfirmacionAccion).toBe('salir');
    componente.confirmarAccion();

    expect(componente.libroEditandoId).toBeNull();
    expect(componente.libros[0].titulo).toBe('Rayuela');
  });

  it('muestra la confirmación de la aplicación al navegar con cambios sin guardar', async () => {
    const libro = new Libro('libro-1', 'Rayuela', 'Julio Cortázar');
    inventarioCache = [libro];
    inventarioRespuesta = of([libro]);
    fixture = TestBed.createComponent(InventarioComponent);
    fixture.detectChanges();

    const componente = fixture.componentInstance;
    componente.iniciarEdicion(libro);
    componente.borradorLibro!.titulo = 'Rayuela modificada';
    const resultadoNavegacion = componente.puedeSalir();
    fixture.detectChanges(false);

    expect(componente.mostrarConfirmacionAccion).toBe('salir');
    expect(fixture.nativeElement.textContent).toContain('Tus modificaciones no fueron guardadas');
    componente.cancelarConfirmacion();
    await expect(resultadoNavegacion).resolves.toBe(false);
    fixture.destroy();
  });

  it('pide confirmar antes de persistir una edición', () => {
    const libro = new Libro('libro-1', 'Rayuela', 'Julio Cortázar');
    inventarioCache = [libro];
    inventarioRespuesta = of([libro]);
    fixture = TestBed.createComponent(InventarioComponent);
    fixture.detectChanges();

    const componente = fixture.componentInstance;
    componente.iniciarEdicion(libro);
    componente.borradorLibro!.titulo = 'Rayuela modificada';
    componente.solicitarGuardarEdicion();

    expect(componente.mostrarConfirmacionAccion).toBe('guardar');
    expect(solicitudesDeActualizacion).toBe(0);
    componente.confirmarAccion();

    expect(solicitudesDeActualizacion).toBe(1);
    expect(componente.libros[0].titulo).toBe('Rayuela modificada');
  });

  it('solicita confirmación antes de eliminar un libro', () => {
    const libro = new Libro('libro-1', 'Rayuela', 'Julio Cortázar');
    inventarioCache = [libro];
    inventarioRespuesta = of([libro]);
    fixture = TestBed.createComponent(InventarioComponent);
    fixture.detectChanges();

    const componente = fixture.componentInstance;
    componente.solicitarEliminarLibro(libro);

    expect(componente.mostrarConfirmacionAccion).toBe('eliminar');
    expect(solicitudesDeEliminacion).toBe(0);
    componente.confirmarAccion();

    expect(solicitudesDeEliminacion).toBe(1);
    expect(componente.libros).toEqual([]);
  });
});
