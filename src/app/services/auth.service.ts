// src/app/services/auth.service.ts
import { Injectable } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class AuthService {
  // -- Claves centralizadas
  private static readonly K_TOKEN = 'token';
  private static readonly K_REPID = 'repId';
  private static readonly K_NOMBRE = 'nombre';

  // -- Cache en memoria (evita hits a localStorage)
  private token: string | null;
  private repId: number | null;
  private nombre: string | null;

  constructor() {
    this.token  = localStorage.getItem(AuthService.K_TOKEN);
    this.nombre = localStorage.getItem(AuthService.K_NOMBRE);
    const rid   = localStorage.getItem(AuthService.K_REPID);
    this.repId  = rid != null ? Number(rid) : null;
  }

  // -- Guardar sesión (desde respuesta de login)
  setToken(token: string, repId: number, nombre: string) {
    this.token = token;
    this.repId = repId;
    this.nombre = nombre;
    localStorage.setItem(AuthService.K_TOKEN, token);
    localStorage.setItem(AuthService.K_REPID, String(repId));
    localStorage.setItem(AuthService.K_NOMBRE, nombre);
  }

  // -- Getters (memoria -> storage)
  getToken(): string | null {
    return this.token ?? localStorage.getItem(AuthService.K_TOKEN);
  }
  getNombre(): string | null {
    return this.nombre ?? localStorage.getItem(AuthService.K_NOMBRE);
  }
  getRepId(): number | null {
    if (this.repId != null) return this.repId;
    const raw = localStorage.getItem(AuthService.K_REPID);
    return raw != null ? Number(raw) : null;
  }

  // -- Estado de sesión (ligero)
  isLoggedIn(): boolean {
    const tk = this.getToken();
    return !!tk && !this.isExpired(tk);
  }

  // -- Si el token es JWT, revisa exp; si no, siempre válido
  private isExpired(token: string): boolean {
    try {
      const parts = token.split('.');
      if (parts.length !== 3) return false; // no es JWT
      const payload = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')));
      const expSec = Number(payload?.exp ?? 0);
      if (!expSec) return false;
      const nowSec = Math.floor(Date.now() / 1000);
      return nowSec >= expSec;
    } catch {
      return false;
    }
  }

  // -- Limpiar solo llaves de la app (no usar clear global)
  logout() {
    this.token = this.nombre = null;
    this.repId = null;
    localStorage.removeItem(AuthService.K_TOKEN);
    localStorage.removeItem(AuthService.K_REPID);
    localStorage.removeItem(AuthService.K_NOMBRE);
  }
}