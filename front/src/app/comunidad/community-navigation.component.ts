import { Component } from '@angular/core';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';

@Component({
  selector: 'app-community-navigation',
  standalone: true,
  imports: [RouterLink, RouterLinkActive],
  templateUrl: './community-navigation.component.html',
  styleUrl: './community-navigation.component.css'
})
export class CommunityNavigationComponent {
  constructor(private readonly router: Router) {}

  get crearComunidadActiva(): boolean {
    return this.router.url.split('?')[0] === '/crear-comunidad';
  }

  navegarACrearComunidad(): void {
    let sesion: { usuario?: string } = {};
    let comunidades: unknown = [];
    try {
      sesion = JSON.parse(
        sessionStorage.getItem('usuarioLogueado') ||
        localStorage.getItem('usuarioLogueado') ||
        '{}'
      ) as { usuario?: string };
      comunidades = JSON.parse(
        localStorage.getItem(`comunidades_${sesion.usuario || ''}`) || '[]'
      ) as unknown;
    } catch {
      alert('No se pudo validar el límite de comunidades. Inténtalo de nuevo.');
      return;
    }

    if (!Array.isArray(comunidades)) {
      alert('No se pudo validar el límite de comunidades. Inténtalo de nuevo.');
      return;
    }

    if (Array.isArray(comunidades) && comunidades.length >= 5) {
      alert('Usted ya alcanzó el límite de comunidades permitidas.');
      return;
    }
    this.router.navigate(['/crear-comunidad']);
  }
}
