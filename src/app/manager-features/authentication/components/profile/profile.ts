import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { finalize } from 'rxjs';
import { AuthService, ManagerProfile } from '../../services/auth.service';

@Component({
  selector: 'app-manager-profile',
  standalone: true,
  imports: [ReactiveFormsModule],
  templateUrl: './profile.html',
})
export class Profile implements OnInit {
  private readonly authService = inject(AuthService);
  private readonly fb = inject(FormBuilder);

  isLoading = signal(true);
  isSavingProfile = signal(false);
  isChangingPassword = signal(false);
  error = signal('');
  profileSuccess = signal('');
  passwordSuccess = signal('');

  profileForm = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.maxLength(100)]],
    email: ['', [Validators.required, Validators.email, Validators.maxLength(150)]],
  });

  passwordForm = this.fb.nonNullable.group({
    currentPassword: [''],
    newPassword: ['', [Validators.required, Validators.minLength(8)]],
    confirmPassword: ['', Validators.required],
  });

  ngOnInit(): void {
    this.authService.getProfile().pipe(finalize(() => this.isLoading.set(false))).subscribe({
      next: profile => {
        this.profileForm.patchValue({ name: profile.name, email: profile.email });
        this.authService.setProfile(profile);
      },
      error: () => this.error.set('No se pudo cargar el perfil. Vuelve a iniciar sesión.'),
    });
  }

  saveProfile(): void {
    this.error.set('');
    this.profileSuccess.set('');
    if (this.profileForm.invalid) {
      this.profileForm.markAllAsTouched();
      return;
    }
    this.isSavingProfile.set(true);
    this.authService.updateProfile(this.profileForm.getRawValue())
      .pipe(finalize(() => this.isSavingProfile.set(false)))
      .subscribe({
        next: (profile: ManagerProfile) => {
          this.authService.setProfile(profile);
          this.profileForm.patchValue({ name: profile.name, email: profile.email });
          this.profileSuccess.set('Perfil actualizado.');
        },
        error: err => this.error.set(err.error?.message || 'No se pudo actualizar el perfil.'),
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
    this.authService.changePassword(values.currentPassword, values.newPassword)
      .pipe(finalize(() => this.isChangingPassword.set(false)))
      .subscribe({
        next: () => {
          this.passwordForm.reset();
          this.passwordSuccess.set('Contraseña actualizada.');
        },
        error: err => this.error.set(err.error?.message || 'No se pudo cambiar la contraseña.'),
      });
  }
}
