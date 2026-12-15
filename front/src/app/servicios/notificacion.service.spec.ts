import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { NotificacionService } from './notificacion.service';

describe('NotificacionService', () => {
  let servicio: NotificacionService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [NotificacionService, provideHttpClient(), provideHttpClientTesting()]
    });
    servicio = TestBed.inject(NotificacionService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('acepta un match usando la identidad de sesión y la notificación seleccionada', () => {
    let idIntercambio = '';
    servicio.aceptarMatch('ana', 'noti-match-1')
      .subscribe(respuesta => idIntercambio = respuesta.oferta.idIntercambio || '');

    const request = http.expectOne('http://localhost:3000/api/notificaciones/noti-match-1/aceptar-match');
    expect(request.request.method).toBe('POST');
    expect(request.request.headers.get('x-usuario')).toBe('ana');
    request.flush({
      mensaje: 'Match aceptado.',
      oferta: { idIntercambio: 'INT-match-1' }
    });

    expect(idIntercambio).toBe('INT-match-1');
  });

  it('elimina una notificación con la identidad de sesión', () => {
    servicio.eliminarNotificacion('ana', 'noti-1').subscribe();

    const request = http.expectOne('http://localhost:3000/api/notificaciones/noti-1');
    expect(request.request.method).toBe('DELETE');
    expect(request.request.headers.get('x-usuario')).toBe('ana');
    request.flush({ mensaje: 'Notificación eliminada.' });
  });
});
