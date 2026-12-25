import { AfterViewInit, Component, ElementRef, ViewChild, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { ActivatedRoute, Router } from '@angular/router';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { environment } from '../../../../../environments/environment';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './login.html',
  styleUrl: './login.scss',
})
export class Login implements AfterViewInit {
  // Signals para el estado
  username = signal('');
  password = signal('');
  isLoading = signal(false);
  errorMessage = signal('');
  showError = signal(false);
  readonly googleEnabled = Boolean(environment.googleClientId);
  @ViewChild('googleButton') googleButton?: ElementRef<HTMLDivElement>;

  constructor(
    private http: HttpClient,
    private router: Router,
    private route: ActivatedRoute,
  ) {}

  ngAfterViewInit(): void {
    if (!environment.googleClientId) return;
    const initialize = () => {
      const googleApi = (window as any).google?.accounts?.id;
      if (!googleApi || !this.googleButton) return;
      googleApi.initialize({
        client_id: environment.googleClientId,
        callback: (response: { credential: string }) => this.loginWithGoogle(response.credential),
        auto_select: true,
      });
      googleApi.renderButton(this.googleButton.nativeElement, {
        theme: 'outline',
        size: 'large',
        width: 320,
        text: 'signin_with',
        shape: 'rectangular',
      });
      // Google can silently restore the last account when its browser session is still active.
      googleApi.prompt();
    };

    if ((window as any).google?.accounts?.id) {
      initialize();
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = initialize;
    script.onerror = () => this.showErrorMessage('No se pudo cargar el acceso con Google.');
    document.head.appendChild(script);
  }

  login() {
    // Limpiar errores previos
    this.errorMessage.set('');
    this.showError.set(false);

    // Validar campos
    if (!this.username() || !this.password()) {
      this.showErrorMessage('Por favor completa todos los campos');
      return;
    }

    // Activar loading
    this.isLoading.set(true);

    // Hacer request
    this.http.post(environment.apiOAuth2Server + '/api/auth/login', {
      username: this.username(),
      password: this.password()
    }).subscribe({
      next: (response: any) => {
        // Login exitoso
        localStorage.setItem('user', JSON.stringify(response));
        
        // Redirigir a home
        this.navigateAfterLogin();
      },  
      error: (error) => {
        // Error de autenticación
        this.isLoading.set(false);
        
        const errorMsg = error.error?.message || 'Credenciales inválidas. Por favor intenta nuevamente.';
        this.showErrorMessage(errorMsg);
      }
    });
  }

  private loginWithGoogle(credential: string): void {
    this.errorMessage.set('');
    this.showError.set(false);
    this.isLoading.set(true);
    this.http.post(`${environment.apiOAuth2Server}/api/auth/google`, { credential }).subscribe({
      next: response => {
        localStorage.setItem('user', JSON.stringify(response));
        this.navigateAfterLogin();
      },
      error: err => {
        this.isLoading.set(false);
        this.showErrorMessage(err.error?.message || 'No se pudo iniciar sesión con Google.');
      },
    });
  }

  private navigateAfterLogin(): void {
    const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl');
    if (returnUrl?.startsWith('/') && !returnUrl.startsWith('//')) {
      void this.router.navigateByUrl(returnUrl);
      return;
    }
    void this.router.navigate(['/manager/products']);
  }

  private showErrorMessage(message: string) {
    this.errorMessage.set(message);
    this.showError.set(true);
    
    // Ocultar error después de 5 segundos
    setTimeout(() => {
      this.showError.set(false);
    }, 5000);
  }

  // Método para actualizar username
  updateUsername(value: string) {
    this.username.set(value);
  }

  // Método para actualizar password
  updatePassword(value: string) {
    this.password.set(value);
  }
}
