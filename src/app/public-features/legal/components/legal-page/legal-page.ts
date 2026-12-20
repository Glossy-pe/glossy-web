import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';

export type LegalPageKey = 'terminos' | 'privacidad' | 'cookies' | 'devoluciones' | 'contacto';

interface LegalSection {
  heading: string;
  body: string[];
}

interface LegalContent {
  eyebrow: string;
  title: string;
  updated: string;
  sections: LegalSection[];
}

const CONTENT: Record<LegalPageKey, LegalContent> = {
  terminos: {
    eyebrow: 'Información legal',
    title: 'Términos y condiciones',
    updated: 'Actualizado 2026',
    sections: [
      {
        heading: '1. Pedidos y cotizaciones',
        body: [
          'Al pulsar "Ir a pagar" en el carrito se genera una cotización sin descuento de stock hasta confirmar el pago y disponibilidad con nuestro equipo por WhatsApp.',
          'Los precios mostrados están expresados en soles peruanos (S/) y pueden actualizarse sin previo aviso antes de la confirmación del pedido.',
        ],
      },
      {
        heading: '2. Promociones y packs',
        body: [
          'Las promociones por pack o fila de tonos están sujetas a disponibilidad de stock de todos los tonos incluidos al momento de la confirmación.',
        ],
      },
      {
        heading: '3. Envíos',
        body: [
          'Realizamos envíos a Lima y provincias mediante agencias como Shalom u operadores coordinados. Los plazos de entrega dependen del destino y de la agencia seleccionada.',
        ],
      },
    ],
  },
  privacidad: {
    eyebrow: 'Protección de datos',
    title: 'Política de privacidad',
    updated: 'Actualizado 2026',
    sections: [
      {
        heading: '1. Datos que recopilamos',
        body: [
          'Recopilamos únicamente los datos necesarios para gestionar tu cuenta, tus reseñas y la coordinación de tus pedidos (nombre, correo, teléfono, DNI y dirección o agencia de entrega).',
        ],
      },
      {
        heading: '2. Uso de la información',
        body: [
          'Tus datos se utilizan exclusivamente para procesar pedidos, enviarte actualizaciones de entrega y mejorar tu experiencia en la tienda. No vendemos ni cedemos tu información a terceros con fines publicitarios.',
        ],
      },
      {
        heading: '3. Derechos del usuario',
        body: [
          'Puedes solicitar la actualización o eliminación de tus datos en cualquier momento escribiéndonos a través de nuestra página de contacto o por WhatsApp.',
        ],
      },
    ],
  },
  cookies: {
    eyebrow: 'Transparencia',
    title: 'Política de cookies',
    updated: 'Actualizado 2026',
    sections: [
      {
        heading: '¿Para qué sirven las cookies?',
        body: [
          'Las cookies y el almacenamiento local del navegador son pequeños archivos que nos permiten recordar tu carrito de compras, mantener tu sesión iniciada y guardar tus preferencias (como el modo oscuro).',
        ],
      },
      {
        heading: 'Tipos de cookies que usamos',
        body: [
          'Esenciales: necesarias para que funcione el carrito, el inicio de sesión y la navegación.',
          'Preferencias: recuerdan tu elección de tema claro/oscuro y consentimiento de cookies.',
        ],
      },
      {
        heading: 'Cómo gestionarlas',
        body: [
          'Puedes borrar o bloquear las cookies en cualquier momento desde la configuración de tu navegador. Ten en cuenta que desactivar las esenciales puede impedir que se guarde tu carrito.',
        ],
      },
    ],
  },
  devoluciones: {
    eyebrow: 'Garantía y soporte',
    title: 'Cambios y devoluciones',
    updated: 'Actualizado 2026',
    sections: [
      {
        heading: '1. Productos cosméticos',
        body: [
          'Por razones de higiene y seguridad, solo aceptamos cambios o devoluciones en productos sellados, sin uso y en su empaque original, o cuando el producto haya llegado dañado o incorrecto.',
        ],
      },
      {
        heading: '2. Plazo para reportar incidencias',
        body: [
          'Si tu pedido llega con algún inconveniente, comunícate con nosotros dentro de las 48 horas posteriores a la recepción enviando fotos o video del empaque y el producto por WhatsApp.',
        ],
      },
    ],
  },
  contacto: {
    eyebrow: 'Estamos para ayudarte',
    title: 'Contáctanos',
    updated: 'Atención de lunes a sábado',
    sections: [
      {
        heading: 'Canales de atención',
        body: [
          'WhatsApp directo: +51 996 629 113 (pedidos, consultas de tonos, ventas al por mayor y seguimiento de envíos).',
          'Horario: Lunes a sábado de 9:00 a.m. a 8:00 p.m. (hora de Perú).',
        ],
      },
      {
        heading: 'Seguimiento de pedidos',
        body: [
          'Si ya realizaste una cotización o pedido, puedes escribirnos con tu código de orden para coordinar tu envío a Lima o provincias.',
        ],
      },
    ],
  },
};

@Component({
  selector: 'app-legal-page',
  standalone: true,
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <article class="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
      <a routerLink="/tienda"
        class="mb-6 inline-flex items-center gap-1.5 text-xs font-semibold text-gray-500 transition hover:text-[#FF8DA1] dark:text-gray-400">
        ← Volver a la tienda
      </a>

      <header class="mb-8 border-b border-[#F4E4E8] pb-5 dark:border-[#2C242B]">
        <p class="text-[11px] font-bold uppercase tracking-[0.2em] text-[#FF8DA1]">{{ page().eyebrow }}</p>
        <h1 class="mt-1.5 text-2xl font-black tracking-tight text-gray-900 dark:text-white sm:text-3xl">
          {{ page().title }}
        </h1>
        <p class="mt-1 text-xs text-gray-400">{{ page().updated }}</p>
      </header>

      <div class="space-y-6">
        @for (sec of page().sections; track sec.heading) {
          <section class="rounded-2xl border border-[#F4E4E8] bg-white p-5 dark:border-[#2C242B] dark:bg-[#1B161B]">
            <h2 class="text-sm font-bold text-gray-900 dark:text-white">{{ sec.heading }}</h2>
            <div class="mt-2 space-y-2 text-sm leading-relaxed text-gray-600 dark:text-gray-300">
              @for (p of sec.body; track p) {
                <p>{{ p }}</p>
              }
            </div>
          </section>
        }
      </div>

      @if (key() === 'contacto') {
        <div class="mt-6 flex flex-wrap gap-3">
          <a href="https://api.whatsapp.com/send?phone=51996629113&text=Hola%20Glossy!%20Tengo%20una%20consulta"
            target="_blank" rel="noopener noreferrer"
            class="inline-flex items-center gap-2 rounded-full bg-neutral-900 px-6 py-3 text-xs font-semibold text-white transition hover:bg-neutral-700 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200">
            Escribir por WhatsApp (+51 996 629 113)
          </a>
        </div>
      }
    </article>
  `,
})
export class LegalPage {
  private readonly route = inject(ActivatedRoute);
  readonly key = computed<LegalPageKey>(() => (this.route.snapshot.data['page'] as LegalPageKey) ?? 'terminos');
  readonly page = computed(() => CONTENT[this.key()]);
}
