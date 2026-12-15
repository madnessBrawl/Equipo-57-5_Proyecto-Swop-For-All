import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { of } from 'rxjs';
import { NotificacionIntercambio, NotificacionService } from '../servicios/notificacion.service';

import { HeaderComponent } from './header';

describe('HeaderComponent', () => {
  let component: HeaderComponent;
  let fixture: ComponentFixture<HeaderComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [HeaderComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(HeaderComponent);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('cierra el menú abierto al hacer clic fuera de los menús', () => {
    component.mostrarNotificaciones = true;

    document.body.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    fixture.detectChanges();

    expect(component.mostrarNotificaciones).toBe(false);
  });

  it('navega a ver comunidades al pulsar el botón del menú principal', () => {
    const navegar = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    component.mostrarNotificaciones = true;

    component.irAComunidad();

    expect(component.mostrarNotificaciones).toBe(false);
    expect(navegar).toHaveBeenCalledWith(['/ver-comunidades']);
  });

  it('acepta un match, elimina sus avisos locales y abre la oferta creada', () => {
    vi.stubGlobal('localStorage', {
      getItem: vi.fn().mockReturnValue(JSON.stringify({ usuario: 'ana' }))
    });
    const notificacionService = TestBed.inject(NotificacionService);
    const aceptar = vi.spyOn(notificacionService, 'aceptarMatch').mockReturnValue(of({
      mensaje: 'Match aceptado.',
      oferta: { idIntercambio: 'INT-match-1' }
    }));
    const navegar = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const match: NotificacionIntercambio = {
      id: 'noti-match-ana',
      usuarioDestino: 'ana',
      tipo: 'match_intercambio',
      mensaje: 'Match con Luis',
      idIntercambio: null,
      idMatch: 'match-ana-luis',
      leida: false,
      fechaCreacion: new Date().toISOString()
    };
    component.notificaciones = [match, {
      ...match,
      id: 'noti-match-luis',
      usuarioDestino: 'luis'
    }];

    component.aceptarMatch(match, new MouseEvent('click'));

    expect(aceptar).toHaveBeenCalledWith('ana', 'noti-match-ana');
    expect(component.notificaciones).toEqual([]);
    expect(navegar).toHaveBeenCalledWith(
      ['/modificar-oferta'],
      { queryParams: { id: 'INT-match-1' } }
    );
  });

  it('elimina la notificación seleccionada sin cerrar el menú', () => {
    vi.stubGlobal('localStorage', {
      getItem: vi.fn().mockReturnValue(JSON.stringify({ usuario: 'ana' }))
    });
    const notificacionService = TestBed.inject(NotificacionService);
    const eliminar = vi.spyOn(notificacionService, 'eliminarNotificacion')
      .mockReturnValue(of({ mensaje: 'Notificación eliminada.' }));
    const notificacion: NotificacionIntercambio = {
      id: 'noti-1',
      usuarioDestino: 'ana',
      tipo: 'nueva_oferta',
      mensaje: 'Tienes una nueva oferta',
      idIntercambio: 'INT-1',
      leida: false,
      fechaCreacion: new Date().toISOString()
    };
    component.notificaciones = [notificacion];
    component.mostrarNotificaciones = true;

    component.eliminarNotificacion(notificacion, new MouseEvent('click'));

    expect(eliminar).toHaveBeenCalledWith('ana', 'noti-1');
    expect(component.notificaciones).toEqual([]);
    expect(component.mostrarNotificaciones).toBe(true);
  });
});
