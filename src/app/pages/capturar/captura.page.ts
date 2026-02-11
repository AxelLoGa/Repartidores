import { Component, OnInit, ViewChild, ElementRef, ChangeDetectionStrategy, NgZone, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

import { IonContent, IonHeader, IonTitle, IonToolbar, IonItem, IonInput, IonButton, IonList, IonLabel, IonFooter, IonButtons, IonIcon, IonItemOptions, IonItemOption, IonItemSliding, IonModal, IonCheckbox, IonNote, IonInfiniteScroll, IonInfiniteScrollContent, IonSpinner, IonToggle } from '@ionic/angular/standalone';

import { ToastController, AlertController, NavController } from '@ionic/angular';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import SignaturePad from 'signature_pad';

import { AuthService } from 'src/app/services/auth.service';
import { PagosService } from 'src/app/services/pagos.service';
import { ModalController } from '@ionic/angular/standalone';

import { FolioInfoModalComponent } from 'src/app/modal/folio-info-modal.component';
import { EstadoCuentaModalComponent } from 'src/app/modal/estado-cuenta-modal.component';
import { PickerModalComponent } from 'src/app/modal/picker-modal.component';

interface MiniDoc {
  FOLIO: number;
  PAGSIN: number;   // pagado
  NSALDO: number;   // pendiente
  PACIENTE?: string;
  _pago?: number;   // edición local
  _selected?: boolean;
}

@Component({
  standalone: true,
  selector: 'app-capturar',
  templateUrl: './capturar.page.html',
  styleUrls: ['./capturar.page.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule, FormsModule,
    IonContent, IonHeader, IonTitle, IonToolbar,
    IonItem, IonInput, IonButton, IonList, IonLabel,
    IonFooter, IonButtons, IonIcon,
    IonItemOptions, IonItemOption, IonItemSliding,
    IonModal, IonCheckbox, IonNote,
    IonInfiniteScroll, IonInfiniteScrollContent, IonSpinner,
    IonToggle
  ]
})
export class CapturarPage implements OnInit {

  // ===== UI / Loading =====
  firmaLoading = false;
  firmaLoadingMsg = 'Preparando firmas...';
  guardandoFirmas = false;

  loading = false;
  loadingPend = false;
  loadingRutas = false;

  // ===== Estado base =====
  nombre = '';

  rutas: Array<{ CVERUT: number; NOMBRE: string; NUM_CLIENTES: number }> = [];
  rutaSel?: number;

  clientes: any[] = [];
  clienteSel?: number;

  folio?: number;
  salida?: number;

  docs: MiniDoc[] = [];
  totpag = 0;

  // ===== Modal pendientes / paginación =====
  showModal = false;
  isOpening = false;

  pendientes: MiniDoc[] = [];
  selFolios = new Set<number>();
  page = 1;
  limit = 50;
  hasMore = true;

  requiereFactura = false;

  // ===== Firmas =====
  showFirma = false;
  private ultimoNumpag?: number;

  private _payloadPendiente: any | null = null;
  @ViewChild('firmaRepCanvas') firmaRepCanvas?: ElementRef<HTMLCanvasElement>;
  @ViewChild('firmaTieCanvas') firmaTieCanvas?: ElementRef<HTMLCanvasElement>;

  private padRep?: SignaturePad;
  private padTie?: SignaturePad;

  private readonly fmtMX = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' });

  private firmasGuardadas = false;
  private cancelando = false;

  // ===== Restaurar =====
  private docsOriginales: MiniDoc[] = [];

  // ===== Select opts (por si lo usas en otro lado) =====
  selectOpts = { cssClass: 'wide-select-popover' };

  constructor(
    private modalCtrl: ModalController,
    private pagos: PagosService,
    private auth: AuthService,
    private toastCtrl: ToastController,
    private alertCtrl: AlertController,
    private router: Router,
    private zone: NgZone,
    private cdr: ChangeDetectorRef,
    private nav: NavController
  ) { }

  ngOnInit(): void {
    this.nombre = this.auth.getNombre() || '';
    this.loadRutas();
    this.fraseActual = this.frases[Math.random() * this.frases.length];
  }

  /* =======================
   *  Helpers
   * ======================= */
  blockTouch(ev: TouchEvent) { ev.preventDefault(); }
  trackByFolio = (_: number, d: MiniDoc) => d.FOLIO;

  private clone<T>(obj: T): T {
    try {
      // @ts-ignore
      return typeof structuredClone === 'function'
        ? structuredClone(obj)
        : JSON.parse(JSON.stringify(obj));
    } catch {
      return JSON.parse(JSON.stringify(obj));
    }
  }

  private async toast(message: string, duration = 2000) {
    const t = await this.toastCtrl.create({ message, duration, position: 'bottom' });
    await t.present();
  }

  private setFirmaLoading(on: boolean, msg = 'Preparando firmas...') {
    this.zone.run(() => {
      this.firmaLoading = on;
      this.firmaLoadingMsg = msg;
      this.cdr.markForCheck();
    });
  }

  private recalcular() {
    this.totpag = this.docs.reduce((a, d) => a + Number(d._pago || 0), 0);
  }

  private snapshotDocs() {
    this.docsOriginales = this.clone(this.docs);
  }

  get hayCambios(): boolean {
    if (!this.docs.length || !this.docsOriginales.length) return false;
    const a = this.docs.map(d => ({ f: d.FOLIO, p: Number(d._pago || 0) }));
    const b = this.docsOriginales.map(d => ({ f: d.FOLIO, p: Number(d._pago || 0) }));
    return JSON.stringify(a) !== JSON.stringify(b);
  }

  restaurarDocs() {
    if (!this.docsOriginales.length) return;
    this.docs = this.clone(this.docsOriginales);
    this.recalcular();
    this.toast('Restaurado.');
    this.cdr.markForCheck();
  }

  async confirmarBorrarTodo() {
    if (!this.docs.length) return;

    const alert = await this.alertCtrl.create({
      header: 'Borrar todo',
      message: 'Esto quita todos los folios de la lista. ¿Seguro?',
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        { text: 'Borrar', role: 'confirm', handler: () => this.borrarTodo() }
      ]
    });
    await alert.present();
  }

  borrarTodo() {
    this.esCheque = false;
    this.docs = [];
    this.totpag = 0;
    this.docsOriginales = [];
    this.toast('Lista limpia.');
    this.cdr.markForCheck();
  }

  private limpiarLista() {
    this.esCheque = false;
    this.docs = [];
    this.totpag = 0;
    this.docsOriginales = [];

    // 🔥 reset FP
    this.fpEfectivo = 0;
    this.fpTotal = 0;
    this.fpError = '';

    this.cdr.markForCheck();
  }

  /* =======================
   *  Normalización de docs
   * ======================= */
  private mapItemToDoc = (d: any): MiniDoc => {
    const pendiente = Number(d.NSALDO ?? d.PENDIENTE ?? 0);
    const pagado = Number(d.PAGSIN ?? d.PAGADO ?? 0);
    const total = Number(d.TOTAL ?? 0);

    const nsaldo = pendiente > 0 ? pendiente : Math.max(0, total - pagado);
    const pagsin = pagado > 0 ? pagado : Math.max(0, total - nsaldo);

    const paciente = (d.PACIENTE ?? d.paciente ?? d.Paciente ?? '').toString().trim();

    return {
      FOLIO: Number(d.FOLIO),
      PAGSIN: pagsin,
      NSALDO: nsaldo,
      PACIENTE: paciente,
      _pago: nsaldo
    };
  };

  private filaSalidaToDoc = (f: any): MiniDoc => {
    const total = Number(f.TOTAL ?? f.total ?? 0);
    const pagsin = Number(f.PAGSIN ?? f.pagsin ?? 0);
    const nsaldo = Number(f.NSALDO ?? f.nsaldo ?? (total - pagsin));

    const paciente = (f.PACIENTE ?? f.paciente ?? f.Paciente ?? '').toString().trim();

    return {
      FOLIO: Number(f.FOLIO ?? f.folio),
      PAGSIN: pagsin,
      NSALDO: nsaldo,
      PACIENTE: paciente,
      _pago: nsaldo
    };
  };

  /* =======================
   *  Catálogos (Rutas/Clientes)
   * ======================= */
  loadRutas() {
    this.loadingRutas = true;

    this.pagos.getRutas().subscribe({
      next: (r) => {
        this.rutas = r || [];
        this.cdr.markForCheck();
      },
      error: () => {
        this.rutas = [];
        this.cdr.markForCheck();
      }
    }).add(() => {
      this.loadingRutas = false;
      this.cdr.markForCheck();
    });
  }

  onRutaChange() {
    this.clienteSel = undefined;
    this.clientes = [];
    this.limpiarLista();

    if (this.rutaSel != null) {
      this.pagos.getClientes(this.rutaSel, '', true).subscribe({
        next: (r) => {
          this.clientes = r || [];
          this.cdr.markForCheck();
        },
        error: () => {
          this.clientes = [];
          this.cdr.markForCheck();
        }
      });
    }
  }

  onClienteChange() {
    this.limpiarLista();
    this.showModal = false;
    this.pendientes = [];
    this.selFolios.clear();
    this.page = 1;
    this.hasMore = true;
  }

  // ✅ getters para tu HTML
  get rutaSelObj() {
    return this.rutas.find(r => Number(r.CVERUT) === Number(this.rutaSel)) || null;
  }

  get clienteSelObj() {
    return this.clientes.find(c => Number(c.CTE) === Number(this.clienteSel)) || null;
  }

  // ✅ modal buscador
  async openRutaPicker() {
    if (!this.rutas?.length) {
      await this.toast('No hay rutas cargadas');
      return;
    }

    const modal = await this.modalCtrl.create({
      component: PickerModalComponent,
      componentProps: {
        title: 'Selecciona ruta',
        items: this.rutas,
        labelKey: 'NOMBRE',
        idKey: 'CVERUT',
        subKey: 'NUM_CLIENTES',
        subSuffix: 'clientes'
      }
    });

    await modal.present();
    const { data, role } = await modal.onDidDismiss();

    if (role === 'ok' && data) {
      this.zone.run(() => {
        this.rutaSel = Number(data.CVERUT);
        this.onRutaChange();
        this.cdr.markForCheck();
      });
    }
  }

  async openClientePicker() {
    if (!this.rutaSel) return;

    if (!this.clientes?.length) {
      await this.toast('No hay clientes para esa ruta');
      return;
    }

    const modal = await this.modalCtrl.create({
      component: PickerModalComponent,
      componentProps: {
        title: 'Selecciona cliente',
        items: this.clientes,
        labelKey: 'RAZON',
        idKey: 'CTE'
      }
    });

    await modal.present();

    const ruta = Number(this.rutaSel);
    const baseClientes = this.clientes;

    this.pagos.getClientesNeedsEntrega(Number(this.rutaSel)).subscribe({
      next: (ids: any[]) => {
        const set = new Set(ids.map(String));

        for (const c of this.clientes) {
          c.NEEDS_ENTREGA = set.has(String(c.CTE)) ? 1 : 0;
        }

        this.ordenarClientesPorEntrega();

        const c = this.clientes.find(x => Number(x.CTE) === Number(this.clienteSel));
        if (c) c.NEEDS_ENTREGA = 0;


        this.ordenarClientesPorEntrega();
        this.cdr.markForCheck();

        // “poke” para que el modal refresque
        modal.componentProps = { ...modal.componentProps };
        this.cdr.markForCheck();
      },
      error: (e) => console.log('needs-entrega error', e)
    });

    const { data, role } = await modal.onDidDismiss();

    if (role === 'ok' && data) {
      this.zone.run(() => {
        this.clienteSel = Number(data.CTE);
        this.onClienteChange();
        this.cdr.markForCheck();
      });
    }
  }

  /* =======================
   *  Navegación / sesión
   * ======================= */
  logout() {
    localStorage.removeItem('token');
    this.router.navigate(['/login']);
  }

  irLista() {
    this.nav.navigateForward('/lista');
  }

  /* =======================
   *  Modal pendientes
   * ======================= */
  async abrirSeleccionPendientes(cte?: number) {
    if (!cte || this.isOpening) return;

    this.isOpening = true;
    this.loadingPend = true;
    this.selFolios.clear();
    this.pendientes = [];
    this.page = 1;
    this.hasMore = true;

    try {
      const r = await firstValueFrom(
        this.pagos.buscarDocumentos({ cte, months: 6, page: this.page, limit: this.limit })
      );
      const items = r?.items ?? [];

      this.zone.run(() => {
        this.pendientes = items.map(this.mapItemToDoc).sort((a, b) => a.FOLIO - b.FOLIO);
        this.hasMore = items.length === this.limit;
        this.showModal = this.pendientes.length > 0;
        this.loadingPend = false;
        this.cdr.markForCheck();
      });

      if (!this.showModal) await this.toast('Sin folios pendientes');
    } catch (e: any) {
      await this.toast(e?.error?.error || 'Error cargando pendientes');
      this.showModal = false;
    } finally {
      this.loadingPend = false;
      this.isOpening = false;
      this.cdr.markForCheck();
    }
  }

  cargaMas(ev: any) {
    const infinite = ev?.target as any; // ion-infinite-scroll

    // helper seguro
    const done = () => {
      try { infinite?.complete?.(); } catch { }
    };

    if (!this.hasMore || !this.clienteSel) {
      try { infinite.disabled = true; } catch { }
      done();
      return;
    }

    this.page++;

    this.pagos.buscarDocumentos({ cte: this.clienteSel, months: 6, page: this.page, limit: this.limit })
      .subscribe({
        next: (r) => {
          const nuevos = (r?.items ?? []).map(this.mapItemToDoc);

          this.zone.run(() => {
            if (nuevos.length) {
              this.pendientes.push(...nuevos);
              this.pendientes.sort((a, b) => a.FOLIO - b.FOLIO);
            }

            // 👇 clave: si vino menos que el límite (o 0), ya no hay más
            this.hasMore = nuevos.length === this.limit;

            if (!this.hasMore) {
              try { infinite.disabled = true; } catch { }
            }

            done();
            this.cdr.markForCheck();
          });
        },
        error: () => {
          // si truena, no dejes el spinner colgado
          this.zone.run(() => {
            try { infinite.disabled = true; } catch { }
            this.hasMore = false;
            done();
            this.cdr.markForCheck();
          });
        }
      });
  }


  toggleSel(folio: number) {
    this.selFolios.has(folio) ? this.selFolios.delete(folio) : this.selFolios.add(folio);
  }

  agregarSeleccionados() {
    const map = new Map<number, MiniDoc>(this.docs.map(d => [d.FOLIO, d]));
    for (const d of this.pendientes) {
      if (this.selFolios.has(d.FOLIO) && !map.has(d.FOLIO)) map.set(d.FOLIO, d);
    }

    this.docs = Array.from(map.values());
    this.recalcular();
    this.snapshotDocs();
    this.showModal = false;

    this.cdr.markForCheck();
  }

  /* =======================
   *  Búsqueda por folio
   * ======================= */
  buscarDocs() {
    if (!this.folio) {
      this.toast('Captura un folio o usa "Traer órdenes con saldo".');
      return;
    }

    this.loadingPend = true;
    this.pagos.buscarDocumentos({ folio: this.folio, page: 1, limit: 50 }).subscribe({
      next: (r) => {
        const items = (r?.items ?? []).map(this.mapItemToDoc);
        if (!items.length) {
          this.toast('Folio no tiene pendientes');
          return;
        }

        const map = new Map<number, MiniDoc>(this.docs.map(d => [d.FOLIO, d]));
        for (const n of items) if (!map.has(n.FOLIO)) map.set(n.FOLIO, n);

        this.docs = Array.from(map.values());
        this.recalcular();
        this.snapshotDocs();
        this.showModal = false;

        this.cdr.markForCheck();
      },
      error: (e) => this.toast(e?.error?.error || 'Error cargando folio'),
      complete: () => {
        this.loadingPend = false;
        this.cdr.markForCheck();
      }
    });
  }

  /* =======================
   *  Órdenes por entrega
   * ======================= */
  async onTraerFoliosPorSalida() {
    if (!this.clienteSel) {
      this.toast('Selecciona un cliente');
      return;
    }

    try {
      this.loadingPend = true;

      const r = await firstValueFrom(this.pagos.getSalidasPorCliente(this.clienteSel));
      const salidas = (r?.salidas || []).map((s: any) => {
        const nument = Number(s.NUMENT ?? s.nument);
        const ordenes = Number(s.ORDENES ?? s.ordenes ?? 0);
        const total = Number(s.TOTAL ?? s.total ?? 0);
        const pagsin = Number(s.PAGSIN ?? s.pagsin ?? 0);
        const nsaldo = Number(s.NSALDO ?? s.nsaldo ?? (total - pagsin));
        const fsalida = (s.FSALIDA ?? s.fsalida ?? '').toString().slice(0, 10);
        return { nument, ordenes, nsaldo, fsalida };
      }).sort((a, b) => b.nument - a.nument);

      if (!salidas.length) {
        this.toast('Este cliente no tiene entregas con saldo.');
        return;
      }

      const inputs: import('@ionic/angular').AlertInput[] = salidas.map(s => ({
        type: 'radio',
        label: `${s.nument} — ${this.formatFechaSalida(s.fsalida)} — ${s.ordenes} órdenes — saldo ${this.fmtMX.format(s.nsaldo)}`,
        value: s.nument
      }));

      const alert = await this.alertCtrl.create({
        header: 'Selecciona una entrega',
        inputs,
        buttons: [
          { text: 'Cancelar', role: 'cancel' },
          {
            text: 'Traer folios',
            handler: async (nument?: number): Promise<boolean> => {
              if (!nument) return false;

              try {
                this.zone.run(() => { this.loadingPend = true; this.cdr.markForCheck(); });

                const rr = await firstValueFrom(this.pagos.getFoliosPorSalida(this.clienteSel!, nument));
                const folios = rr?.items || [];

                if (!folios.length) {
                  this.zone.run(() => { this.loadingPend = false; this.cdr.markForCheck(); });
                  this.toast('No hay folios con saldo en esa entrega.');
                  return false;
                }

                this.zone.run(() => {
                  const map = new Map<number, MiniDoc>(this.docs.map(d => [d.FOLIO, d]));
                  for (const f of folios) {
                    const FOLIO = Number(f.FOLIO ?? f.FOLIO);
                    if (!map.has(FOLIO)) map.set(FOLIO, this.filaSalidaToDoc(f));
                  }

                  this.docs = Array.from(map.values());
                  this.recalcular();
                  this.snapshotDocs();
                  this.loadingPend = false;

                  this.cdr.markForCheck();
                });

                return true;
              } catch {
                this.zone.run(() => { this.loadingPend = false; this.cdr.markForCheck(); });
                this.toast('Error cargando folios de la entrega');
                return false;
              }
            }
          }
        ]
      });

      await alert.present();

    } catch {
      this.toast('Error cargando entregas');
    } finally {
      this.loadingPend = false;
      this.cdr.markForCheck();
    }
  }

  /* =======================
   *  Edición de pagos
   * ======================= */
  setPago(i: number, v: unknown) {
    const n = Number(v ?? 0);
    const max = Number(this.docs[i].NSALDO || 0);

    this.docs[i]._pago = Number.isFinite(n)
      ? Math.max(0, Math.min(n, max))
      : 0;

    this.recalcular();
    this.cdr.markForCheck();
  }

  eliminar(idx: number) {
    this.docs.splice(idx, 1);
    this.recalcular();
    if (this.docs.length === 0) this.esCheque = false;
    this.cdr.markForCheck();
  }

  ponerTodoEnCero() {
    for (const d of this.docs) d._pago = 0;
    this.recalcular();
    this.toast('Listo: todos en $0 (entrega sin abono)');
    this.cdr.markForCheck();
  }

  /* =======================
   *  Crear pago y firmas
   * ======================= */
  private buildCrearPagoPayload() {
    console.log('[PAYLOAD] requiereFactura =', this.requiereFactura);
    const totpag = Number(this.totpag || 0);

    const detalles = this.docs
      .filter(d => Number(d._pago || 0) > 0)
      .map(d => ({
        folio: Number(d.FOLIO),
        cte: Number(this.clienteSel || 0),
        pago: Number(d._pago || 0),
        razon: 'Cobranza',
        concepto: 'ORDEN'
      }));

    return {
      totales: { totpag, totiva: 0, tototro: 0 },
      detalles,
      FORMPAG: this.esCheque ? 'CHEQUE' : 'EFECTIVO',
      REQFACT: this.requiereFactura ? 1 : 0,
    };
  }

  async confirmarPago() {
    this.recalcular();

    if (!this.docs.length || this.totpag <= 0) return;
    if (this.firmaLoading) return;

    const alert = await this.alertCtrl.create({
      header: 'Confirmar pago',
      subHeader: 'Revisa que tengas esta cantidad en manos',
      message: this.fmtMX.format(this.totpag),
      cssClass: 'alert-total',
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        { text: 'Continuar', role: 'confirm' }
      ]
    });

    await alert.present();
    const { role } = await alert.onDidDismiss();
    if (role !== 'confirm') return;

    this.setFirmaLoading(true, 'Creando pago...');

    console.log('[PRE] requiereFactura=', this.requiereFactura);
    const payload = this.buildCrearPagoPayload();
    console.log('[POSTING] REQFACT=', payload.REQFACT);
    this.pagos.crearPago(payload).subscribe({
      next: (r) => {
        this.ultimoNumpag = r.numpag;
        this.setFirmaLoading(true, 'Abriendo firmas...');
        this.abrirModalFirmas();
      },
      error: (e) => {
        this.setFirmaLoading(false);
        this.toast(e?.error?.error || 'No se pudo crear el pago');
      }
    });
    await this.refrescarNeedsEntrega();
  }

  private refrescarNeedsEntrega() {
    if (!this.rutaSel) return;

    this.pagos.getClientesNeedsEntrega(Number(this.rutaSel)).subscribe({
      next: (ids: any[]) => {
        const set = new Set(ids.map(String));
        for (const c of this.clientes) {
          c.NEEDS_ENTREGA = set.has(String(c.CTE)) ? 1 : 0;
        }
        this.cdr.markForCheck();
      }
    });
  }

  get puedeEntregarSinAbono() {
    return this.docs.length > 0 && this.totpag === 0 && this.docs.some(d => Number(d.NSALDO) > 0);
  }

  async confirmarEntregarSinAbono() {
    const alert = await this.alertCtrl.create({
      header: 'Entregar sin abono',
      message: 'Vas a entregar sin cobrar. ¿Deseas continuar?',
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        { text: 'Entregar', handler: () => this.entregarSinAbono() }
      ]
    });

    await alert.present();
  }

  private entregarSinAbono() {
    // NO crear pago aquí
    this.ultimoNumpag = undefined;

    // guarda el payload para usarlo después al confirmar firmas
    this._payloadPendiente = {
      totales: { totpag: 0, totiva: 0, tototro: 0 },
      detalles: this.docs.map(d => ({
        doc: 'O',
        folio: d.FOLIO,
        cte: this.clienteSel,
        pago: 0,
        razon: 'Entrega sin abono',
        concepto: 'DOCS'
      })),
      FP_EFECTIVO: this.fpEfectivo,

    };

    this.setFirmaLoading(true, 'Abriendo firmas...');
    this.abrirModalFirmas();
  }

  /* =======================
   *  Modal firmas
   * ======================= */
  abrirModalFirmas() {
    this.zone.run(() => {
      this.showFirma = true;
      this.cdr.detectChanges();

    });

    setTimeout(() => this.inicializarPads(), 150);
  }

  cerrarFirmas() {
    this.setFirmaLoading(false);
    const numpag = this.ultimoNumpag;
    this.showFirma = false;

    this.padRep?.off();
    this.padTie?.off();
    this.padRep = undefined;
    this.padTie = undefined;

    // ✅ si NO hay numpag (flujo $0), no hay nada que cancelar
    if (numpag && !this.firmasGuardadas && !this.cancelando) {
      this.cancelando = true;

      this.pagos.cancelarPago(numpag).subscribe({
        next: () => this.toast('Pago cancelado'),
        error: () => this.toast('No se pudo cancelar el pago'),
        complete: () => (this.cancelando = false)
      });
    }

    this.firmasGuardadas = false;
    this.ultimoNumpag = undefined;

    // limpiar payload pendiente al cerrar modal (cancelado o guardado)
    this._payloadPendiente = null;

    this.cdr.markForCheck();
  }

  get firmasCompletas(): boolean {
    return !!this.padRep && !!this.padTie && !this.padRep.isEmpty() && !this.padTie.isEmpty();
  }

  limpiarFirma(qual: 'rep' | 'tie') {
    (qual === 'rep' ? this.padRep : this.padTie)?.clear();
    this.cdr.markForCheck();
  }

  private exportFirmaCanvas(src: HTMLCanvasElement, maxW = 600, maxH = 250): string {
    const scale = Math.min(maxW / src.width, maxH / src.height, 1);

    const dst = document.createElement('canvas');
    dst.width = Math.max(1, Math.floor(src.width * scale));
    dst.height = Math.max(1, Math.floor(src.height * scale));

    const ctx = dst.getContext('2d');
    if (!ctx) return src.toDataURL('image/png');

    ctx.drawImage(src, 0, 0, dst.width, dst.height);
    return dst.toDataURL('image/png');
  }


  async guardarFirmasYRegistrar() {
    if (this.guardandoFirmas) return;

    if (!this.firmasCompletas) {
      await this.toast('Faltan firmas');
      return;
    }

    const repCanvas = this.firmaRepCanvas?.nativeElement;
    const tieCanvas = this.firmaTieCanvas?.nativeElement;
    if (!repCanvas || !tieCanvas) {
      await this.toast('No se encontraron los canvas');
      return;
    }

    this.guardandoFirmas = true;
    this.cdr.markForCheck();

    try {
      if (!this.ultimoNumpag) {
        if (!this._payloadPendiente) {
          await this.toast('No hay datos para registrar');
          return;
        }

        this.setFirmaLoading(true, 'Registrando entrega...');
        const r = await firstValueFrom(this.pagos.crearPago(this._payloadPendiente));
        const numpag = Number(r?.numpag || 0);

        if (!numpag) throw new Error('No se generó numpag');
        this.ultimoNumpag = numpag;
      }

      // ✅ subir firmas
      const rep = this.exportFirmaCanvas(repCanvas);
      const tienda = this.exportFirmaCanvas(tieCanvas);

      this.setFirmaLoading(true, 'Guardando firmas...');
      await firstValueFrom(this.pagos.subirFirmas(this.ultimoNumpag, { rep, tienda }));

      this.firmasGuardadas = true;
      await this.toast('Entrega registrada con firmas');

      this.cerrarFirmas();   // limpia payload + numpag
      this.limpiarLista();

    } catch (e: any) {
      await this.toast(e?.error?.detail || e?.error?.error || e?.message || 'No se pudieron guardar las firmas');
      // Si falló después de crear pago, aquí podrías intentar cancelar,
      // pero normalmente fallará solo si hay tema de red/DB.
    } finally {
      this.guardandoFirmas = false;
      this.setFirmaLoading(false);
      this.cdr.markForCheck();
    }
  }

  private inicializarPads(retry = 0) {
    this.padRep?.off();
    this.padTie?.off();
    this.padRep = undefined;
    this.padTie = undefined;

    const tryInit = (el?: HTMLCanvasElement) => {
      if (!el) return null;
      const w = el.clientWidth, h = el.clientHeight;
      if (!w || !h) return null;
      return this.initPad(el);
    };

    if (this.firmaRepCanvas) this.padRep = tryInit(this.firmaRepCanvas.nativeElement) || this.padRep;
    if (this.firmaTieCanvas) this.padTie = tryInit(this.firmaTieCanvas.nativeElement) || this.padTie;

    if ((!this.padRep || !this.padTie) && retry < 5) {
      setTimeout(() => this.inicializarPads(retry + 1), 60);
    }
  }

  private initPad(canvasEl: HTMLCanvasElement): SignaturePad {
    const ratio = Math.max(window.devicePixelRatio || 1, 1);
    const cssW = canvasEl.clientWidth || 320;
    const cssH = canvasEl.clientHeight || 160;

    const ctx = canvasEl.getContext('2d');
    if (ctx) ctx.setTransform(1, 0, 0, 1, 0, 0);

    canvasEl.width = Math.floor(cssW * ratio);
    canvasEl.height = Math.floor(cssH * ratio);

    if (ctx) ctx.scale(ratio, ratio);

    canvasEl.style.touchAction = 'none';

    const pad = new SignaturePad(canvasEl, {
      minWidth: 0.8,
      maxWidth: 2.4,
      penColor: '#0f1c3f'
    });

    const mark = () => this.zone.run(() => this.cdr.markForCheck());

    canvasEl.addEventListener('mouseup', mark);
    canvasEl.addEventListener('touchend', mark, { passive: true });
    canvasEl.addEventListener('pointerup', mark);

    return pad;
  }

  /* =======================
   *  Modales: Info / Estado
   * ======================= */
  async verInfoFolio() {
    const folio = Number(this.folio);
    if (!folio) return;

    const modal = await this.modalCtrl.create({
      component: FolioInfoModalComponent,
      componentProps: { folio }
    });

    await modal.present();
  }

  async verEstadoCuenta() {
    const cte = Number(this.clienteSel);
    if (!cte) {
      this.toast('Selecciona un cliente');
      return;
    }

    const modal = await this.modalCtrl.create({
      component: EstadoCuentaModalComponent,
      componentProps: { cte }
    });

    await modal.present();
  }

  abrirInfoDesdePendientes(folio: number) {
    this.folio = folio;
    this.verInfoFolio();
  }

  onFirmaModalDidPresent() {
    this.setFirmaLoading(false);
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        this.inicializarPads();
        this.cdr.detectChanges();
      });
    });
  }

  private formatFechaSalida(v: any): string {
    if (!v) return 's/f';

    const d = new Date(v);
    if (!isNaN(d.getTime())) {
      const dd = String(d.getDate()).padStart(2, '0');
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const yy = d.getFullYear();
      return `${dd}/${mm}/${yy}`;
    }

    return String(v);


  }
  get isAllPendientesSelected(): boolean {
    return this.pendientes.length > 0 && this.pendientes.every(d => this.selFolios.has(d.FOLIO));
  }

  toggleSelectAllPendientes() {
    if (!this.pendientes.length) return;

    if (this.isAllPendientesSelected) {
      // Quitar todos los que estén en la página cargada
      for (const d of this.pendientes) this.selFolios.delete(d.FOLIO);
    } else {
      // Seleccionar todos los que estén en la página cargada
      for (const d of this.pendientes) this.selFolios.add(d.FOLIO);
    }

    this.cdr.markForCheck();
  }

  fpEfectivo = 0;
  esCheque = false;

  onToggleCheque(ev: any) {
    this.esCheque = !!ev?.detail?.checked;
    this.cdr.markForCheck();
  }


  fpTotal = 0;
  fpError = '';

  toMoney(v: any): number {
    const s = String(v ?? '')
      .replace(/[^\d.,-]/g, '')   // quita $, espacios, letras
      .replace(',', '.');         // coma a punto

    const n = parseFloat(s);
    return Number.isFinite(n) ? Math.max(0, Math.round(n * 100) / 100) : 0;
  }


  recalcularFP() {
    this.fpTotal = this.toMoney(this.fpEfectivo);

    const total = this.toMoney(this.totpag);
    const diff = Math.round((this.fpTotal - total) * 100) / 100;

    this.fpError = '';

    if (total <= 0) {
      this.fpError = 'No hay total a pagar.';
      return;
    }

    if (diff !== 0) {
      this.fpError = `La suma de forma de pago debe ser ${total.toFixed(2)} (Diferencia: ${diff.toFixed(2)})`;
    }
  }

  get fpValida(): boolean {
    return !this.fpError && this.fpTotal > 0;
  }

  tomarFoto(tipo: 'cheque' | 'transf') {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.capture = 'environment';

    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return;

      const dataUrl = await this.fileToDataURL(file);

      this.recalcularFP();
      this.cdr.markForCheck?.();
    };

    input.click();
  }
  private fileToDataURL(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('No se pudo leer el archivo'));
      reader.onload = () => resolve(String(reader.result));
      reader.readAsDataURL(file);
    });
  }

  ionViewWillEnter() {
    this.esCheque = false;
    this.fraseActual = this.frases[Math.floor(Math.random() * this.frases.length)];
  }

  resetFacturaFlag() {
    this.requiereFactura = false;
    this.cdr.markForCheck();
  }
  onReqFactChange(ev: any) {
    this.requiereFactura = !!ev?.detail?.checked;
    console.log('[UI] checkbox checked=', ev.detail.checked, '=> requiereFactura=', this.requiereFactura);
    this.cdr.markForCheck();
  }

  frases = [
    'Todo listo para salir a ruta',
    'Revisa tus entregas del día',
    'Que tengas una ruta ligera',
    'Órdenes claras, entregas rápidas',
    'Hoy toca cerrar bien',
    'Buen día para entregar',
    'Revisa saldos pendientes',
    'Ruta cargada, vámonos',
    'Todo bajo control',
    'Seguimos en movimiento',
    'Buen trabajo hoy',
    'Gracias por tu esfuerzo',
    '    Vamos con calma'
  ];
  fraseActual = '';

  private ordenarClientesPorEntrega() {
    this.clientes.sort((a, b) => {
      const ea = Number(a.NEEDS_ENTREGA ?? 0);
      const eb = Number(b.NEEDS_ENTREGA ?? 0);

      if (ea !== eb) return eb - ea;

      return String(a.RAZON ?? '').localeCompare(String(b.RAZON ?? ''))
    })
  }
}