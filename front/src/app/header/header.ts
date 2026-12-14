import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common'; // <--- Necesario para el @if
import { Router, NavigationEnd, RouterLink } from '@angular/router'; // <--- ¡Importante RouterLink!
import { NotificacionIntercambio, NotificacionService } from '../servicios/notificacion.service';

@Component({
  selector: 'app-header',
  standalone: true,
  imports: [CommonModule, RouterLink], // <--- Aquí los agregamos
  templateUrl: './header.html',
  styleUrl: './header.css',
})
export class HeaderComponent implements OnInit {
  mostrarMenu: boolean = true;
  notificaciones: NotificacionIntercambio[] = [];
  mostrarNotificaciones: boolean = false;

  constructor(
    private router: Router,
    private notificacionService: NotificacionService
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
    this.notificacionService.obtenerNotificaciones(usuario).subscribe({
      next: lista => {
        this.notificaciones = Array.isArray(lista) ? lista.filter(n => !n.leida) : [];
      },
      error: () => {
        this.notificaciones = [];
      }
    });
  }

  toggleNotificaciones(): void {
    this.mostrarNotificaciones = !this.mostrarNotificaciones;
    if (this.mostrarNotificaciones) {
      this.cargarNotificaciones();
    }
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

  marcarTodasLeidas(): void {
    const usuario = this.obtenerUsuarioActual();
    if (!usuario) return;
    this.notificaciones = [];
    this.notificacionService.marcarTodasComoLeidas(usuario).subscribe();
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

  // Variable para controlar si el menú desplegable está visible
  mostrarMenuComunidad: boolean = false;

  // Función para alternar el menú desplegable
  toggleMenuComunidad(): void {
    this.mostrarMenuComunidad = !this.mostrarMenuComunidad;
  }

  // Función que evalúa la condición del Paso 1 antes de navegar
  verificarLimiteYCrear(): void {
    const usuarioActual = JSON.parse(
      sessionStorage.getItem('usuarioLogueado') || localStorage.getItem('usuarioLogueado') || '{}'
    );
    
    // Obtenemos las comunidades creadas por este usuario (simulación de BD)
    const misComunidades = JSON.parse(localStorage.getItem(`comunidades_${usuarioActual.usuario}`) || '[]');

    // Condición: Límite de 5 comunidades
    if (misComunidades.length >= 5) {
      alert('Usted ya alcanzó el límite de comunidades permitidas.'); 
    } else {
      this.mostrarMenuComunidad = false; // Cerramos el dropdown
      this.router.navigate(['/crear-comunidad']);
    }
  }

  navegarA(ruta: string): void {
    this.mostrarMenuComunidad = false;
    this.router.navigate([ruta]);
  }
}