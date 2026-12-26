import { ChangeDetectionStrategy, Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { finalize } from 'rxjs/operators';
import { CategoryService } from '../../services/category.service';
import { CategoryResponse } from '../../models/category-response.model';

@Component({
  selector: 'app-category-list',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './category-list.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CategoryList implements OnInit {
  categories = signal<CategoryResponse[]>([]);
  loading = signal(false);
  error = signal('');
  feedback = signal('');

  // Edición inline de nombre
  editingId = signal<number | null>(null);
  editName = signal('');
  savingId = signal<number | null>(null);
  uploadingId = signal<number | null>(null);

  // Modal nueva categoría
  showCreateModal = signal(false);
  newName = signal('');
  creating = signal(false);
  createError = signal('');

  constructor(private categoryService: CategoryService) {}

  ngOnInit(): void {
    this.loadCategories();
  }

  loadCategories(): void {
    this.loading.set(true);
    this.error.set('');
    this.categoryService
      .getAll(true)
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (list) => this.categories.set(list),
        error: () => this.error.set('No se pudieron cargar las categorías.'),
      });
  }

  startEdit(cat: CategoryResponse): void {
    this.editingId.set(cat.id);
    this.editName.set(cat.name);
    this.feedback.set('');
    this.error.set('');
  }

  cancelEdit(): void {
    this.editingId.set(null);
    this.editName.set('');
  }

  saveEdit(cat: CategoryResponse): void {
    const name = this.editName().trim();
    if (!name) return;
    this.savingId.set(cat.id);
    this.error.set('');
    this.categoryService
      .update(cat.id, name)
      .pipe(finalize(() => this.savingId.set(null)))
      .subscribe({
        next: (updated) => {
          this.categories.update((list) => list.map((c) => (c.id === updated.id ? updated : c)));
          this.editingId.set(null);
          this.feedback.set(`Categoría "${updated.name}" actualizada.`);
        },
        error: (err) => {
          this.error.set(err?.error?.message || 'No se pudo actualizar la categoría.');
        },
      });
  }

  onImageSelected(cat: CategoryResponse, event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;

    this.uploadingId.set(cat.id);
    this.error.set('');
    this.feedback.set('');
    this.categoryService
      .uploadImage(cat.id, file)
      .pipe(finalize(() => this.uploadingId.set(null)))
      .subscribe({
        next: (updated) => {
          this.categories.update((list) => list.map((c) => (c.id === updated.id ? updated : c)));
          this.feedback.set(`Imagen actualizada para "${updated.name}".`);
        },
        error: (err) => {
          this.error.set(err?.error?.message || 'No se pudo subir la imagen.');
        },
      });
  }

  removeImage(cat: CategoryResponse): void {
    this.uploadingId.set(cat.id);
    this.error.set('');
    this.feedback.set('');
    this.categoryService
      .removeImage(cat.id)
      .pipe(finalize(() => this.uploadingId.set(null)))
      .subscribe({
        next: (updated) => {
          this.categories.update((list) => list.map((c) => (c.id === updated.id ? updated : c)));
          this.feedback.set(`Imagen quitada de "${updated.name}".`);
        },
        error: (err) => {
          this.error.set(err?.error?.message || 'No se pudo quitar la imagen.');
        },
      });
  }

  openCreateModal(): void {
    this.newName.set('');
    this.createError.set('');
    this.showCreateModal.set(true);
  }

  closeCreateModal(): void {
    if (this.creating()) return;
    this.showCreateModal.set(false);
  }

  createCategory(): void {
    const name = this.newName().trim();
    if (!name) {
      this.createError.set('Ingresa el nombre de la categoría.');
      return;
    }
    this.creating.set(true);
    this.createError.set('');
    this.categoryService
      .create(name)
      .pipe(finalize(() => this.creating.set(false)))
      .subscribe({
        next: (created) => {
          this.categories.update((list) => [...list, created]);
          this.showCreateModal.set(false);
          this.feedback.set(`Categoría "${created.name}" creada.`);
        },
        error: (err) => {
          this.createError.set(err?.error?.message || 'No se pudo crear la categoría.');
        },
      });
  }
}
