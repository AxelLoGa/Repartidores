import { Component } from '@angular/core';
import { CommonModule, NgIf } from '@angular/common';
import { FormsModule } from '@angular/forms';
import {
  IonContent,
  IonItem, IonInput, IonButton, IonIcon, IonSpinner } from '@ionic/angular/standalone';
import { Router } from '@angular/router';
import { ApiService } from 'src/app/services/api.service';
import { AuthService } from 'src/app/services/auth.service';

@Component({
  standalone: true,
  selector: 'app-login',
  templateUrl: './login.page.html',
  styleUrls: ['./login.page.scss'],
  imports: [ 
    CommonModule, FormsModule,
    IonContent, 
    IonItem, IonInput, IonButton, IonIcon, IonSpinner,NgIf
  ]
})
export class LoginPage {
  usuario = '';
  password = '';
  loading = false;
  error = '';
  showPwd = false;

  year = new Date().getFullYear();

  constructor(
    private api: ApiService,
    private auth: AuthService,
    private router: Router
  ) {}

  /** Realiza el login contra la API */
  login() {
    if (!this.usuario || !this.password || this.loading) return;

    this.error = '';
    this.loading = true;

    this.api.login(this.usuario, this.password).subscribe({
      next: (r) => {
        this.auth.setToken(r.token, r.repId, r.nombre);
        this.router.navigateByUrl('/capturar');
      },
      error: (e) => {
        this.error = e?.error?.error || 'Error de login';
      }
    }).add(() => {
      this.loading = false;
    });
  }
  appVersion = '1.3.2';
}
