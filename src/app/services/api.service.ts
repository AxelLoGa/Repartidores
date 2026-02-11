import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from 'src/environments/environment';

export interface LoginResp { token: string; nombre: string; repId: number; }
export interface CrearPagoResp { ok: boolean; numpag: number; }
export interface CrearPagoPayload {
  totales: { totpag: number; totiva: number; tototro: number };
  detalles: Array<{ folio: number; cte: number; pago: number; razon: string; concepto: string }>;
}
export interface PagoRow {
  NUMPAG: number;
  FECHA: string;
  HORA: string;
  TOTPAG: number;
  TOTIVA: number;
  TOTOTRO: number;
  TOTAL: number;
  RAZON: string;
  ESTATUS2: string | null;
  ENTREGAS: string;
  NUMENT?: number;
  CVEOPE?: number | null;
  OPERADOR_NOMBRE?: string;
}

@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly base = environment.api;
  constructor(private http: HttpClient) {
    console.log('API BASE =', this.base);
  }
  // -- Estrategia: centralizar headers auth y params para evitar repetición
  private authHeaders(): HttpHeaders {
    const tk = localStorage.getItem('token') ?? '';
    return tk ? new HttpHeaders({ Authorization: `Bearer ${tk}` }) : new HttpHeaders();
  }
  private optsAuth(params?: Record<string, string | number>) {
    return { headers: this.authHeaders(), params: this.toParams(params) as any };
  }
  private toParams(obj?: Record<string, string | number>) {
    if (!obj) return undefined;
    const clean: Record<string, string> = {};
    Object.entries(obj).forEach(([k, v]) => {
      if (v !== null && v !== undefined && v !== '') clean[k] = String(v);
    });
    return clean;
  }

  // ========== LOGIN ==========
  login(usuario: string, password: string): Observable<LoginResp> {
    return this.http.post<LoginResp>(`${this.base}/auth/login`, { usuario, password });
  }
  // ========== PAGOS ==========
  crearPago(payload: CrearPagoPayload): Observable<CrearPagoResp> {
    return this.http.post<CrearPagoResp>(`${this.base}/pagos`, payload, this.optsAuth());
  }

  pagosHoy(): Observable<PagoRow[]> {
    return this.http.get<PagoRow[]>(`${this.base}/pagos/hoy`, this.optsAuth());
  }

  eliminarPago(numpag: number): Observable<{ ok: boolean }> {
    return this.http.delete<{ ok: boolean }>(`${this.base}/pagos/${numpag}`, this.optsAuth());
  }

  pagosPorFecha(fecha?: string): Observable<PagoRow[]> {
    return this.http.get<PagoRow[]>(
      `${this.base}/pagos`,
      fecha ? this.optsAuth({ fecha }) : this.optsAuth()
    );
  }

  // -- Nota: URL con token en query es menos segura; preferir la variante Blob.
  pdfPagoUrl(n: number): string {
    const tk = localStorage.getItem('token') ?? '';
    return `${this.base}/pagos/${n}/pdf?token=${encodeURIComponent(tk)}`;
  }

  fetchPagoPdfBlob(n: number): Observable<Blob> {
    return this.http.get(`${this.base}/pagos/${n}/pdf`, {
      ...this.optsAuth(),
      responseType: 'blob' as const
    });
  }

  sendPagoEmail(numpag: number): Observable<{ ok: boolean }> {
    return this.http.post<{ ok: boolean }>(`${this.base}/pagos/${numpag}/email`, {}, this.optsAuth());
  }

  // ========== DOCUMENTOS ==========
  getDocsPorCliente(cte: number): Observable<any[]> {
    return this.http.get<any[]>(`${this.base}/documentos`, this.optsAuth({ cte }));
  }

  // ========== SALIDAS ==========
  getSalidasPorCliente(cte: number): Observable<{
    ok: boolean;
    salidas: Array<{ nument: number; ordenes: number; total: number; pagsin: number; nsaldo: number }>;
  }> {
    return this.http.get<{
      ok: boolean;
      salidas: Array<{ nument: number; ordenes: number; total: number; pagsin: number; nsaldo: number }>;
    }>(`${this.base}/pagos/salidas`, this.optsAuth({ cte }));
  }

  getFoliosDeSalida(
    cte: number,
    nument: number
  ): Observable<{
    ok: boolean;
    folios: Array<{ folio: number; total: number; pagsin: number; nsaldo: number; fecha: string }>;
  }> {
    return this.http.get<{
      ok: boolean;
      folios: Array<{ folio: number; total: number; pagsin: number; nsaldo: number; fecha: string }>;
    }>(`${this.base}/pagos/salidas/${nument}/folios`, this.optsAuth({ cte }));
  }

  getInfoFolio(folio: number): Observable<any> {
    return this.http.get<any>(`${this.base}/folios/${folio}/info`, this.optsAuth());
  }
  getEstadoCuenta(cte: number) {
    return this.http.get<any>(`${this.base}/estado-cuenta`, this.optsAuth({ cte }));
  }

  cancelarPago(numpag: number) {
    return this.http.post<any>(`${this.base}/pagos/${numpag}/cancelar`, {}, this.optsAuth());
  }

  getResumenPagos(fecha?: string) {
    return this.http.get<any>(
      `${this.base}/pagos/resumen`,
      fecha ? this.optsAuth({ fecha }) : this.optsAuth()
    );
  }
  fetchFacturasPdfBlob(fecha: string) {
    return this.http.get(`${this.base}/facturas/pdf`, {
      ...this.optsAuth({ fecha }),
      responseType: 'blob' as const
    });
  }

  aplicarCorte(body: { fecha: string; pass: string }) {
    return this.http.post(`${this.base}/cortes/aplicar`, body, this.optsAuth());
  }
}