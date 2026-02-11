import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import {
  IonHeader, IonToolbar, IonTitle, IonButtons, IonButton,
  IonContent, IonItem, IonLabel, IonInput, IonList, IonNote
} from '@ionic/angular/standalone';
import { ModalController } from '@ionic/angular';

@Component({
  standalone: true,
  selector: 'app-corte-modal',
  imports: [
    CommonModule, FormsModule,
    IonHeader, IonToolbar, IonTitle, IonButtons, IonButton,
    IonContent, IonItem, IonLabel, IonInput, IonList, IonNote
  ],
  template: `
  <ion-header>
    <ion-toolbar>
      <ion-title>Corte del día</ion-title>
      <ion-buttons slot="end">
        <ion-button (click)="cancelar()">Cerrar</ion-button>
      </ion-buttons>
    </ion-toolbar>
  </ion-header>

  <ion-content class="ion-padding">
    <ion-note>
      <div><b>Fecha:</b> {{ fecha }}</div>
    </ion-note>

    <ion-list class="ion-margin-top">
      <ion-item>
        <ion-label>Registros</ion-label>
        <ion-note slot="end">{{ registros }}</ion-note>
      </ion-item>

      <ion-item>
        <ion-label>Total efectivo</ion-label>
        <ion-note slot="end">{{ money(totalEfectivo) }}</ion-note>
      </ion-item>

      <ion-item>
        <ion-label>Total cheque</ion-label>
        <ion-note slot="end">{{ money(totalCheque) }}</ion-note>
      </ion-item>

      <ion-item>
        <ion-label><b>Total general</b></ion-label>
        <ion-note slot="end"><b>{{ money(totalGeneral) }}</b></ion-note>
      </ion-item>
    </ion-list>

    <ion-item class="ion-margin-top">
      <ion-label position="stacked">Contraseña (operador de corte)</ion-label>
      <ion-input
        type="password"
        [(ngModel)]="pass"
        autocomplete="off"
        placeholder="Escribe la contraseña"
      ></ion-input>
    </ion-item>

    <div class="ion-margin-top">
      <ion-button expand="block" (click)="aplicar()" [disabled]="!pass?.trim()">
        Aplicar corte
      </ion-button>
      <ion-button expand="block" fill="outline" (click)="cancelar()">
        Cancelar
      </ion-button>
    </div>
  </ion-content>
  `
})
export class CorteModalComponent {
  @Input() fecha = '';
  @Input() registros = 0;
  @Input() totalEfectivo = 0;
  @Input() totalCheque = 0;
  @Input() totalGeneral = 0;

  pass = '';

  constructor(private modalCtrl: ModalController) {}

  money(n: number) {
    return '$' + Number(n || 0).toFixed(2);
  }

  cancelar() {
    this.modalCtrl.dismiss(null, 'cancel');
  }

  aplicar() {
    const pass = String(this.pass || '').trim();
    if (!pass) return;
    this.modalCtrl.dismiss({ pass }, 'ok');
  }
}