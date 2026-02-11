import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ModalController } from '@ionic/angular';

import {
  IonHeader, IonToolbar, IonTitle, IonButtons, IonButton,
  IonSearchbar, IonContent, IonList, IonItem, IonLabel, IonIcon
} from '@ionic/angular/standalone';

@Component({
  standalone: true,
  selector: 'app-picker-modal',
  templateUrl: './picker-modal.component.html',
  styleUrls: ['./picker-modal.component.scss'],
  imports: [
    CommonModule,
    FormsModule,
    IonHeader, IonToolbar, IonTitle, IonButtons, IonButton,
    IonSearchbar,
    IonContent, IonList, IonItem, IonLabel, IonIcon
  ],
})
export class PickerModalComponent {
  @Input() title = 'Selecciona';
  @Input() items: any[] = [];
  @Input() labelKey = 'NOMBRE';
  @Input() idKey = 'id';
  @Input() subKey?: string;
  @Input() subSuffix?: string;

  q = '';

  constructor(private modalCtrl: ModalController) { }

  dismiss() { this.modalCtrl.dismiss(null, 'cancel'); }
  select(item: any) { this.modalCtrl.dismiss(item, 'ok'); }

  filteredItems() {
    const s = this.q.trim().toLowerCase();
    if (!s) return this.items;
    return this.items.filter(x =>
      String(x?.[this.labelKey] ?? '').toLowerCase().includes(s)
    );
  }

  subText(it: any) {
    if (!this.subKey) return '';
    const v = it?.[this.subKey];
    if (v === null || v === undefined || v === '') return '';
    return this.subSuffix ? `${v} ${this.subSuffix}` : String(v);
  }

  trackById = (_: number, it: any) => it?.[this.idKey] ?? it;

  needsEntrega(it: any): boolean {
    return String(it?.NEEDS_ENTREGA ?? '0') === '1';
  }
}