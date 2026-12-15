import { ChangeDetectorRef, Component, HostListener, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common'; // <--- Necesario para el @if
import { Router, NavigationEnd, RouterLink } from '@angular/router'; // <--- ¡Importante RouterLink!
import { HttpErrorResponse } from '@angular/common/http';
import { finalize } from 'rxjs/operators';
import { NotificacionIntercambio, NotificacionService } from '../servicios/notificacion.service';

@Component({
  selector: 'app-header',
  standalone: true,
  imports: [CommonModule, RouterLink], // <--- Aquí los agregamos
  templateUrl: './header.html',
  styleUrl: './header.css',
})
export class HeaderComponent implements OnInit, OnDestroy {
  mostrarMenu: boolean = true;
  notificaciones: NotificacionIntercambio[] = [];
  mostrarNotificaciones: boolean = false;
  aceptandoMatchId: string | null = null;
  eliminandoNotificacionId: string | null = null;
  errorNotificaciones = '';
  private actualizadorNotificaciones: ReturnType<typeof setInterval> | null = null;

  constructor(
    private router: Router,
    private notificacionService: NotificacionService,
    private readonly changeDetector: ChangeDetectorRef
  ) {
    // Inicializar visibilidad inmediatamente con la URL actual
    this.actualizarVisibilidadMenu(this.router.url);

    // Escucha los cambios de ruta futuros
    this.router.events.subscribe((event) => {
      if (event instanceof NavigationEnd) {
        this.actualizarVisibilidadMenu(event.urlAfterRedirects || event.url);
        this.cargarNotificaciones();
      }
    });
  }

  ngOnInit(): void {
    // Al montarse de nuevo el componente, sincroniza la visibilidad de inmediato
    this.actualizarVisibilidadMenu(this.router.url);
    this.cargarNotificaciones();
    this.actualizadorNotificaciones = setInterval(() => this.cargarNotificaciones(), 15000);
  }

  ngOnDestroy(): void {
    if (this.actualizadorNotificaciones) clearInterval(this.actualizadorNotificaciones);
  }

  get cantidadSinLeer(): number {
    return this.notificaciones.filter(n => !n.leida).length;
  }

  private obtenerUsuarioActual(): string {
    try {
      const sesion = JSON.parse(localStorage.getItem('usuarioLogueado') || 'null');
      return String(sesion?.usuario || '').trim();
    } catch {
      return '';
    }
  }

  cargarNotificaciones(): void {
    const usuario = this.obtenerUsuarioActual();
    if (!usuario || !this.mostrarMenu) {
      this.notificaciones = [];
      return;
    }
    this.errorNotificaciones = '';
    this.notificacionService.obtenerNotificaciones(usuario).subscribe({
      next: lista => {
        this.notificaciones = Array.isArray(lista)
          ? lista.filter(n => !n.leida || n.tipo === 'match_intercambio')
          : [];
        this.errorNotificaciones = '';
        this.changeDetector.markForCheck();
      },
      error: () => {
        this.notificaciones = [];
        this.errorNotificaciones = 'No se pudieron cargar las notificaciones.';
        this.changeDetector.markForCheck();
      }
    });
  }

  toggleNotificaciones(): void {
    this.mostrarNotificaciones = !this.mostrarNotificaciones;
    if (this.mostrarNotificaciones) {
      this.cargarNotificaciones();
    }
  }

  irAComunidad(): void {
    this.mostrarNotificaciones = false;
    this.router.navigate(['/ver-comunidades']);
  }

  @HostListener('document:click', ['$event'])
  cerrarMenusAlHacerClickFuera(evento: MouseEvent): void {
    const objetivo = evento.target;
    if (!(objetivo instanceof Element)) return;
    if (objetivo.closest('#notificaciones-contenedor')) return;

    this.mostrarNotificaciones = false;
  }

  abrirNotificacion(noti: NotificacionIntercambio): void {
    const usuario = this.obtenerUsuarioActual();
    this.notificaciones = this.notificaciones.filter(n => n.id !== noti.id);
    if (usuario && !noti.leida) {
      this.notificacionService.marcarComoLeida(usuario, noti.id).subscribe();
    }
    this.mostrarNotificaciones = false;
    this.router.navigate(['/modificar-oferta']);
  }

  aceptarMatch(noti: NotificacionIntercambio, evento: MouseEvent): void {
    evento.stopPropagation();
    const usuario = this.obtenerUsuarioActual();
    if (!usuario || this.aceptandoMatchId) return;

    this.errorNotificaciones = '';
    this.aceptandoMatchId = noti.id;
    this.notificacionService.aceptarMatch(usuario, noti.id).pipe(
      finalize(() => {
        this.aceptandoMatchId = null;
        this.changeDetector.markForCheck();
      })
    ).subscribe({
      next: respuesta => {
        this.notificaciones = this.notificaciones.filter(notificacion => noti.idMatch
          ? notificacion.idMatch !== noti.idMatch
          : notificacion.id !== noti.id);
        this.mostrarNotificaciones = false;
        const idIntercambio = respuesta.oferta?.idIntercambio || respuesta.oferta?.id;
        if (idIntercambio) {
          this.router.navigate(['/modificar-oferta'], { queryParams: { id: idIntercambio } });
        }
        this.changeDetector.markForCheck();
      },
      error: error => {
        this.errorNotificaciones = this.mensajeErrorNotificacion(error);
        this.changeDetector.markForCheck();
      }
    });
  }

  eliminarNotificacion(noti: NotificacionIntercambio, evento: MouseEvent): void {
    evento.stopPropagation();
    const usuario = this.obtenerUsuarioActual();
    if (!usuario || this.eliminandoNotificacionId || this.aceptandoMatchId === noti.id) return;

    this.errorNotificaciones = '';
    this.eliminandoNotificacionId = noti.id;
    this.notificacionService.eliminarNotificacion(usuario, noti.id).pipe(
      finalize(() => {
        this.eliminandoNotificacionId = null;
        this.changeDetector.markForCheck();
      })
    ).subscribe({
      next: () => {
        this.notificaciones = this.notificaciones.filter(notificacion => notificacion.id !== noti.id);
        this.changeDetector.markForCheck();
      },
      error: error => {
        this.errorNotificaciones = this.mensajeErrorNotificacion(error, 'eliminar la notificación');
        this.changeDetector.markForCheck();
      }
    });
  }

  marcarTodasLeidas(): void {
    const usuario = this.obtenerUsuarioActual();
    if (!usuario) return;
    this.notificaciones = this.notificaciones.filter(n => n.tipo === 'match_intercambio');
    this.notificacionService.marcarTodasComoLeidas(usuario).subscribe();
  }

  private mensajeErrorNotificacion(error: unknown, accion = 'iniciar el intercambio desde el match'): string {
    if (error instanceof HttpErrorResponse) {
      if (typeof error.error?.error === 'string') return error.error.error;
      if (error.status === 0) return 'No se pudo comunicar con el servidor. Inténtalo de nuevo.';
      return `El servidor respondió con el estado ${error.status}.`;
    }
    return `No se pudo ${accion}.`;
  }

  private actualizarVisibilidadMenu(url: string): void {
    const rutaLimpia = (url || '').split('?')[0].split('#')[0];
    // Oculta el menú solo en la pantalla de inicio/login ('/'), en el resto siempre está visible
    this.mostrarMenu = rutaLimpia !== '/' && rutaLimpia !== '';
  }

  // Navega al inventario personal del usuario
  irAInventario(): void {
    this.router.navigate(['/inventario']);
  }

  // Navega al panel de Reputación (calificar, reseñas recibidas y enviadas)
  irAReputacion(): void {
    this.router.navigate(['/reputacion']);
  }

  // Navega a la sala de intercambio activo (con validación de inicio previo desde el catálogo)
  navegarAIntercambio(): void {
    this.router.navigate(['/modificar-oferta']);
  }

  cerrarSesion(): void {
    // Limpiar datos de sesión del usuario (por pestaña y global)
    sessionStorage.removeItem('usuarioLogueado');
    sessionStorage.removeItem('comunidadActivaId');
    localStorage.removeItem('usuarioLogueado');
    // Limpiar datos de intercambio para que al iniciar sesión de nuevo
    // el botón "Intercambiar" quede bloqueado hasta iniciar uno nuevo
    sessionStorage.removeItem('libroSolicitado');
    localStorage.removeItem('oferta_activa');
    localStorage.removeItem('oferta_activa_id');
    localStorage.removeItem('ncrypt_oferta_activa');
    localStorage.removeItem('ncrypt_libro_solicitado');
    this.router.navigate(['/']);
  }

}