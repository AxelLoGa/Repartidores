import { Component, Input, OnInit, ChangeDetectionStrategy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  IonHeader, IonToolbar, IonTitle, IonContent, IonButton, IonButtons,
  IonList, IonItem, IonLabel, IonSpinner, IonChip, IonIcon
} from '@ionic/angular/standalone';
import { ModalController } from '@ionic/angular/standalone';
import { ApiService } from '../services/api.service';
import { finalize, timeout } from 'rxjs/operators';

@Component({
  standalone: true,
  selector: 'app-folio-info-modal',
  templateUrl: './folio-info-modal.component.html',
  styleUrls: ['./folio-info-modal.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    IonHeader, IonToolbar, IonTitle, IonContent,
    IonButtons, IonButton, IonList, IonItem, IonLabel, IonSpinner,
    IonChip, IonIcon
  ],
})
export class FolioInfoModalComponent implements OnInit {
  @Input() folio!: number;

  loading = true;
  error = '';
  data: any = null;

  private readonly fmtMX = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' });

  constructor(
    private modalCtrl: ModalController,
    private api: ApiService,
    private cdr: ChangeDetectorRef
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
    this.cdr.markForCheck();

    this.api.getInfoFolio(this.folio).pipe(
      timeout(12000),
      finalize(() => {
        this.loading = false;
        this.cdr.markForCheck();
      })
    ).subscribe({
      next: (r) => {
        this.data = r;
        this.cdr.markForCheck();
      },
      error: (e) => {
        this.error =
          e?.name === 'TimeoutError'
            ? 'El servidor tardó demasiado.'
            : (e?.error?.error || 'No se pudo cargar la info del folio');
        this.cdr.markForCheck();
      }
    });
  }

  // ===== Helpers para template =====
  get imgFolio(): string {
    return this.data?.foto || 'assets/img/orden-default.png';
  }

  get lm(): any[] {
    const v = this.data?.lentesMateriales;
    return Array.isArray(v) ? v : [];
  }

  money(v: any): string {
    return this.fmtMX.format(Number(v || 0));
  }

  fmtFecha(v: any): string {
    if (!v) return '-';
    const d = new Date(v);
    return Number.isNaN(d.getTime()) ? String(v) : d.toLocaleDateString('es-MX');
  }

  val(v: any): string {
    return (v === null || v === undefined || v === '') ? '-' : String(v);
  }
}
