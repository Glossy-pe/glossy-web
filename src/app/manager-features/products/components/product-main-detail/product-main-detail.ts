import { ChangeDetectionStrategy, Component, Input, signal, computed, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ProductResponse } from '../../models/product-response.model';
import { ProductRequest } from '../../models/product-request.model';
import { ProductService } from '../../services/product.service';
import { CategoryService } from '../../../category/services/category.service';
import { CategoryResponse } from '../../../category/models/category-response.model';
import { BrandService } from '../../../brands/services/brand.service';
import { BrandResponse } from '../../../brands/models/brand.model';
import { ProductFacetGroup } from '../../../../public-features/products/models/product-facet.model';
import { ProductFacetService } from '../../../../public-features/products/services/product-facet.service';

@Component({
  selector: 'app-product-main-detail',
  imports: [CommonModule, ReactiveFormsModule, RouterLink],
  templateUrl: './product-main-detail.html',
  styleUrl: './product-main-detail.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProductMainDetail implements OnInit {
  @Input({ required: true }) productId!: number;
  @Input() initialProduct?: ProductResponse;

  product = signal<ProductResponse | null>(null);
  categories = signal<CategoryResponse[]>([]);   // 👈
  brands = signal<BrandResponse[]>([]);
  editMode = signal(false);
  saving = signal(false);
  facetGroups = signal<ProductFacetGroup[]>([]);
  selectedFacetIds = signal<number[]>([]);
  facetDrafts = signal<Record<string, string>>({});
  newGroupName = signal('');
  facetSaving = signal(false);
  facetMessage = signal('');

  selectedFacetLabels = computed(() => {
    const selected = new Set(this.selectedFacetIds());
    return this.facetGroups().flatMap(group =>
      group.values
        .filter(value => selected.has(value.id))
        .map(value => ({ id: value.id, groupName: group.name, name: value.name })),
    );
  });

  form!: FormGroup;

  constructor(
    private productService: ProductService,
    private categoryService: CategoryService,   // 👈
    private brandService: BrandService,
    private fb: FormBuilder,
    private facetService: ProductFacetService,
  ) {}

  ngOnInit(): void {
    if (this.initialProduct) {
      this.product.set(this.initialProduct);
    } else {
      this.loadProduct();
    }
    this.loadCategories();
    this.loadBrands();
    this.loadFacets();
  }

  loadFacets(): void {
    this.facetService.getManagerGroups().subscribe(groups => this.facetGroups.set(groups));
    this.facetService.getProductFacetIds(this.productId).subscribe(ids => this.selectedFacetIds.set(ids));
  }

  loadProduct(): void {
    this.productService.getById(this.productId).subscribe(res => {
      this.product.set(res);
    });
  }

  loadCategories(): void {   // 👈
    this.categoryService.getAll().subscribe(res => {
      this.categories.set(res);
    });
  }

  loadBrands(): void {
    this.brandService.getAll().subscribe(res => {
      this.brands.set(res);
    });
  }

  enterEdit(prod: ProductResponse): void {
    this.form = this.fb.group({
      name:            [prod.name,            Validators.required],
      description:     [prod.description],
      fullDescription: [prod.fullDescription],
      label:           [prod.label],
      categoryId:      [prod.categoryId,      [Validators.required, Validators.min(1)]],
      brandId:         [prod.brandId ?? null],
      active:          [prod.active],
    });
    this.editMode.set(true);
  }

  cancelEdit(): void {
    this.editMode.set(false);
  }

  saveEdit(): void {
    if (this.form.invalid) return;

    const request: ProductRequest = this.form.getRawValue();
    this.saving.set(true);

    this.productService.update(this.productId, request).subscribe({
      next: res => {
        this.product.set(res);
        this.editMode.set(false);
        this.saving.set(false);
      },
      error: () => {
        this.saving.set(false);
      }
    });
  }

  // 👈 helper para mostrar el nombre de la categoría en modo lectura
  getCategoryName(categoryId: number): string {
    return this.categories().find(c => c.id === categoryId)?.name ?? '—';
  }

  getBrandName(brandId: number | null | undefined): string {
    if (!brandId) return 'Genérica';
    return this.brands().find(b => b.id === brandId)?.name ?? 'Genérica';
  }

  toggleFacet(id: number): void {
    this.selectedFacetIds.update(ids => ids.includes(id) ? ids.filter(value => value !== id) : [...ids, id]);
  }

  setFacetDraft(slug: string, value: string): void {
    this.facetDrafts.update(drafts => ({ ...drafts, [slug]: value }));
  }

  createFacetGroup(): void {
    const name = this.newGroupName().trim();
    if (!name) return;
    this.facetSaving.set(true);
    this.facetMessage.set('');
    this.facetService.createGroup(name).subscribe({
      next: () => {
        this.newGroupName.set('');
        this.facetService.getManagerGroups().subscribe(groups => {
          this.facetGroups.set(groups);
          this.facetSaving.set(false);
          this.facetMessage.set(`Grupo "${name}" listo. Ahora añade sus etiquetas.`);
        });
      },
      error: err => {
        this.facetSaving.set(false);
        this.facetMessage.set(err?.error?.message ?? 'No se pudo crear el grupo.');
      },
    });
  }

  deleteFacetGroup(groupId: number, groupName: string): void {
    if (!confirm(`¿Eliminar el grupo "${groupName}" y sus etiquetas de todos los productos?`)) return;
    this.facetSaving.set(true);
    this.facetMessage.set('');
    this.facetService.deleteGroup(groupId).subscribe({
      next: () => {
        this.facetService.getManagerGroups().subscribe(groups => {
          this.facetGroups.set(groups);
          const validIds = new Set(groups.flatMap(g => g.values.map(v => v.id)));
          this.selectedFacetIds.update(ids => ids.filter(id => validIds.has(id)));
          this.facetSaving.set(false);
          this.facetMessage.set(`Grupo "${groupName}" eliminado.`);
        });
      },
      error: err => {
        this.facetSaving.set(false);
        this.facetMessage.set(err?.error?.message ?? 'No se pudo eliminar el grupo.');
      },
    });
  }

  addFacetValue(slug: string): void {
    const name = this.facetDrafts()[slug]?.trim();
    if (!name) return;
    this.facetMessage.set('');
    this.facetService.addValue(slug, name).subscribe({
      next: id => {
        this.facetDrafts.update(drafts => ({ ...drafts, [slug]: '' }));
        this.facetSaving.set(true);
        this.facetService.getManagerGroups().subscribe(groups => {
          this.facetGroups.set(groups);
          this.selectedFacetIds.update(ids => ids.includes(id) ? ids : [...ids, id]);
          this.facetSaving.set(false);
        });
      },
      error: err => this.facetMessage.set(err?.error?.message ?? 'No se pudo crear la opción.'),
    });
  }

  deleteFacetValue(valueId: number, valueName: string): void {
    if (!confirm(`¿Eliminar la etiqueta "${valueName}" del catálogo?`)) return;
    this.facetSaving.set(true);
    this.facetMessage.set('');
    this.facetService.deleteValue(valueId).subscribe({
      next: () => {
        this.selectedFacetIds.update(ids => ids.filter(id => id !== valueId));
        this.facetService.getManagerGroups().subscribe(groups => {
          this.facetGroups.set(groups);
          this.facetSaving.set(false);
          this.facetMessage.set(`Etiqueta "${valueName}" eliminada.`);
        });
      },
      error: err => {
        this.facetSaving.set(false);
        this.facetMessage.set(err?.error?.message ?? 'No se pudo eliminar la etiqueta.');
      },
    });
  }

  saveFacets(): void {
    this.facetSaving.set(true);
    this.facetMessage.set('');
    this.facetService.saveProductFacets(this.productId, this.selectedFacetIds()).subscribe({
      next: () => {
        this.facetService.getManagerGroups().subscribe(groups => {
          this.facetGroups.set(groups);
          this.facetSaving.set(false);
          this.facetMessage.set('Etiquetas guardadas.');
        });
      },
      error: err => { this.facetSaving.set(false); this.facetMessage.set(err?.error?.message ?? 'No se pudieron guardar las etiquetas.'); },
    });
  }
}
