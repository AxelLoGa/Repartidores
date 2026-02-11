import { Component, Input, OnInit, ChangeDetectionStrategy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  IonHeader, IonToolbar, IonTitle, IonContent, IonButtons, IonButton,
  IonList, IonItem, IonLabel, IonSpinner, IonIcon, IonChip
} from '@ionic/angular/standalone';
import { ModalController } from '@ionic/angular/standalone';
import { ApiService } from '../services/api.service';
import { FolioInfoModalComponent } from './folio-info-modal.component';
import { finalize, timeout } from 'rxjs/operators';

type EstadoCuentaResponse = {
  cte: number;
  cliente: string | null;
  saldoTotal: number;
  folios: Array<{
    folio: number;
    fecha?: string | null;
    fechaSalida?: string | null;
    sa_fec?: string | null;
    total: number;
    pagado: number;
    pendiente: number;
  }>;
};

@Component({
  standalone: true,
  selector: 'app-estado-cuenta-modal',
  templateUrl: './estado-cuenta-modal.component.html',
  styleUrls: ['./estado-cuenta-modal.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    IonHeader, IonToolbar, IonTitle, IonContent,
    IonButtons, IonButton, IonList, IonItem, IonLabel, IonSpinner, IonIcon, IonChip
  ],
})
export class EstadoCuentaModalComponent implements OnInit {
  @Input() cte!: number;

  loading = true;
  error = '';
  data: EstadoCuentaResponse | null = null;

  private readonly fmtMX = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' });

  constructor(
    private modalCtrl: ModalController,
    private api: ApiService,
    private cdr: ChangeDetectorRef,
  ) {}

  ngOnInit() {
    this.cargar();
  }

  close() {
    this.modalCtrl.dismiss();
  }

  cargar() {
    this.loading = true;
    this.error = '';
    this.data = null;
    this.cdr.detectChanges();

    this.api.getEstadoCuenta(this.cte).pipe(
      timeout(12000),
      finalize(() => {
        this.loading = false;
        this.cdr.detectChanges();
      })
    ).subscribe({
      next: (r: EstadoCuentaResponse) => {
        this.data = r;
        this.cdr.detectChanges();
        console.log('estado-cuenta OK:', r);
      },
      error: (e: any) => {
        this.error =
          e?.name === 'TimeoutError' ? 'El servidor tardó demasiado.' :
          e?.error?.error || 'No se pudo cargar estado de cuenta';
        console.log('estado-cuenta ERROR:', e);
        this.cdr.detectChanges();
      }
    });
  }

  trackByFolio = (_: number, f: any) => f?.folio ?? f;

  getFechaSalida(f: any): string | null {
    return (f?.fechaSalida ?? f?.FECHASALIDA ?? f?.sa_fec ?? f?.SA_FEC ?? null);
  }

  fmtFecha(v: any): string {
    if (!v) return '';
    const d = new Date(v);
    if (Number.isNaN(d.getTime())) return String(v);
    return d.toLocaleDateString('es-MX');
  }

  money(n: any): string {
    return this.fmtMX.format(Number(n || 0));
  }

  async verInfoFolio(folio: number) {
    const modal = await this.modalCtrl.create({
      component: FolioInfoModalComponent,
      componentProps: { folio }
    });
    await modal.present();
  }
}