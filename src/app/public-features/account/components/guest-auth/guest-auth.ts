import { AfterViewInit, Component, ElementRef, OnInit, ViewChild, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { GuestAuthService } from '../../services/guest-auth.service';
import { environment } from '../../../../../environments/environment';

@Component({
  selector: 'app-guest-auth',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './guest-auth.html',
})
export class GuestAuth implements OnInit, AfterViewInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly auth = inject(GuestAuthService);
  private readonly fb = inject(FormBuilder);

  readonly isRegister = signal(false);
  readonly isLoading = signal(false);
  readonly error = signal('');
  readonly googleEnabled = Boolean(environment.googleClientId);
  @ViewChild('googleButton') googleButton?: ElementRef<HTMLDivElement>;

  readonly form = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.maxLength(100)]],
    email: ['', [Validators.required, Validators.email]],
    phone: [''],
    dni: [''],
    address: [''],
    password: ['', [Validators.required, Validators.minLength(8)]],
    confirmPassword: [''],
  });

  ngOnInit(): void {
    this.isRegister.set(this.route.snapshot.data['mode'] === 'register');
    if (this.isRegister()) {
      this.form.controls.name.addValidators(Validators.required);
    } else {
      this.form.controls.name.clearValidators();
      this.form.controls.name.updateValueAndValidity();
      this.form.controls.password.setValidators(Validators.required);
      this.form.controls.password.updateValueAndValidity();
    }
  }

  ngAfterViewInit(): void {
    if (!environment.googleClientId) return;
    const initialize = () => {
      const googleApi = (window as any).google?.accounts?.id;
      if (!googleApi || !this.googleButton) return;
      googleApi.initialize({
        client_id: environment.googleClientId,
        callback: (response: { credential: string }) => this.loginWithGoogle(response.credential),
      });
      googleApi.renderButton(this.googleButton.nativeElement, {
        theme: 'outline', size: 'large', width: 320, text: 'continue_with', shape: 'rectangular',
      });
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
    script.onerror = () => this.error.set('No se pudo cargar el acceso con Google.');
    document.head.appendChild(script);
  }

  private loginWithGoogle(credential: string): void {
    this.error.set('');
    this.isLoading.set(true);
    this.auth.loginWithGoogle(credential).subscribe({
      next: session => {
        this.auth.acceptSession(session);
        this.router.navigate(['/guest/profile']);
      },
      error: err => {
        this.isLoading.set(false);
        this.error.set(err.error?.message || 'No se pudo crear o iniciar la cuenta con Google.');
      },
    });
  }

  submit(): void {
    this.error.set('');
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const values = this.form.getRawValue();
    if (this.isRegister() && values.password !== values.confirmPassword) {
      this.error.set('Las contraseñas no coinciden.');
      return;
    }

    this.isLoading.set(true);
    const request = this.isRegister()
      ? this.auth.register({
          name: values.name,
          email: values.email,
          password: values.password,
          phone: values.phone,
          dni: values.dni,
          address: values.address,
        })
      : this.auth.login(values.email, values.password);

    request.subscribe({
      next: session => {
        this.auth.acceptSession(session);
        const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl') || '/guest/profile';
        this.router.navigateByUrl(returnUrl.startsWith('/guest/') ? returnUrl : '/guest/profile');
      },
      error: err => {
        this.isLoading.set(false);
        this.error.set(err.error?.message || 'No se pudo completar el acceso. Revisa los datos e intenta nuevamente.');
      },
    });
  }
}
