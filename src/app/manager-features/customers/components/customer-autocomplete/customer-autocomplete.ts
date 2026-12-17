import {
  ChangeDetectionStrategy,
  Component,
  computed,
  forwardRef,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { Subject, of } from 'rxjs';
import { catchError, debounceTime, switchMap, tap } from 'rxjs/operators';
import { CustomerResponse } from '../../models/customer.model';
import { CustomerService } from '../../services/customer.service';

@Component({
  selector: 'app-customer-autocomplete',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => CustomerAutocomplete),
      multi: true,
    },
  ],
  template: `
    <div class="relative">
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
          (focus)="onFocus()"
          (blur)="onBlur()"
          (keydown)="onKeydown($event)"
          class="w-full rounded-lg border px-2.5 py-1.5 text-sm text-gray-800 outline-none transition focus:border-gray-400 focus:ring-2 focus:ring-gray-100 disabled:opacity-60"
          [class.pr-8]="linked()"
          [class.border-red-300]="invalid()"
          [class.border-emerald-300]="linked() && !invalid()"
          [class.border-gray-200]="!linked() && !invalid()"
        />

        @if (linked()) {
          <span
            title="Cliente vinculado"
            class="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 h-2 w-2 rounded-full bg-emerald-500"
          ></span>
        }
      </div>

      @if (showList()) {
        <ul
          role="listbox"
          (mousedown)="$event.preventDefault()"
          class="absolute z-30 mt-1 max-h-64 w-full overflow-auto rounded-lg border border-gray-200 bg-white py-1 shadow-lg"
        >
          @if (isSearching()) {
            <li class="px-3 py-2 text-xs text-gray-400">Buscando clientes…</li>
          } @else {
            @for (c of results(); track c.id; let i = $index) {
              <li
                role="option"
                [attr.aria-selected]="i === activeIndex()"
                (click)="pick(c)"
                (mouseenter)="activeIndex.set(i)"
                class="cursor-pointer px-3 py-2 text-sm text-gray-700 transition"
                [class.bg-gray-100]="i === activeIndex()"
              >
                <div class="flex items-center justify-between gap-2">
                  <span class="truncate font-medium text-gray-900">{{ c.name }}</span>
                  @if (c.alias) {
                    <span class="shrink-0 rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-medium text-gray-600">
                      {{ c.alias }}
                    </span>
                  }
                </div>
                @if (c.dni || c.address) {
                  <div class="mt-0.5 flex items-center gap-2 truncate text-xs text-gray-400">
                    @if (c.dni) {
                      <span class="font-mono">DNI {{ c.dni }}</span>
                    }
                    @if (c.dni && c.address) {
                      <span>·</span>
                    }
                    @if (c.address) {
                      <span class="truncate">{{ c.address }}</span>
                    }
                  </div>
                }
              </li>
            } @empty {
              <li class="px-3 py-2 text-xs text-gray-400">
                Sin coincidencias. Puedes continuar con este nombre libre.
              </li>
            }
          }
        </ul>
      }
    </div>
  `,
})
export class CustomerAutocomplete implements ControlValueAccessor {
  placeholder = input('Buscar cliente o escribir nombre…');
  invalid = input(false);
  linked = input(false);
  maxResults = input(8);

  customerSelected = output<CustomerResponse>();
  customerCleared = output<void>();
  textChange = output<string>();
  enterPressed = output<void>();

  value = signal('');
  open = signal(false);
  disabled = signal(false);
  isSearching = signal(false);
  activeIndex = signal(-1);
  results = signal<CustomerResponse[]>([]);

  showList = computed(() => this.open() && !this.disabled());

  private search$ = new Subject<string>();
  private customerService = inject(CustomerService);
  private onChange: (v: string) => void = () => {};
  private onTouched: () => void = () => {};

  constructor() {
    this.search$
      .pipe(
        debounceTime(180),
        tap(() => this.isSearching.set(true)),
        switchMap((term) =>
          this.customerService
            .search(term, this.maxResults())
            .pipe(catchError(() => of([] as CustomerResponse[])))
        ),
        takeUntilDestroyed()
      )
      .subscribe((list) => {
        this.results.set(list);
        this.isSearching.set(false);
        this.activeIndex.set(-1);
      });
  }

  writeValue(v: string | null): void {
    this.value.set(v ?? '');
  }
  registerOnChange(fn: (v: string) => void): void {
    this.onChange = fn;
  }
  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }
  setDisabledState(isDisabled: boolean): void {
    this.disabled.set(isDisabled);
  }

  onFocus(): void {
    this.open.set(true);
    this.search$.next(this.value());
  }

  onInput(e: Event): void {
    const v = (e.target as HTMLInputElement).value;
    this.value.set(v);
    this.onChange(v);
    this.textChange.emit(v);
    this.customerCleared.emit();
    this.open.set(true);
    this.search$.next(v);
  }

  pick(c: CustomerResponse): void {
    this.value.set(c.name);
    this.onChange(c.name);
    this.textChange.emit(c.name);
    this.customerSelected.emit(c);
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
        this.activeIndex.update((i) => Math.min(i + 1, list.length - 1));
        break;
      case 'ArrowUp':
        e.preventDefault();
        this.activeIndex.update((i) => Math.max(i - 1, -1));
        break;
      case 'Enter':
        if (this.showList() && this.activeIndex() >= 0 && list[this.activeIndex()]) {
          e.preventDefault();
          this.pick(list[this.activeIndex()]);
        } else {
          this.open.set(false);
          this.enterPressed.emit();
        }
        break;
      case 'Escape':
        this.open.set(false);
        break;
    }
  }
}
