// src/app/pages/lista/lista.page.ts
import { Component, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IonContent, IonHeader, IonTitle, IonToolbar, IonItem, IonList, IonButton, IonRefresher, IonRefresherContent, IonDatetime, IonButtons, IonIcon, IonBadge } from '@ionic/angular/standalone';
import { AlertController, NavController } from '@ionic/angular';

import { ApiService } from 'src/app/services/api.service';
import { PagoRow } from 'src/app/services/api.service';

import { addIcons } from 'ionicons';
import { arrowBackOutline } from 'ionicons/icons';
import { ChangeDetectorRef } from '@angular/core';
import { HttpClient } from '@angular/common/http';

import { ModalController } from '@ionic/angular';
import { CorteModalComponent } from 'src/app/modal/corte-modal.component';
import { PagosService } from 'src/app/services/pagos.service';

@Component({
  standalone: true,
  selector: 'app-lista',
  templateUrl: './lista.page.html',
  styleUrls: ['./lista.page.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    IonContent, IonHeader, IonTitle, IonToolbar,
    IonItem, IonList, IonButton,
    IonRefresher, IonRefresherContent, IonDatetime,
    IonButtons, IonIcon,
  ]
})
export class ListaPage {

  pagos: PagoRow[] = [];
  loading = false;
  /** YYYY-MM-DD */
  fecha?: string;

  constructor(

    private api: ApiService,
    private pagosSvc: PagosService,
    private alertCtrl: AlertController,
    private navCtrl: NavController,
    private cdr: ChangeDetectorRef,
    private http: HttpClient,
    private modalCtrl: ModalController,

  ) {
    addIcons({ arrowBackOutline });
  }

  ionViewWillEnter() {
    this.load();
  }

  get totalDia(): number {
    return this.pagos.reduce((a, r) => a + Number(r.TOTAL || 0), 0);
  }

  trackByPago = (_: number, p: PagoRow) => p.NUMPAG;

  ngOnInit() {
    this.load();
  }

  ionViewDidEnter() {
    this.load();
  }

  /* ===== Data loading ===== */
  private fetch() {
    return this.api.pagosPorFecha(this.fecha);
  }

  load() {
    if (this.loading) return;
    this.loading = true;

    const normalize = (r: any): PagoRow => {
      const totpag = Number(r.TOTPAG ?? r.totpag ?? 0);
      const totiva = Number(r.TOTIVA ?? r.totiva ?? 0);
      const tototro = Number(r.TOTOTRO ?? r.tototro ?? 0);
      const total = totpag + totiva + tototro;

      return {
        NUMPAG: r.NUMPAG ?? r.numpag,
        FECHA: r.FECHA ?? r.fecha,
        HORA: r.HORA ?? r.hora,
        TOTPAG: totpag,
        TOTIVA: totiva,
        TOTOTRO: tototro,
        TOTAL: total,
        RAZON: r.RAZON ?? r.razon ?? '',
        ESTATUS2: r.ESTATUS2 ?? r.estatus2 ?? null,
        ENTREGAS: (r.ENTREGAS ?? r.entregas ?? r.Entrega ?? r.entrega ?? '') + '',
        REQFACT: Number(r.REQFACT ?? r.reqfact ?? 0),

        NUMENT: Number(r.NUMENT ?? r.nument ?? 0),

        CVEOPE: r.CVEOPE ?? r.cveope ?? null,
        OPERADOR_NOMBRE: (r.OPERADOR_NOMBRE ?? r.operador_nombre ?? '').trim(),
      } as any;
    };


    this.fetch().subscribe({
      next: rows => {
        this.pagos = (rows || [])
          .map(normalize)
          .filter(p => p.ESTATUS2 !== '3');

        this.loadResumen();
        this.cdr.markForCheck();
      },
      error: () => {
        this.pagos = [];
        this.loadResumen();
        this.cdr.markForCheck();
      }
    }).add(() => {
      this.loading = false;
      this.cdr.markForCheck();
    });
  }

  doRefresh(ev: CustomEvent) {
    const normalize = (r: any): PagoRow => {
      const totpag = Number(r.TOTPAG ?? r.totpag ?? 0);
      const totiva = Number(r.TOTIVA ?? r.totiva ?? 0);
      const tototro = Number(r.TOTOTRO ?? r.tototro ?? 0);
      const total = totpag + totiva + tototro;

      return {
        NUMPAG: r.NUMPAG ?? r.numpag,
        FECHA: r.FECHA ?? r.fecha,
        HORA: r.HORA ?? r.hora,
        TOTPAG: totpag,
        TOTIVA: totiva,
        TOTOTRO: tototro,
        TOTAL: total,
        RAZON: r.RAZON ?? r.razon ?? '',
        ESTATUS2: r.ESTATUS2 ?? r.estatus2 ?? null,
        ENTREGAS: r.ENTREGAS ?? r.entregas ?? '',
        REQFACT: Number(r.REQFACT ?? r.reqfact ?? 0),
        NUMENT: Number(r.NUMENT ?? r.nument ?? 0),

        CVEOPE: r.CVEOPE ?? r.cveope ?? null,
        OPERADOR_NOMBRE: (r.OPERADOR_NOMBRE ?? r.operador_nombre ?? '').trim(),
      } as any;
    };

    this.fetch().subscribe({
      next: rows => (this.pagos = (rows || []).map(normalize)),
      error: () => (this.pagos = [])
    }).add(() => (ev.target as HTMLIonRefresherElement).complete());
  }

  onFechaChange(val: string | string[] | null | undefined) {
    const iso = Array.isArray(val) ? (val[0] ?? null) : (val ?? null);
    this.fecha = iso ? iso.slice(0, 10) : undefined;
    this.load();
  }


  /* ===== Actions ===== */
  verPDF(numpag: number) {
    const w = window.open('', '_blank');
    this.api.fetchPagoPdfBlob(numpag).subscribe({
      next: blob => {
        const url = URL.createObjectURL(blob);
        if (w) { w.location.href = url; setTimeout(() => URL.revokeObjectURL(url), 60_000); }
      },
      error: () => { if (w) w.close(); }
    });
  }

  async confirmarEliminar(numpag: number) {
    const alertEl = await this.alertCtrl.create({
      header: 'Confirmar eliminación',
      message: '¿Seguro que quieres eliminar? Esta acción será permanente.',
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        { text: 'Eliminar', role: 'destructive', handler: () => this.eliminarPago(numpag) }
      ]
    });
    await alertEl.present();
  }

  private eliminarPago(numpag: number) {
    this.api.eliminarPago(numpag).subscribe({
      next: () => {
        this.pagos = this.pagos.filter(p => p.NUMPAG !== numpag);
      }

    });
  }

  goBack() { this.navCtrl.back(); }

  enviarPorCorreo(numpag: number) {
    this.loading = true;
    this.api.sendPagoEmail(numpag).subscribe({
      next: () => alert('Enviado: se envió el PDF al correo del cliente (y copia a la empresa, si aplica).'),
      error: e => alert(e?.error?.error || 'No se pudo enviar el correo (verifica que el cliente tenga email).')
    }).add(() => { this.loading = false; });
  }

  firstEntrega = (s: unknown) => {
    const str = (s ?? '').toString().trim();
    if (!str) return '-';
    return str.split(',')[0].trim();
  };

  resumen = { registros: 0, totalGeneral: 0, totalEfectivo: 0, totalCheque: 0 };

  loadResumen() {
    this.api.getResumenPagos(this.fecha).subscribe({
      next: (r: any) => {
        this.resumen = {
          registros: Number(r?.registros ?? 0),
          totalGeneral: Number(r?.totalGeneral ?? 0),
          totalEfectivo: Number(r?.totalEfectivo ?? 0),
          totalCheque: Number(r?.totalCheque ?? 0),
        };
        this.cdr.markForCheck();
      },
      error: () => {
        this.resumen = { registros: 0, totalGeneral: 0, totalEfectivo: 0, totalCheque: 0 };
        this.cdr.markForCheck();
      }
    });
  }

  money(n: number) {
    return '$' + Number(n || 0).toFixed(2);
  }

  private todayISO(): string {
    const d = new Date();
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }

  async abrirCorte() {
    const fecha = this.fecha || this.todayISO();


    let r: any;
    try {
      r = await new Promise((resolve, reject) => {
        this.api.getResumenPagos(fecha).subscribe({ next: resolve, error: reject });
      });
    } catch (e) {
      console.error('resumen error', e);
      window.alert('No se pudo cargar el resumen para el corte.');
      return;
    }

    const registros = Number(r?.registros ?? 0);
    const totalEfectivo = Number(r?.totalEfectivo ?? 0);
    const totalCheque = Number(r?.totalCheque ?? 0);
    const totalGeneral = Number(r?.totalGeneral ?? (totalEfectivo + totalCheque));


    if (registros <= 0) {
      window.alert('No hay pagos para cortar en esa fecha.');
      return;
    }

    const modal = await this.modalCtrl.create({
      component: CorteModalComponent,
      componentProps: {
        fecha,
        registros,
        totalEfectivo,
        totalCheque,
        totalGeneral
      },
      backdropDismiss: false
    });

    await modal.present();
    const { data, role } = await modal.onDidDismiss();


    if (role !== 'ok') return;


    const pass = String(data?.pass || '').trim();
    if (!pass) return;


    this.loading = true;
    this.pagosSvc.aplicarCorte({ fecha, pass, confirm: true }).subscribe({
      next: (resp: any) => {
        window.alert(resp?.msg || 'Corte aplicado');
        this.load();
        this.loadResumen();
      },
      error: (err) => {
        console.error('corte error', err);
        window.alert(
          (err?.error?.msg || 'No se pudo aplicar el corte')
          + (err?.error?.detail ? `\n\n${err.error.detail}` : '')
        );
      }
    }).add(() => this.loading = false);
  }
}
