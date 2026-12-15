import { ChangeDetectorRef, Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Comunidad, ComunidadService } from '../../servicios/comunidad.service';
import { CommunityNavigationComponent } from '../community-navigation.component';

@Component({
  selector: 'app-ver-comunidades',
  standalone: true,
  imports: [CommonModule, FormsModule, CommunityNavigationComponent],
  templateUrl: './ver-comunidades.html',
  styleUrls: ['./ver-comunidades.css']
})
export class VerComunidadesComponent implements OnInit, OnDestroy {
  public comunidades: Comunidad[] = [];
  public cargando: boolean = false;

  // Filtros
  public terminoBusqueda: string = '';
  public generoSeleccionado: string = 'todos';
  public soloDisponibles: boolean = false;

  // Modal para comunidad privada
  public mostrarModalPrivada: boolean = false;
  public comunidadSeleccionada: Comunidad | null = null;
  public pasoSolicitud: 'pregunta_usuario' | 'confirmacion_admin' = 'pregunta_usuario';

  public usuarioActual: string = '';
  public esAdministrador: boolean = false;

  // Modal de eliminación múltiple exclusivo para Administrador de la página (Historia 3)
  public mostrarModalEliminarAdmin: boolean = false;
  public comunidadesSeleccionadasAdmin: string[] = [];
  public eliminandoAdmin: boolean = false;
  private intervaloSync: any = null;

  constructor(
    private comunidadService: ComunidadService,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.usuarioActual = this.comunidadService.obtenerUsuarioActual();
    this.esAdministrador = this.comunidadService.esAdministradorPagina();
    this.cargando = true;

    this.cargarComunidades();

    // Sincronización periódica ligera con la persistencia del backend
    this.intervaloSync = setInterval(() => {
      this.cargarComunidades();
    }, 3000);
  }

  ngOnDestroy(): void {
    if (this.intervaloSync) {
      clearInterval(this.intervaloSync);
    }
  }

  cargarComunidades(): void {
    this.comunidadService.obtenerComunidades().subscribe({
      next: (data) => {
        this.comunidades = data;
        this.cargando = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.cargando = false;
        this.cdr.detectChanges();
      }
    });
  }

  // Filtrado de comunidades
  get comunidadesFiltradas(): Comunidad[] {
    return this.comunidades.filter(c => {
      const coincideNombre = !this.terminoBusqueda.trim() ||
        c.nombre.toLowerCase().includes(this.terminoBusqueda.trim().toLowerCase());

      const coincideGenero = this.generoSeleccionado === 'todos' ||
        (c.genero && c.genero.toLowerCase() === this.generoSeleccionado.toLowerCase());

      const nroMiembros = Array.isArray(c.miembros) ? c.miembros.length : 1;
      const limite = c.maxMiembros || 20;
      const coincideDisponible = !this.soloDisponibles || nroMiembros < limite;

      return coincideNombre && coincideGenero && coincideDisponible;
    });
  }

  // Lógica del botón "Unirse"
  unirse(comunidad: Comunidad): void {
    const nroMiembros = Array.isArray(comunidad.miembros) ? comunidad.miembros.length : 1;
    const limite = comunidad.maxMiembros || 20;

    // Condición: Si la comunidad llegó a su límite de 20 miembros
    if (nroMiembros >= limite) {
      alert('Comunidad llena');
      return;
    }

    // Si ya es miembro, entra de una vez
    if (Array.isArray(comunidad.miembros) && comunidad.miembros.includes(this.usuarioActual)) {
      this.entrarAComunidad(comunidad);
      return;
    }

    // Condición 1: Comunidad Pública -> entra de una vez
    if (comunidad.tipo === 'publico' || comunidad.tipo === 'publica') {
      this.comunidadService.unirseAComunidad(comunidad.id, this.usuarioActual).subscribe({
        next: (res) => {
          if (res.exito && res.comunidad) {
            this.entrarAComunidad(res.comunidad);
          } else {
            alert(res.mensaje);
          }
        }
      });
      return;
    }

    // Condición 2: Comunidad Privada -> abrir flujo de solicitud
    this.comunidadSeleccionada = comunidad;
    this.pasoSolicitud = 'pregunta_usuario';
    this.mostrarModalPrivada = true;
  }

  // Condición 2.2: Lector presiona "No" a mandar solicitud
  cancelarSolicitud(): void {
    this.mostrarModalPrivada = false;
    this.comunidadSeleccionada = null;
  }

  // Condición 2.1: Lector presiona "Sí" a mandar solicitud
  confirmarEnvioSolicitud(): void {
    // Pasa a la interfaz de confirmación del Administrador de la comunidad
    this.pasoSolicitud = 'confirmacion_admin';
  }

  // Decisión del Administrador: "Sí"
  adminAceptaSolicitud(): void {
    if (!this.comunidadSeleccionada) return;

    this.comunidadService.unirseAComunidad(this.comunidadSeleccionada.id, this.usuarioActual).subscribe({
      next: (res) => {
        alert('Solicitud aceptada');
        this.mostrarModalPrivada = false;
        if (res.comunidad) {
          this.entrarAComunidad(res.comunidad);
        }
      }
    });
  }

  // Decisión del Administrador: "No"
  adminRechazaSolicitud(): void {
    alert('Has sido rechazado por el administrador de la comunidad');
    this.mostrarModalPrivada = false;
    this.comunidadSeleccionada = null;
  }

  entrarAComunidad(comunidad: Comunidad): void {
    this.comunidadService.establecerComunidadActiva(comunidad);
    this.router.navigate(['/espacio-comunidad']);
  }

  volverDashboard(): void {
    this.router.navigate(['/dashboard']);
  }

  // ── Historia 3: Eliminar comunidades (Administrador de página) ─────────────
  abrirModalEliminarAdmin(): void {
    if (!this.esAdministrador) return;
    this.comunidadesSeleccionadasAdmin = [];
    this.mostrarModalEliminarAdmin = true;
  }

  cerrarModalEliminarAdmin(): void {
    this.mostrarModalEliminarAdmin = false;
    this.comunidadesSeleccionadasAdmin = [];
  }

  toggleSeleccionComunidadAdmin(id: string): void {
    const idx = this.comunidadesSeleccionadasAdmin.indexOf(id);
    if (idx >= 0) {
      this.comunidadesSeleccionadasAdmin.splice(idx, 1);
    } else {
      this.comunidadesSeleccionadasAdmin.push(id);
    }
  }

  estaSeleccionadaAdmin(id: string): boolean {
    return this.comunidadesSeleccionadasAdmin.includes(id);
  }

  confirmarEliminacionAdmin(): void {
    if (!this.esAdministrador || this.eliminandoAdmin) return;
    if (this.comunidadesSeleccionadasAdmin.length === 0) {
      alert('Por favor seleccione una o más comunidades para eliminar.');
      return;
    }

    this.eliminandoAdmin = true;
    const ids = [...this.comunidadesSeleccionadasAdmin];
    this.comunidadService.eliminarComunidadesAdmin(ids).subscribe({
      next: (res) => {
        this.eliminandoAdmin = false;
        if (!res.exito) {
          alert(res.mensaje);
          return;
        }
        const eliminadasSet = new Set(ids);
        this.comunidades = this.comunidades.filter(c => !eliminadasSet.has(c.id));
        this.cerrarModalEliminarAdmin();
        alert('Comunidades eliminadas con éxito');
      },
      error: () => {
        this.eliminandoAdmin = false;
      }
    });
  }
}
