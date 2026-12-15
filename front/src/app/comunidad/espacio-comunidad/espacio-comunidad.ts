import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Comunidad, ComunidadService, MensajeComunidad } from '../../servicios/comunidad.service';
import { CommunityNavigationComponent } from '../community-navigation.component';

@Component({
  selector: 'app-espacio-comunidad',
  standalone: true,
  imports: [CommonModule, FormsModule, CommunityNavigationComponent],
  templateUrl: './espacio-comunidad.html',
  styleUrl: './espacio-comunidad.css'
})
export class EspacioComunidadComponent implements OnInit {
  public comunidad: Comunidad | null = null;
  public usuarioActual: string = '';
  public textoMensaje: string = '';

  // Control del modal / tarjeta de miembros
  public mostrarModalMiembros: boolean = false;

  // Control del modal de Ajustes y gestión (Historias 1 y 2 del 2do Sprint)
  public mostrarModalAjustes: boolean = false;
  public mostrarModalConfirmarEliminar: boolean = false;
  public tipoConfirmacion: 'eliminar' | 'abandonar' = 'eliminar';
  public mostrarModalLectores: boolean = false;
  public modoModalLectores: 'anadir' | 'eliminar' = 'anadir';
  public lectoresDisponibles: string[] = [];
  public lectorSeleccionadoInvitar: string = '';
  public miembrosSeleccionadosEliminar: string[] = [];
  public procesandoAjuste: boolean = false;

  constructor(
    private router: Router,
    private comunidadService: ComunidadService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.usuarioActual = this.comunidadService.obtenerUsuarioActual();
    this.cargarComunidad();
  }

  cargarComunidad(): void {
    const activaId = this.comunidadService.obtenerComunidadActivaId();
    if (activaId) {
      this.comunidadService.obtenerPorId(activaId).subscribe(com => {
        if (com) {
          this.comunidad = com;
          this.comunidadService.establecerComunidadActiva(com);
        } else {
          this.comunidad = this.comunidadService.obtenerComunidadActiva();
        }
        this.cdr.detectChanges();
      });
    } else {
      this.comunidadService.obtenerComunidades().subscribe(lista => {
        if (lista.length > 0) {
          this.comunidad = lista[0];
          this.comunidadService.establecerComunidadActiva(this.comunidad);
        }
        this.cdr.detectChanges();
      });
    }
  }

  get totalMiembros(): number {
    return this.comunidad?.miembros?.length || 1;
  }

  get esAdmin(): boolean {
    if (!this.comunidad) return false;
    return this.comunidad.creador?.toLowerCase() === this.usuarioActual.toLowerCase() ||
           (this.comunidad.administradores || []).some(a => a.toLowerCase() === this.usuarioActual.toLowerCase());
  }

  // Toggle para la tarjeta de miembros (Página 3 del PDF)
  toggleModalMiembros(): void {
    this.mostrarModalMiembros = !this.mostrarModalMiembros;
  }

  // Toggle para el modal de Ajustes
  toggleModalAjustes(): void {
    this.mostrarModalAjustes = !this.mostrarModalAjustes;
  }

  // Historia 1: Eliminar comunidad (desde Ajustes)
  solicitarEliminarComunidad(): void {
    this.mostrarModalAjustes = false;
    if (!this.esAdmin) {
      alert('No puede hacer la acción, solo para el creador de la comunidad');
      return;
    }
    this.tipoConfirmacion = 'eliminar';
    this.mostrarModalConfirmarEliminar = true;
  }

  // Abandonar comunidad (SOLO miembros, no el admin) - reutiliza el modal de confirmación
  solicitarAbandonarComunidad(): void {
    this.mostrarModalAjustes = false;
    if (this.esAdmin) {
      alert('Solo los miembros pueden abandonar la comunidad; como creador debes eliminarla.');
      return;
    }
    this.tipoConfirmacion = 'abandonar';
    this.mostrarModalConfirmarEliminar = true;
  }

  cancelarEliminarComunidad(): void {
    this.mostrarModalConfirmarEliminar = false;
  }

  confirmarEliminarComunidad(): void {
    if (!this.comunidad || this.procesandoAjuste) return;
    this.procesandoAjuste = true;

    if (this.tipoConfirmacion === 'abandonar') {
      this.comunidadService.abandonarComunidad(this.comunidad.id).subscribe({
        next: (res) => {
          this.procesandoAjuste = false;
          this.mostrarModalConfirmarEliminar = false;
          if (!res.exito) {
            alert(res.mensaje);
            return;
          }
          alert('Saliste existosamente de la comunidad');
          this.router.navigate(['/dashboard']);
        },
        error: () => {
          this.procesandoAjuste = false;
        }
      });
      return;
    }

    this.comunidadService.eliminarComunidad(this.comunidad.id).subscribe({
      next: (res) => {
        this.procesandoAjuste = false;
        this.mostrarModalConfirmarEliminar = false;
        if (!res.exito) {
          alert(res.mensaje);
          return;
        }
        alert('Comunidad eliminada exitosamente');
        this.router.navigate(['/dashboard']);
      },
      error: () => {
        this.procesandoAjuste = false;
      }
    });
  }

  // Historia 2A: Añadir nuevo miembro (invitación)
  abrirModalAnadirMiembro(): void {
    this.mostrarModalAjustes = false;
    if (!this.esAdmin) {
      alert('Acción no permitida, solo el admin puede añadir/eliminar');
      return;
    }

    const limite = this.comunidad?.maxMiembros || 20;
    if (this.totalMiembros >= limite) {
      alert('La comunidad está llena');
      return;
    }

    this.modoModalLectores = 'anadir';
    this.lectorSeleccionadoInvitar = '';
    this.comunidadService.obtenerLectoresDisponibles().subscribe(lectores => {
      const miembrosActuales = new Set(
        (this.comunidad?.miembros || []).map(m => m.toLowerCase())
      );
      this.lectoresDisponibles = lectores.filter(l => !miembrosActuales.has(l.toLowerCase()));
      this.mostrarModalLectores = true;
      this.cdr.detectChanges();
    });
  }

  seleccionarLectorInvitar(lector: string): void {
    this.lectorSeleccionadoInvitar = lector;
  }

  // Historia 2B: Eliminar uno o más miembros
  abrirModalEliminarMiembro(): void {
    this.mostrarModalAjustes = false;
    if (!this.esAdmin) {
      alert('Acción no permitida, solo el admin puede añadir/eliminar');
      return;
    }

    const creadorNorm = String(this.comunidad?.creador || '').trim().toLowerCase();
    const miembrosSinAdmin = (this.comunidad?.miembros || []).filter(
      m => String(m).trim().toLowerCase() !== creadorNorm
    );

    if (miembrosSinAdmin.length === 0) {
      alert('No hay miembros dentro de la comunidad');
      return;
    }

    this.modoModalLectores = 'eliminar';
    this.lectoresDisponibles = miembrosSinAdmin;
    this.miembrosSeleccionadosEliminar = [];
    this.mostrarModalLectores = true;
  }

  toggleSeleccionEliminar(lector: string): void {
    const idx = this.miembrosSeleccionadosEliminar.indexOf(lector);
    if (idx >= 0) {
      this.miembrosSeleccionadosEliminar.splice(idx, 1);
    } else {
      this.miembrosSeleccionadosEliminar.push(lector);
    }
  }

  estaSeleccionadoEliminar(lector: string): boolean {
    return this.miembrosSeleccionadosEliminar.includes(lector);
  }

  cerrarModalLectores(): void {
    this.mostrarModalLectores = false;
    this.lectorSeleccionadoInvitar = '';
    this.miembrosSeleccionadosEliminar = [];
  }

  confirmarAccionLectores(): void {
    if (!this.comunidad || this.procesandoAjuste) return;

    if (this.modoModalLectores === 'anadir') {
      if (!this.lectorSeleccionadoInvitar) {
        alert('Por favor seleccione un lector para enviar la invitación.');
        return;
      }
      this.procesandoAjuste = true;
      this.comunidadService.enviarInvitacion(
        this.comunidad.id,
        this.lectorSeleccionadoInvitar
      ).subscribe({
        next: (res) => {
          this.procesandoAjuste = false;
          this.cerrarModalLectores();
          alert(res.mensaje);
        },
        error: () => {
          this.procesandoAjuste = false;
        }
      });
    } else {
      if (this.miembrosSeleccionadosEliminar.length === 0) {
        alert('Por favor seleccione uno o más miembros para eliminar.');
        return;
      }
      this.procesandoAjuste = true;
      this.comunidadService.eliminarMiembros(this.comunidad.id, this.miembrosSeleccionadosEliminar).subscribe({
        next: (res) => {
          this.procesandoAjuste = false;
          if (!res.exito) {
            alert(res.mensaje);
            return;
          }
          if (res.comunidad) {
            this.comunidad = res.comunidad;
          }
          this.cerrarModalLectores();
          alert('Miembros eliminados de la comunidad exitosamente');
        },
        error: () => {
          this.procesandoAjuste = false;
        }
      });
    }
  }

  // Obtener rol del miembro (creador = Administrador, demás = Miembro)
  obtenerRol(miembro: string): string {
    if (!this.comunidad) return 'Miembro';
    const esCreadorOAdmin = this.comunidad.creador?.toLowerCase() === miembro.toLowerCase() ||
      (this.comunidad.administradores || []).some(a => a.toLowerCase() === miembro.toLowerCase());
    return esCreadorOAdmin ? 'Administrador' : 'Miembro';
  }

  // Enviar mensaje al chat general de la comunidad
  enviarMensaje(): void {
    if (!this.textoMensaje.trim() || !this.comunidad) return;

    const texto = this.textoMensaje.trim();
    this.textoMensaje = '';

    this.comunidadService.enviarMensaje(this.comunidad.id, this.usuarioActual, texto).subscribe(msg => {
      if (msg && this.comunidad) {
        if (!Array.isArray(this.comunidad.mensajes)) {
          this.comunidad.mensajes = [];
        }
        this.comunidad.mensajes.push(msg);
      }
    });
  }

  volverDashboard(): void {
    this.router.navigate(['/dashboard']);
  }
}
