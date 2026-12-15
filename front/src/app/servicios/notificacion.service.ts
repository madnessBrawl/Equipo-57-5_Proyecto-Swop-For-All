import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';

export interface NotificacionIntercambio {
  id: string;
  usuarioDestino: string;
  tipo: string;
  mensaje: string;
  idIntercambio: string | null;
  idMatch?: string;
  datos?: {
    usuarioA: string;
    usuarioB: string;
    librosUsuarioA: Array<{ id: string; titulo: string }>;
    librosUsuarioB: Array<{ id: string; titulo: string }>;
  };
  leida: boolean;
  fechaCreacion: string;
}

export interface RespuestaAceptarMatch {
  mensaje: string;
  oferta: {
    id?: string;
    idIntercambio?: string;
  };
}

@Injectable({ providedIn: 'root' })
export class NotificacionService {
  private readonly apiUrl = 'http://localhost:3000/api/notificaciones';

  constructor(private readonly http: HttpClient) {}

  obtenerNotificaciones(usuario: string): Observable<NotificacionIntercambio[]> {
    return this.http.get<NotificacionIntercambio[]>(this.apiUrl, {
      headers: this.crearHeaders(usuario)
    });
  }

  marcarComoLeida(usuario: string, id: string): Observable<NotificacionIntercambio> {
    return this.http.patch<NotificacionIntercambio>(
      `${this.apiUrl}/${encodeURIComponent(id)}/leer`,
      {},
      { headers: this.crearHeaders(usuario) }
    );
  }

  eliminarNotificacion(usuario: string, id: string): Observable<{ mensaje: string }> {
    return this.http.delete<{ mensaje: string }>(
      `${this.apiUrl}/${encodeURIComponent(id)}`,
      { headers: this.crearHeaders(usuario) }
    );
  }

  marcarTodasComoLeidas(usuario: string): Observable<{ actualizadas: number }> {
    return this.http.patch<{ actualizadas: number }>(
      `${this.apiUrl}/leer-todas`,
      {},
      { headers: this.crearHeaders(usuario) }
    );
  }

  aceptarMatch(usuario: string, idNotificacion: string): Observable<RespuestaAceptarMatch> {
    return this.http.post<RespuestaAceptarMatch>(
      `${this.apiUrl}/${encodeURIComponent(idNotificacion)}/aceptar-match`,
      {},
      { headers: this.crearHeaders(usuario) }
    );
  }

  private crearHeaders(usuario: string): HttpHeaders {
    return new HttpHeaders({ 'x-usuario': usuario });
  }
}
