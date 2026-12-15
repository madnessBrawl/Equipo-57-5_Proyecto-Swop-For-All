import { ChangeDetectorRef, Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { Comunidad, ComunidadService } from '../../servicios/comunidad.service';
import { CommunityNavigationComponent } from '../community-navigation.component';

@Component({
  selector: 'app-mi-comunidad',
  standalone: true,
  imports: [CommonModule, CommunityNavigationComponent],
  templateUrl: './mi-comunidad.html',
  styleUrls: ['./mi-comunidad.css']
})
export class MiComunidadComponent implements OnInit, OnDestroy {
  public misComunidades: Comunidad[] = [];
  public cargando: boolean = false;
  public usuarioActual: string = '';
  private intervaloSync: any = null;

  constructor(
    private comunidadService: ComunidadService,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.usuarioActual = this.comunidadService.obtenerUsuarioActual();
    this.cargando = true;

    this.cargarMisComunidades();

    this.intervaloSync = setInterval(() => {
      this.cargarMisComunidades();
    }, 3000);
  }

  ngOnDestroy(): void {
    if (this.intervaloSync) {
      clearInterval(this.intervaloSync);
    }
  }

  cargarMisComunidades(): void {
    this.comunidadService.obtenerMisComunidades(this.usuarioActual).subscribe({
      next: (data) => {
        this.misComunidades = data;
        this.cargando = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.cargando = false;
        this.cdr.detectChanges();
      }
    });
  }

  abrirEspacioComunidad(comunidad: Comunidad): void {
    this.comunidadService.establecerComunidadActiva(comunidad);
    this.router.navigate(['/espacio-comunidad']);
  }

  irACrearComunidad(): void {
    this.router.navigate(['/crear-comunidad']);
  }

  esAdminDeComunidad(comunidad: Comunidad): boolean {
    const u = (this.usuarioActual || '').trim().toLowerCase();
    if (!u) return false;
    if (comunidad.creador && comunidad.creador.trim().toLowerCase() === u) {
      return true;
    }
    return Array.isArray(comunidad.administradores) &&
      comunidad.administradores.some(a => a.trim().toLowerCase() === u);
  }

  volverDashboard(): void {
    this.router.navigate(['/dashboard']);
  }
}
