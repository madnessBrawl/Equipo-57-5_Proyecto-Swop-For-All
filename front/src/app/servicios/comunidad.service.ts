import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';

export interface MensajeComunidad {
  emisor: string;
  texto: string;
  fecha: string;
}

export interface InvitacionComunidad {
  id: string;
  idComunidad: string;
  nombreComunidad: string;
  admin: string;
  lectorInvitado: string;
  estado: 'pendiente' | 'aceptada' | 'rechazada';
  notificadoAdmin?: boolean;
  fecha?: string;
}

export interface Comunidad {
  id: string;
  nombre: string;
  descripcion: string;
  genero: string;
  tipo: 'publico' | 'privado' | string;
  creador: string;
  administradores: string[];
  miembros: string[];
  maxMiembros: number;
  fechaCreacion?: string;
  mensajes?: MensajeComunidad[];
}

@Injectable({
  providedIn: 'root'
})
export class ComunidadService {
  private readonly apiUrl = 'http://localhost:3000/api/comunidades';
  private readonly apiUsuariosUrl = 'http://localhost:3000/api/usuarios';
  private comunidadActivaMemoria: Comunidad | null = null;

  constructor(private http: HttpClient) {}

  private headersConUsuario(): HttpHeaders {
    return new HttpHeaders({
      'Content-Type': 'application/json',
      'x-usuario': this.obtenerUsuarioActual()
    });
  }

  // Obtiene la sesión aislada por pestaña (sessionStorage primero) para evitar cruces entre cuentas
  private obtenerSesionActiva(): any | null {
    try {
      const sesionPestana = sessionStorage.getItem('usuarioLogueado');
      if (sesionPestana) {
        return JSON.parse(sesionPestana);
      }
      const sesionGlobal = localStorage.getItem('usuarioLogueado');
      if (sesionGlobal) {
        sessionStorage.setItem('usuarioLogueado', sesionGlobal);
        return JSON.parse(sesionGlobal);
      }
    } catch {}
    return null;
  }

  // Obtiene el usuario actual logueado (sesión activa)
  obtenerUsuarioActual(): string {
    const u = this.obtenerSesionActiva();
    return u?.usuario || '';
  }

  // Obtiene el rol del usuario logueado ('administrador' | 'lector')
  obtenerRolActual(): 'administrador' | 'lector' {
    const u = this.obtenerSesionActiva();
    if (u && (u.rol === 'administrador' || String(u.usuario || '').toLowerCase() === 'administrador01')) {
      return 'administrador';
    }
    return 'lector';
  }

  esAdministradorPagina(): boolean {
    return this.obtenerRolActual() === 'administrador';
  }

  // Lista todas las comunidades directamente desde back/Persistencia/comunidades.json
  obtenerComunidades(): Observable<Comunidad[]> {
    return this.http.get<Comunidad[]>(this.apiUrl).pipe(
      map(comunidades => (Array.isArray(comunidades) ? comunidades : [])),
      catchError(() => of([]))
    );
  }

  // Lista comunidades creadas por el usuario o donde es miembro desde el backend
  obtenerMisComunidades(usuario: string): Observable<Comunidad[]> {
    return this.obtenerComunidades().pipe(
      map(lista => {
        const u = (usuario || '').toLowerCase().trim();
        return lista.filter(c =>
          (c.creador && c.creador.toLowerCase() === u) ||
          (Array.isArray(c.miembros) && c.miembros.some(m => m.toLowerCase() === u))
        );
      })
    );
  }

  // Obtener una comunidad por ID directamente desde el backend
  obtenerPorId(id: string): Observable<Comunidad | null> {
    return this.http.get<Comunidad>(`${this.apiUrl}/${encodeURIComponent(id)}`).pipe(
      catchError(() => of(null))
    );
  }

  // Crear nueva comunidad en back/Persistencia/comunidades.json
  crearComunidad(datos: Partial<Comunidad>): Observable<{ exito: boolean; mensaje: string; comunidad?: Comunidad }> {
    const usuario = this.obtenerUsuarioActual();
    const payload = {
      ...datos,
      creador: usuario,
      administradores: [usuario],
      miembros: [usuario],
      maxMiembros: 20,
      mensajes: []
    };

    return this.http.post<any>(this.apiUrl, payload, {
      headers: this.headersConUsuario()
    }).pipe(
      map(res => {
        const comunidadCreada = res.comunidad || payload;
        this.establecerComunidadActiva(comunidadCreada);
        return { exito: true, mensaje: 'Comunidad creada con éxito', comunidad: comunidadCreada };
      }),
      catchError(err => {
        const errorMsg = err.error?.error || 'Error al crear comunidad en el servidor';
        return of({ exito: false, mensaje: errorMsg });
      })
    );
  }

  // Unirse a una comunidad en el backend
  unirseAComunidad(idComunidad: string, usuario: string): Observable<{ exito: boolean; mensaje: string; comunidad?: Comunidad }> {
    return this.http.post<any>(`${this.apiUrl}/${encodeURIComponent(idComunidad)}/unir`, { usuario }, {
      headers: this.headersConUsuario()
    }).pipe(
      map(res => {
        if (res.comunidad) {
          this.establecerComunidadActiva(res.comunidad);
        }
        return { exito: true, mensaje: res.mensaje, comunidad: res.comunidad };
      }),
      catchError(err => {
        const errorServidor = err.error?.error || 'Error al unirse a la comunidad';
        return of({ exito: false, mensaje: errorServidor });
      })
    );
  }

  // Enviar mensaje al chat de la comunidad en el backend
  enviarMensaje(idComunidad: string, emisor: string, texto: string): Observable<MensajeComunidad | null> {
    return this.http.post<any>(`${this.apiUrl}/${encodeURIComponent(idComunidad)}/mensajes`, { emisor, texto }, {
      headers: this.headersConUsuario()
    }).pipe(
      map(res => res.data || { emisor, texto, fecha: new Date().toISOString() }),
      catchError(() => of(null))
    );
  }

  // Manejo de comunidad activa en memoria + sessionStorage (solo selección de navegación)
  establecerComunidadActiva(comunidad: Comunidad): void {
    this.comunidadActivaMemoria = comunidad;
    try {
      sessionStorage.setItem('comunidadActivaId', comunidad.id);
    } catch {}
  }

  obtenerComunidadActiva(): Comunidad | null {
    return this.comunidadActivaMemoria;
  }

  obtenerComunidadActivaId(): string | null {
    if (this.comunidadActivaMemoria?.id) return this.comunidadActivaMemoria.id;
    try {
      return sessionStorage.getItem('comunidadActivaId');
    } catch {
      return null;
    }
  }

  limpiarComunidadActiva(): void {
    this.comunidadActivaMemoria = null;
    try {
      sessionStorage.removeItem('comunidadActivaId');
    } catch {}
  }

  // ── HISTORIA 1: Eliminar comunidad (Lector creador) ────────────────────────
  eliminarComunidad(idComunidad: string): Observable<{ exito: boolean; mensaje: string }> {
    return this.http.delete<any>(`${this.apiUrl}/${encodeURIComponent(idComunidad)}`, {
      headers: this.headersConUsuario()
    }).pipe(
      map(res => {
        this.limpiarComunidadActiva();
        return { exito: true, mensaje: res.mensaje || 'Comunidad eliminada exitosamente' };
      }),
      catchError(err => of({
        exito: false,
        mensaje: err.error?.error || 'No puede hacer la acción, solo para el creador de la comunidad'
      }))
    );
  }

  // Abandonar comunidad (solo miembros)
  abandonarComunidad(idComunidad: string): Observable<{ exito: boolean; mensaje: string }> {
    return this.http.post<any>(`${this.apiUrl}/${encodeURIComponent(idComunidad)}/abandonar`, {
      usuario: this.obtenerUsuarioActual()
    }, {
      headers: this.headersConUsuario()
    }).pipe(
      map(res => {
        this.limpiarComunidadActiva();
        return { exito: true, mensaje: res.mensaje || 'Saliste existosamente de la comunidad' };
      }),
      catchError(err => of({
        exito: false,
        mensaje: err.error?.error || 'Error al abandonar la comunidad'
      }))
    );
  }

  // ── HISTORIA 3: Eliminar comunidades (Administrador de página) ─────────────
  eliminarComunidadesAdmin(ids: string[]): Observable<{ exito: boolean; mensaje: string }> {
    return this.http.post<any>(`${this.apiUrl}/eliminar-masivo`, { ids }, {
      headers: this.headersConUsuario()
    }).pipe(
      map(res => {
        const activaId = this.obtenerComunidadActivaId();
        if (activaId && ids.includes(activaId)) {
          this.limpiarComunidadActiva();
        }
        return { exito: true, mensaje: res.mensaje || 'Comunidades eliminadas con éxito' };
      }),
      catchError(err => of({
        exito: false,
        mensaje: err.error?.error || 'Acceso denegado: solo el administrador puede eliminar comunidades'
      }))
    );
  }

  // ── HISTORIA 2: Añadir / eliminar miembros ────────────────────────────────
  obtenerLectoresDisponibles(): Observable<string[]> {
    return this.http.get<any[]>(this.apiUsuariosUrl).pipe(
      map(usuarios => {
        if (!Array.isArray(usuarios)) return [];
        return usuarios
          .filter(u => u && u.usuario && String(u.usuario).toLowerCase() !== 'administrador01' && u.rol !== 'administrador')
          .map(u => String(u.usuario));
      }),
      catchError(() => of([]))
    );
  }

  enviarInvitacion(idComunidad: string, lector: string): Observable<{ exito: boolean; mensaje: string; invitacion?: InvitacionComunidad }> {
    return this.http.post<any>(`${this.apiUrl}/${encodeURIComponent(idComunidad)}/invitar`, { lector }, {
      headers: this.headersConUsuario()
    }).pipe(
      map(res => ({
        exito: true,
        mensaje: res.mensaje || 'Invitación enviada exitosamente',
        invitacion: res.invitacion
      })),
      catchError(err => of({
        exito: false,
        mensaje: err.error?.error || 'Error al enviar invitación'
      }))
    );
  }

  obtenerInvitacionesPendientes(usuario: string): Observable<InvitacionComunidad[]> {
    if (!usuario) return of([]);
    return this.http.get<InvitacionComunidad[]>(`${this.apiUrl}/invitaciones/pendientes/${encodeURIComponent(usuario)}`).pipe(
      catchError(() => of([]))
    );
  }

  obtenerRespuestasRechazadasAdmin(admin: string): Observable<InvitacionComunidad[]> {
    if (!admin) return of([]);
    return this.http.get<InvitacionComunidad[]>(`${this.apiUrl}/invitaciones/respuestas/${encodeURIComponent(admin)}`).pipe(
      catchError(() => of([]))
    );
  }

  responderInvitacion(idInvitacion: string, aceptar: boolean): Observable<{ exito: boolean; aceptada: boolean; mensaje: string; comunidad?: Comunidad }> {
    return this.http.post<any>(`${this.apiUrl}/invitaciones/${encodeURIComponent(idInvitacion)}/responder`, {
      aceptar,
      usuario: this.obtenerUsuarioActual()
    }, {
      headers: this.headersConUsuario()
    }).pipe(
      map(res => {
        if (res.comunidad) {
          this.establecerComunidadActiva(res.comunidad);
        }
        return {
          exito: true,
          aceptada: Boolean(res.aceptada),
          mensaje: res.mensaje || (aceptar ? 'Bienvenido a la comunidad' : 'INVITACIÓN RECHAZADA'),
          comunidad: res.comunidad
        };
      }),
      catchError(err => of({
        exito: false,
        aceptada: false,
        mensaje: err.error?.error || 'Error al responder invitación'
      }))
    );
  }

  eliminarMiembros(idComunidad: string, miembros: string[]): Observable<{ exito: boolean; mensaje: string; comunidad?: Comunidad }> {
    return this.http.post<any>(`${this.apiUrl}/${encodeURIComponent(idComunidad)}/miembros/eliminar`, { miembros }, {
      headers: this.headersConUsuario()
    }).pipe(
      map(res => {
        if (res.comunidad) {
          this.establecerComunidadActiva(res.comunidad);
        }
        return { exito: true, mensaje: res.mensaje || 'Miembros eliminados de la comunidad exitosamente', comunidad: res.comunidad };
      }),
      catchError(err => of({
        exito: false,
        mensaje: err.error?.error || 'Error al eliminar miembros'
      }))
    );
  }
}
