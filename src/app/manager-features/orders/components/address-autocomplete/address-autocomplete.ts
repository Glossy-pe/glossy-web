import {
  ChangeDetectionStrategy,
  Component,
  computed,
  forwardRef,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { AgencyOption, AgencyService, normalize } from '../../../../public-features/tracking/services/agency.service';

@Component({
  selector: 'app-address-autocomplete',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => AddressAutocomplete),
      multi: true,
    },
  ],
  template: `
    <div class="relative">
      <input
        type="text"
        autocomplete="off"
        role="combobox"
        [attr.aria-expanded]="showList()"
        [placeholder]="placeholder()"
        [value]="value()"
        [disabled]="disabled()"
        (input)="onInput($event)"
        (focus)="open.set(true)"
        (blur)="onBlur()"
        (keydown)="onKeydown($event)"
        class="w-full rounded-lg border px-2.5 py-1.5 text-sm text-gray-800 outline-none transition focus:border-gray-400 focus:ring-2 focus:ring-gray-100 disabled:opacity-60"
        [class.border-red-300]="invalid()"
        [class.border-gray-200]="!invalid()"
      />

      @if (showList()) {
        <!-- mousedown.preventDefault evita que el input pierda foco al hacer clic en una opción -->
        <ul
          role="listbox"
          (mousedown)="$event.preventDefault()"
          class="absolute z-20 mt-1 max-h-60 w-full overflow-auto rounded-lg border border-gray-200 bg-white py-1 shadow-lg"
        >
          @for (o of results(); track o.id; let i = $index) {
            <li
              role="option"
              [attr.aria-selected]="i === activeIndex()"
              (click)="pick(o)"
              (mouseenter)="activeIndex.set(i)"
              class="cursor-pointer px-2.5 py-1.5 text-sm text-gray-700"
              [class.bg-gray-100]="i === activeIndex()"
            >
              <div class="truncate font-medium text-gray-800">{{ o.label }}</div>
              @if (o.address) {
                <div class="truncate text-[11px] text-gray-400">{{ o.address }}</div>
              }
            </li>
          } @empty {
            <li class="px-2.5 py-1.5 text-xs text-gray-400">
              Sin coincidencias. Se guardará tal como lo escribes.
            </li>
          }
        </ul>
      }
    </div>
  `,
})
export class AddressAutocomplete implements ControlValueAccessor {
  placeholder = input('Departamento / provincia / distrito…');
  invalid = input(false);
  maxResults = input(8);

  value = signal('');
  open = signal(false);
  disabled = signal(false);
  activeIndex = signal(-1);
  private options = signal<AgencyOption[]>([]);

  results = computed(() => {
    const tokens = normalize(this.value()).split(/\s+/).filter(Boolean);
    if (this.value().trim().length < 2) return [];
    return this.options()
      .filter(o => tokens.every(t => o.search.includes(t)))
      .slice(0, this.maxResults());
  });

  showList = computed(
    () => this.open() && !this.disabled() && this.value().trim().length >= 2
  );

  private onChange: (v: string) => void = () => {};
  private onTouched: () => void = () => {};

  constructor() {
    inject(AgencyService)
      .load()
      .pipe(takeUntilDestroyed())
      .subscribe(opts => this.options.set(opts));
  }

  // ── ControlValueAccessor ──
  writeValue(v: string | null): void { this.value.set(v ?? ''); }
  registerOnChange(fn: (v: string) => void): void { this.onChange = fn; }
  registerOnTouched(fn: () => void): void { this.onTouched = fn; }
  setDisabledState(isDisabled: boolean): void { this.disabled.set(isDisabled); }

  // ── Eventos ──
  onInput(e: Event): void {
    const v = (e.target as HTMLInputElement).value;
    this.value.set(v);
    this.onChange(v);          // el form siempre recibe lo escrito (texto libre permitido)
    this.open.set(true);
    this.activeIndex.set(-1);
  }

  pick(o: AgencyOption): void {
    this.value.set(o.label);
    this.onChange(o.label);
    this.open.set(false);
    this.activeIndex.set(-1);
  }

  onBlur(): void {
    this.onTouched();
    this.open.set(false);
  }

  onKeydown(e: KeyboardEvent): void {
    const list = this.results();
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        this.open.set(true);
        this.activeIndex.update(i => Math.min(i + 1, list.length - 1));
        break;
      case 'ArrowUp':
        e.preventDefault();
        this.activeIndex.update(i => Math.max(i - 1, -1));
        break;
      case 'Enter':
        if (this.showList() && this.activeIndex() >= 0) {
          e.preventDefault();
          this.pick(list[this.activeIndex()]);
        }
        break;
      case 'Escape':
        this.open.set(false);
        break;
    }
  }
}