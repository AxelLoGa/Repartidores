// src/app/services/pagos.service.ts
import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { env, environment } from 'src/environments/environment';
import { AuthService } from './auth.service';

/* ===== Modelos ===== */
export interface DocMini {
  FOLIO: number;
  PAGSIN: number;
  NSALDO: number;
  ESTATUS?: number;
}
export interface PagoRow {
  NUMPAG: number;
  FECHA: string;
  HORA: string;
  TOTPAG: number;
  RAZON?: string;
  ESTATUS2?: number | string | null;
  ENTREGAS?: string;
}

@Injectable({ providedIn: 'root' })
export class PagosService {
  private readonly API = env.api; // p.ej. http://localhost:3000/api

  constructor(private http: HttpClient, private auth: AuthService) { }

  /* ===== Estrategia: centralizar headers/params y reutilizar adaptadores ===== */
  private authHeaders(): HttpHeaders {
    const tk = this.auth.getToken() ?? '';
    return tk ? new HttpHeaders({ Authorization: `Bearer ${tk}` }) : new HttpHeaders();
  }
  private opts(params?: Record<string, any>) {
    return { headers: this.authHeaders(), params: this.toParams(params) as any };
  }
  private toParams(obj?: Record<string, any>) {
    if (!obj) return undefined;
    const clean: Record<string, string> = {};
    for (const [k, v] of Object.entries(obj)) {
      if (v !== null && v !== undefined && v !== '') clean[k] = String(v);
    }
    return clean;
  }
  private adaptPagoRow = (r: any): PagoRow => ({
    NUMPAG: r.NUMPAG ?? r.numpag,
    FECHA: r.FECHA,
    HORA: r.HORA,
    TOTPAG: Number(r.TOTPAG ?? 0),
    RAZON: r.RAZON ?? '',
    ESTATUS2: r.ESTATUS2 ?? null,
    ENTREGAS: r.ENTREGAS ?? ''
  });

  /* ===== Catálogos ===== */
  getRutas(): Observable<Array<{ CVERUT: number; NOMBRE: string; NUM_CLIENTES: number }>> {
    return this.http.get<any[]>(`${this.API}/rutas`, this.opts()).pipe(
      map(rows =>
        rows.map(r => ({
          CVERUT: r.CVERUT ?? r.cverut,
          NOMBRE: r.NOMBRE ?? r.nombre,
          NUM_CLIENTES: r.NUM_CLIENTES ?? r.num_clientes ?? r.NUM ?? r.num ?? 0
        }))
      )
    );
  }

  getClientes(ruta: number, term = '', soloPendientes = false) {
    return this.http.get<any[]>(
      `${this.API}/clientes`,
      this.opts({
        ruta,
        term: term || undefined,
        // Nota: mantener la clave esperada por backend (singular)
        soloPendientes: soloPendientes ? 1 : undefined
      })
    );
  }

  /* ===== Documentos ===== */
  getDocsPorCliente(cte: number): Observable<DocMini[]> {
    return this.http.get<DocMini[]>(`${this.API}/documentos`, this.opts({ cte }));
  }

  buscarDocumentos(opts: {
    cte?: number; folio?: number; year?: number; months?: number; page?: number; limit?: number; salida?: number;
  } = {}) {
    return this.http.get<{ page: number; limit: number; returned: number; items: any[] }>(
      `${this.API}/documentos`,
      this.opts(opts)
    );
  }

  /* ===== Pagos (crear / listar / eliminar / PDF) ===== */
  crearPago(payload: {
    totales: { totpag: number; totiva: number; tototro: number };
    detalles: Array<{ doc?: string; folio?: number; cte?: number; pago: number; razon?: string; concepto?: string }>;
  }) {
    return this.http.post<{ ok: boolean; numpag: number }>(`${this.API}/pagos`, payload, this.opts());
  }

  pagosHoy(): Observable<PagoRow[]> {
    return this.http.get<any[]>(`${this.API}/pagos/hoy`, this.opts()).pipe(
      map(rows => rows.map(this.adaptPagoRow))
    );
  }

  pagosPorFecha(fecha?: string): Observable<PagoRow[]> {
    return this.http.get<any[]>(
      `${this.API}/pagos`,
      this.opts({ fecha: fecha || undefined })
    ).pipe(map(rows => rows.map(this.adaptPagoRow)));
  }

  eliminarPago(numpag: number) {
    return this.http.delete<{ ok: boolean }>(`${this.API}/pagos/${numpag}`, this.opts());
  }

  // Nota: menos seguro (token en query). Prefiere Blob + Authorization si es posible.
  pdfPagoUrl(numpag: number): string {
    const tk = this.auth.getToken() ?? '';
    return `${this.API}/pagos/${numpag}/pdf?token=${encodeURIComponent(tk)}`;
  }

  fetchPagoPdfBlob(numpag: number): Observable<Blob> {
    return this.http.get(`${this.API}/pagos/${numpag}/pdf`, {
      ...this.opts(),
      responseType: 'blob' as const
    });
  }

  sendPagoEmail(numpag: number) {
    return this.http.post<{ ok: boolean }>(`${this.API}/pagos/${numpag}/email`, {}, this.opts());
  }

  subirFirmas(numpag: number, body: { rep: string; tienda: string }) {
    return this.http.post<{ ok: boolean }>(`${this.API}/pagos/${numpag}/firmas`, body, this.opts());
  }

  /* ===== Salidas/Folios (unificar base y auth) ===== */
  getSalidasPorCliente(cte: number) {
    return this.http.get<{ salidas: Array<{ NUMENT: number; ORDENES: number; NSALDO: number, }> }>(
      `${this.API}/documentos/salidas`,
      this.opts({ cte })
    );
  }

  getFoliosPorSalida(cte: number, nument: number) {
    return this.http.get<{ ok: boolean; items: Array<{ FOLIO: number; PAGSIN: number; NSALDO: number }> }>(
      `${this.API}/documentos/por-salida`,
      this.opts({ cte, nument })
    );
  }

  getClientesPendientes(ruta: number, term = '') {
    return this.http.get<any[]>(
      `${this.API}/clientes`,
      this.opts({ ruta, term: term || undefined, soloPendientes: 1 })
    );
  }
  cancelarPago(numpag: number) {
    return this.http.post<any>(`${this.API}/pagos/${numpag}/cancelar`, {});
  }
  getResumenPagos(fecha?: string) {
    const params = fecha ? { params: { fecha } } : {};
    return this.http.get<any>(`${this.API}/pagos/resumen`, params);
  }

  getClientesNeedsEntrega(ruta: number) {
    return this.http.get<number[]>(
      `${this.API}/clientes/needs-entrega`,
      this.opts({ ruta })
    );
  }

  aplicarCorte(body: { fecha: string; pass: string; confirm?: boolean }) {
    return this.http.post<any>(
      `${this.API}/cortes/aplicar`,
      body,
      this.opts()
    );
  }
}