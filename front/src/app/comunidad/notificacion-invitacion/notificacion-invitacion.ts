import { ChangeDetectorRef, Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { NavigationEnd, Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { ComunidadService, InvitacionComunidad } from '../../servicios/comunidad.service';

@Component({
  selector: 'app-notificacion-invitacion',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './notificacion-invitacion.html',
  styleUrl: './notificacion-invitacion.css'
})
export class NotificacionInvitacionComponent implements OnInit, OnDestroy {
  public invitacionPendiente: InvitacionComunidad | null = null;
  public mensajeAvisoAdmin: string = '';
  public procesando: boolean = false;

  private subRuta?: Subscription;
  private intervaloId: any = null;

  constructor(
    private comunidadService: ComunidadService,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.verificarNotificaciones();

    this.subRuta = this.router.events.subscribe(event => {
      if (event instanceof NavigationEnd) {
        this.verificarNotificaciones();
      }
    });

    // Polling ligero para recepción inmediata entre sesiones
    this.intervaloId = setInterval(() => {
      this.verificarNotificaciones();
    }, 3500);
  }

  ngOnDestroy(): void {
    this.subRuta?.unsubscribe();
    if (this.intervaloId) {
      clearInterval(this.intervaloId);
    }
  }

  verificarNotificaciones(): void {
    const usuario = this.comunidadService.obtenerUsuarioActual();
    if (!usuario || this.comunidadService.esAdministradorPagina()) {
      this.invitacionPendiente = null;
      return;
    }

    // 1. Verificar si este lector tiene invitaciones pendientes
    this.comunidadService.obtenerInvitacionesPendientes(usuario).subscribe(lista => {
      this.invitacionPendiente = Array.isArray(lista) && lista.length > 0 ? lista[0] : null;
      this.cdr.detectChanges();
    });

    // 2. Verificar si como admin le rechazaron alguna invitación
    this.comunidadService.obtenerRespuestasRechazadasAdmin(usuario).subscribe(rechazadas => {
      if (Array.isArray(rechazadas) && rechazadas.length > 0) {
        this.mensajeAvisoAdmin = 'INVITACIÓN RECHAZADA';
        this.cdr.detectChanges();
      }
    });
  }

  confirmarInvitacion(): void {
    if (!this.invitacionPendiente || this.procesando) return;
    this.procesando = true;

    this.comunidadService.responderInvitacion(this.invitacionPendiente.id, true).subscribe({
      next: (res) => {
        this.procesando = false;
        this.invitacionPendiente = null;
        alert(res.mensaje || 'Bienvenido a la comunidad');
        this.router.navigate(['/espacio-comunidad']);
      },
      error: () => {
        this.procesando = false;
      }
    });
  }

  rechazarInvitacion(): void {
    if (!this.invitacionPendiente || this.procesando) return;
    this.procesando = true;

    this.comunidadService.responderInvitacion(this.invitacionPendiente.id, false).subscribe({
      next: () => {
        this.procesando = false;
        this.invitacionPendiente = null;
      },
      error: () => {
        this.procesando = false;
      }
    });
  }

  cerrarAvisoAdmin(): void {
    this.mensajeAvisoAdmin = '';
  }
}
