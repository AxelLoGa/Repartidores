// src/main.ts
import { bootstrapApplication } from '@angular/platform-browser';
import { provideRouter, withPreloading, PreloadAllModules } from '@angular/router';
import { importProvidersFrom } from '@angular/core';
import { IonicModule } from '@ionic/angular';
import { provideAnimations } from '@angular/platform-browser/animations';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideIonicAngular } from '@ionic/angular/standalone';
import { tokenInterceptor } from './app/interceptors/token.interceptor';
import { AppComponent } from './app/app.component';
import { routes } from './app/app-routing.module';
import { addIcons } from 'ionicons';
import {
  trashOutline,
  eyeOutline,
  eyeOffOutline,
  receiptOutline,
  logOutOutline,
  informationCircleOutline,
  cubeOutline,
  listOutline,
  refreshOutline,
  chevronForwardOutline,
  documentTextOutline,
  cashOutline,
  carOutline,
  personOutline,
  lockClosedOutline,
  searchOutline,
  cardOutline,
  calendarOutline,
} from 'ionicons/icons';

addIcons({
  'trash-outline': trashOutline,
  'eye-outline': eyeOutline,
  'eye-off-outline': eyeOffOutline,
  'receipt-outline': receiptOutline,
  'log-out-outline': logOutOutline,
  'information-circle-outline':   informationCircleOutline,
  'cube-outline': cubeOutline,
  'list-outline': listOutline,
  'refresh-outline': refreshOutline,
  'chevron-forward-outline' : chevronForwardOutline,
  'document-text-outline' : documentTextOutline,
  'cash-outline': cashOutline,
  'car-outline': carOutline,
  'person-outline': personOutline,
  'lock-closed-outline': lockClosedOutline,
  'search-outline': searchOutline,
  'card-outline': cardOutline,
  'calendar-outline': calendarOutline,
});

bootstrapApplication(AppComponent, {
  providers: [
    provideRouter(routes, withPreloading(PreloadAllModules)),
    importProvidersFrom(IonicModule.forRoot()),
    provideAnimations(),
    provideHttpClient(),
    provideHttpClient(withInterceptors([tokenInterceptor])),
    provideIonicAngular(),
  ],
}).catch(err => console.error(err));
