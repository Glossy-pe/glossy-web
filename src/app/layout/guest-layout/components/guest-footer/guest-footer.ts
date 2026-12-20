import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-guest-footer',
  standalone: true,
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <footer class="border-t-2 border-dashed border-[#FFDDE4] bg-white text-gray-600">
      <div class="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div class="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-4">
          <div class="space-y-3">
            <a routerLink="/tienda" class="inline-block text-lg font-black italic tracking-tight text-gray-800">
              GLOSSY <span class="text-[#FF8DA1]">✧</span>
            </a>
            <p class="text-xs leading-relaxed text-gray-500">
              Maquillaje seleccionado de inspiración coreana, labiales, gloss y tintas con envíos a todo el Perú.
            </p>
            <a href="https://api.whatsapp.com/send?phone=51996629113" target="_blank" rel="noopener noreferrer"
              class="inline-flex items-center gap-1.5 border border-[#FFDDE4] bg-[#FFF4F7] px-3.5 py-1.5 text-[11px] font-bold text-[#FF8DA1] transition hover:border-[#FF8DA1] hover:bg-[#FF8DA1] hover:text-white">
              WhatsApp · +51 996 629 113
            </a>
          </div>

          <div>
            <h3 class="mb-3 text-[11px] font-black uppercase tracking-widest text-gray-800">Tienda</h3>
            <ul class="space-y-2 text-xs">
              <li><a routerLink="/tienda" class="transition hover:text-[#FF8DA1]">Catálogo</a></li>
              <li><a routerLink="/carrito" class="transition hover:text-[#FF8DA1]">Carrito</a></li>
              <li><a routerLink="/agencias" class="transition hover:text-[#FF8DA1]">Agencias de envío</a></li>
            </ul>
          </div>

          <div>
            <h3 class="mb-3 text-[11px] font-black uppercase tracking-widest text-gray-800">Información legal</h3>
            <ul class="space-y-2 text-xs">
              <li><a routerLink="/terminos" class="transition hover:text-[#FF8DA1]">Términos y condiciones</a></li>
              <li><a routerLink="/privacidad" class="transition hover:text-[#FF8DA1]">Política de privacidad</a></li>
              <li><a routerLink="/cookies" class="transition hover:text-[#FF8DA1]">Política de cookies</a></li>
              <li><a routerLink="/devoluciones" class="transition hover:text-[#FF8DA1]">Cambios y devoluciones</a></li>
            </ul>
          </div>

          <div>
            <h3 class="mb-3 text-[11px] font-black uppercase tracking-widest text-gray-800">Atención</h3>
            <ul class="space-y-2 text-xs">
              <li><a routerLink="/contacto" class="transition hover:text-[#FF8DA1]">Contáctanos</a></li>
              <li><a routerLink="/cuenta" class="transition hover:text-[#FF8DA1]">Mi cuenta</a></li>
            </ul>
            <p class="mt-3 text-[11px] text-gray-400">
              Lun – Sáb · 9:00 a.m. – 8:00 p.m. (Perú)
            </p>
          </div>
        </div>

        <div class="mt-8 flex flex-col items-center justify-between gap-2 border-t border-dashed border-[#FFDDE4] pt-5 text-[11px] text-gray-400 sm:flex-row">
          <p>© {{ year }} Glossy Perú. Todos los derechos reservados.</p>
          <p>Envíos a Lima y provincias · Shalom y agencias</p>
        </div>
      </div>
    </footer>
  `,
})
export class GuestFooter {
  readonly year = new Date().getFullYear();
}
