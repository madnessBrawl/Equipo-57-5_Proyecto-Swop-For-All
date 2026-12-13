import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, HostListener, OnInit } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { finalize } from 'rxjs/operators';
import { Libro } from '../modelos/intercambio.model';
import { GoogleBooksService, RespuestaAñadirLibro } from '../servicios/google-books.service';

@Component({
  selector: 'app-inventario',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './inventario.component.html',
  styleUrl: './inventario.component.css'
})
export class InventarioComponent implements OnInit {
  @HostListener('window:beforeunload', ['$event'])
  advertirSalidaDelNavegador(evento: BeforeUnloadEvent): void {
    if (!this.hayCambiosSinGuardar) return;
    evento.preventDefault();
    evento.returnValue = '';
  }

  usuarioActual: string | null = null;
  libros: Libro[] = [];
  cargando = false;
  guardando = false;
  guardandoEdicion = false;
  eliminandoLibro = false;
  mostrarFormulario = false;
  mostrarConfirmacion = false;
  pestanaActual: 'inventario' | 'eliminar' = 'inventario';
  libroEditandoId: string | null = null;
  borradorLibro: Libro | null = null;
  mostrarConfirmacionAccion: 'guardar' | 'eliminar' | 'salir' | null = null;
  libroPendiente: Libro | null = null;
  pestanaPendiente: 'inventario' | 'eliminar' | null = null;
  tituloLibroAnadido = '';
  error = '';
  intentoGuardar = false;
  intentoGuardarEdicion = false;
  private versionInventario = 0;
  private estadoInicialEdicion = '';
  private promesaSalida: Promise<boolean> | null = null;
  private resolverSalida: ((permitirSalida: boolean) => void) | null = null;

  titulo = '';
  autor = '';
  descripcion = '';
  isbn = '';
  categoria = '';

  constructor(
    private readonly router: Router,
    private readonly librosService: GoogleBooksService,
    private readonly changeDetector: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    try {
      const sesion = JSON.parse(localStorage.getItem('usuarioLogueado') || 'null') as { usuario?: string } | null;
      this.usuarioActual = sesion?.usuario?.trim() || null;
    } catch {
      this.usuarioActual = null;
    }

    if (!this.usuarioActual) {
      this.router.navigate(['/']);
      return;
    }
    const inventarioEnCache = this.librosService.obtenerInventarioEnCache(this.usuarioActual);
    if (inventarioEnCache !== null) {
      this.libros = inventarioEnCache;
      this.cargarInventario(true);
    } else {
      this.cargarInventario();
    }
  }

  cargarInventario(silencioso = false): void {
    const usuario = this.usuarioActual;
    if (!usuario) return;
    const versionConsulta = this.versionInventario;
    if (!silencioso) this.cargando = true;
    this.error = '';
    this.librosService.obtenerInventarioUsuario(usuario).subscribe({
      next: libros => {
        if (versionConsulta !== this.versionInventario) return;
        this.libros = libros;
        this.librosService.actualizarInventarioEnCache(usuario, libros);
        this.cargando = false;
        this.changeDetector.markForCheck();
      },
      error: (error: unknown) => {
        if (versionConsulta !== this.versionInventario) return;
        const hayInventarioEnCache = this.librosService.obtenerInventarioEnCache(usuario) !== null;
        this.error = hayInventarioEnCache
          ? 'No fue posible actualizar el inventario; se muestran los últimos datos cargados.'
          : this.mensajeErrorInventario(error);
        this.cargando = false;
        this.changeDetector.markForCheck();
      }
    });
  }

  agregarLibro(): void {
    const usuario = this.usuarioActual;
    if (!usuario) return;

    this.intentoGuardar = true;
    const titulo = this.titulo.trim();
    const isbn = this.isbn.trim();
    if (!titulo || !isbn) {
      this.error = 'El título y el ISBN son obligatorios.';
      return;
    }

    if (!/^\d{13}$/.test(isbn)) {
      this.error = 'El ISBN debe tener exactamente 13 dígitos.';
      return;
    }

    const libro = new Libro(
      '',
      titulo,
      this.autor.trim(),
      true,
      '',
      this.descripcion.trim(),
      isbn,
      this.categoria.trim() || 'General'
    );

    this.guardando = true;
    this.error = '';
    this.librosService.añadirLibroAInventario(libro, usuario).pipe(
      finalize(() => {
        this.guardando = false;
        this.changeDetector.markForCheck();
      })
    ).subscribe({
      next: respuesta => {
        const libroAñadido = this.convertirLibro(respuesta);
        this.versionInventario += 1;
        this.libros = [libroAñadido, ...this.libros.filter(actual => actual.id !== libroAñadido.id)];
        this.librosService.actualizarInventarioEnCache(usuario, this.libros);
        this.cargando = false;
        this.tituloLibroAnadido = libroAñadido.titulo;
        this.limpiarFormulario();
        this.mostrarFormulario = false;
        this.error = '';
        this.mostrarConfirmacion = true;
        this.changeDetector.markForCheck();
      },
      error: (error: unknown) => {
        const mensajeServidor = error instanceof HttpErrorResponse && typeof error.error?.error === 'string'
          ? error.error.error
          : null;
        this.error = mensajeServidor ||
          (error instanceof Error && error.name !== 'TimeoutError' ? error.message : '') ||
          'No se recibió confirmación del backend. Revise el inventario antes de volver a intentarlo.';
        this.changeDetector.markForCheck();
      }
    });
  }

  volverAlInventario(): void {
    this.mostrarConfirmacion = false;
  }

  get hayCambiosSinGuardar(): boolean {
    return Boolean(this.borradorLibro && this.serializarBorrador() !== this.estadoInicialEdicion);
  }

  get isbnEdicionInvalido(): boolean {
    const isbn = this.borradorLibro?.isbn.trim() || '';
    return Boolean(isbn && !/^\d{13}$/.test(isbn));
  }

  puedeSalir(): boolean | Promise<boolean> {
    if (!this.hayCambiosSinGuardar) return true;
    if (this.promesaSalida) return this.promesaSalida;

    this.pestanaPendiente = null;
    this.mostrarConfirmacionAccion = 'salir';
    this.changeDetector.markForCheck();
    this.promesaSalida = new Promise<boolean>(resolve => {
      this.resolverSalida = resolve;
    });
    return this.promesaSalida;
  }

  cambiarPestana(pestana: 'inventario' | 'eliminar'): void {
    if (pestana === this.pestanaActual) return;
    if (this.hayCambiosSinGuardar) {
      this.pestanaPendiente = pestana;
      this.mostrarConfirmacionAccion = 'salir';
      return;
    }
    this.cerrarEdicion();
    this.pestanaActual = pestana;
  }

  iniciarEdicion(libro: Libro): void {
    this.libroEditandoId = libro.id;
    this.borradorLibro = new Libro(
      libro.id,
      libro.titulo,
      libro.autor,
      libro.disponible,
      libro.portadaUrl,
      libro.descripcion,
      libro.isbn,
      libro.categoria
    );
    this.estadoInicialEdicion = this.serializarBorrador();
    this.intentoGuardarEdicion = false;
    this.error = '';
  }

  solicitarCancelarEdicion(): void {
    if (this.hayCambiosSinGuardar) {
      this.pestanaPendiente = null;
      this.mostrarConfirmacionAccion = 'salir';
      return;
    }
    this.cerrarEdicion();
  }

  solicitarGuardarEdicion(): void {
    const borrador = this.borradorLibro;
    if (!borrador) return;
    this.intentoGuardarEdicion = true;
    if (!borrador.titulo.trim()) {
      this.error = 'El título es obligatorio.';
      return;
    }
    if (borrador.isbn.trim() && !/^\d{13}$/.test(borrador.isbn.trim())) {
      this.error = 'El ISBN debe tener exactamente 13 dígitos.';
      return;
    }
    this.error = '';
    this.mostrarConfirmacionAccion = 'guardar';
  }

  solicitarEliminarLibro(libro: Libro): void {
    this.libroPendiente = libro;
    this.mostrarConfirmacionAccion = 'eliminar';
  }

  confirmarAccion(): void {
    const accion = this.mostrarConfirmacionAccion;
    this.mostrarConfirmacionAccion = null;
    if (accion === 'guardar') this.guardarEdicion();
    if (accion === 'eliminar') this.eliminarLibro();
    if (accion === 'salir') {
      this.cerrarEdicion();
      if (this.pestanaPendiente) this.pestanaActual = this.pestanaPendiente;
      this.pestanaPendiente = null;
      this.resolverDecisionSalida(true);
    }
  }

  private guardarEdicion(): void {
    const usuario = this.usuarioActual;
    const borrador = this.borradorLibro;
    if (!usuario || !borrador) return;

    const libro = new Libro(
      borrador.id,
      borrador.titulo.trim(),
      borrador.autor.trim(),
      borrador.disponible,
      borrador.portadaUrl,
      borrador.descripcion.trim(),
      borrador.isbn.trim(),
      borrador.categoria.trim() || 'General'
    );
    this.guardandoEdicion = true;
    this.librosService.actualizarLibroEnInventario(libro, usuario).pipe(
      finalize(() => {
        this.guardandoEdicion = false;
        this.changeDetector.markForCheck();
      })
    ).subscribe({
      next: actualizado => {
        this.versionInventario += 1;
        this.libros = this.libros.map(actual => actual.id === actualizado.id ? actualizado : actual);
        this.librosService.actualizarInventarioEnCache(usuario, this.libros);
        this.cerrarEdicion();
        this.error = '';
        this.changeDetector.markForCheck();
      },
      error: (error: unknown) => {
        this.error = this.mensajeErrorOperacion(error, 'No se pudieron guardar los cambios del libro.');
        this.changeDetector.markForCheck();
      }
    });
  }

  private eliminarLibro(): void {
    const usuario = this.usuarioActual;
    const libro = this.libroPendiente;
    if (!usuario || !libro) return;

    this.eliminandoLibro = true;
    this.librosService.eliminarLibroDelInventario(libro.id, usuario).pipe(
      finalize(() => {
        this.eliminandoLibro = false;
        this.changeDetector.markForCheck();
      })
    ).subscribe({
      next: () => {
        this.versionInventario += 1;
        this.libros = this.libros.filter(actual => actual.id !== libro.id);
        this.librosService.actualizarInventarioEnCache(usuario, this.libros);
        this.libroPendiente = null;
        this.error = '';
        this.changeDetector.markForCheck();
      },
      error: (error: unknown) => {
        this.libroPendiente = null;
        this.error = this.mensajeErrorOperacion(error, 'No se pudo eliminar el libro.');
        this.changeDetector.markForCheck();
      }
    });
  }

  cancelarConfirmacion(): void {
    this.mostrarConfirmacionAccion = null;
    this.libroPendiente = null;
    this.pestanaPendiente = null;
    this.resolverDecisionSalida(false);
  }

  private resolverDecisionSalida(permitirSalida: boolean): void {
    const resolver = this.resolverSalida;
    this.resolverSalida = null;
    this.promesaSalida = null;
    resolver?.(permitirSalida);
  }

  private cerrarEdicion(): void {
    this.libroEditandoId = null;
    this.borradorLibro = null;
    this.estadoInicialEdicion = '';
    this.intentoGuardarEdicion = false;
    this.error = '';
  }

  private serializarBorrador(): string {
    const borrador = this.borradorLibro;
    return borrador
      ? JSON.stringify([
          borrador.titulo,
          borrador.autor,
          borrador.descripcion,
          borrador.isbn,
          borrador.categoria
        ])
      : '';
  }

  private mensajeErrorOperacion(error: unknown, alternativo: string): string {
    if (error instanceof HttpErrorResponse) {
      const mensajeServidor = error.error?.error;
      if (typeof mensajeServidor === 'string') return mensajeServidor;
      if (error.status === 0) return 'No se pudo comunicar con el backend. Inténtelo de nuevo.';
      return `El backend respondió con el estado ${error.status}.`;
    }
    return error instanceof Error ? error.message : alternativo;
  }

  private mensajeErrorInventario(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      const mensajeServidor = error.error?.error;
      if (typeof mensajeServidor === 'string') return mensajeServidor;
      if (error.status === 0) {
        return 'No se pudo comunicar con el backend. Compruebe que la aplicación siga ejecutándose.';
      }
      return `El backend respondió con el estado ${error.status} al cargar el inventario.`;
    }
    if (error instanceof Error && error.name === 'TimeoutError') {
      return 'La consulta del inventario tardó demasiado. Inténtelo de nuevo.';
    }
    return 'No se pudo cargar el inventario.';
  }

  private convertirLibro(respuesta: RespuestaAñadirLibro): Libro {
    const libro = respuesta.libro;
    return new Libro(
      libro.id,
      libro.titulo,
      libro.autores?.join(', ') || 'Autor Desconocido',
      libro.disponible,
      libro.portadaUrl || '',
      libro.descripcion || '',
      libro.isbn || '',
      libro.categorias?.[0] || 'General'
    );
  }

  private limpiarFormulario(): void {
    this.titulo = '';
    this.autor = '';
    this.descripcion = '';
    this.isbn = '';
    this.categoria = '';
    this.intentoGuardar = false;
  }
}
