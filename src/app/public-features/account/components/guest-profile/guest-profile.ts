import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { finalize } from 'rxjs';
import { GuestAuthService } from '../../services/guest-auth.service';

@Component({
  selector: 'app-guest-profile',
  standalone: true,
  imports: [ReactiveFormsModule],
  templateUrl: './guest-profile.html',
})
export class GuestProfilePage implements OnInit {
  readonly auth = inject(GuestAuthService);
  private readonly fb = inject(FormBuilder);

  readonly isLoading = signal(true);
  readonly isSaving = signal(false);
  readonly isChangingPassword = signal(false);
  readonly error = signal('');
  readonly success = signal('');
  readonly passwordSuccess = signal('');

  readonly profileForm = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.maxLength(100)]],
    email: ['', [Validators.required, Validators.email]],
    phone: [''],
    dni: [''],
    address: [''],
  });

  readonly passwordForm = this.fb.nonNullable.group({
    currentPassword: ['', Validators.required],
    newPassword: ['', [Validators.required, Validators.minLength(8)]],
    confirmPassword: ['', Validators.required],
  });

  ngOnInit(): void {
    this.auth.getProfile().pipe(finalize(() => this.isLoading.set(false))).subscribe({
      next: profile => {
        this.profileForm.patchValue(profile);
        this.auth.updateLocalProfile(profile);
      },
      error: () => this.error.set('No se pudo cargar tu perfil. Vuelve a iniciar sesión.'),
    });
  }

  saveProfile(): void {
    this.error.set('');
    this.success.set('');
    if (this.profileForm.invalid) {
      this.profileForm.markAllAsTouched();
      return;
    }
    this.isSaving.set(true);
    this.auth.updateProfile(this.profileForm.getRawValue())
      .pipe(finalize(() => this.isSaving.set(false)))
      .subscribe({
        next: profile => {
          this.auth.updateLocalProfile(profile);
          this.profileForm.patchValue(profile);
          this.success.set('Tus datos fueron actualizados.');
        },
        error: err => this.error.set(err.error?.message || 'No se pudieron guardar tus datos.'),
      });
  }

  changePassword(): void {
    this.error.set('');
    this.passwordSuccess.set('');
    const values = this.passwordForm.getRawValue();
    if (this.passwordForm.invalid || values.newPassword !== values.confirmPassword) {
      this.passwordForm.markAllAsTouched();
      if (values.newPassword !== values.confirmPassword) this.error.set('Las contraseñas nuevas no coinciden.');
      return;
    }
    this.isChangingPassword.set(true);
    this.auth.changePassword(values.currentPassword, values.newPassword)
      .pipe(finalize(() => this.isChangingPassword.set(false)))
      .subscribe({
        next: () => {
          this.passwordForm.reset();
          this.passwordSuccess.set('Tu contraseña fue actualizada.');
        },
        error: err => this.error.set(err.error?.message || 'No se pudo cambiar la contraseña.'),
      });
  }
}
