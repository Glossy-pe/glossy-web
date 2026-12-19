import { Component, signal } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from "@angular/router";
import { AuthService } from '../../manager-features/authentication/services/auth.service';

@Component({
  selector: 'app-manager-layout',
  standalone: true,
  imports: [RouterLink, RouterLinkActive, RouterOutlet],
  templateUrl: './manager-layout.html',
  styleUrls: ['./manager-layout.scss'],
})
export class ManagerLayout {
  openMenu = signal<'catalog' | 'sales' | 'customers' | null>(null);
  constructor(readonly authService: AuthService) {}

  toggleMenu(menu: 'catalog' | 'sales' | 'customers'): void {
    this.openMenu.update(current => current === menu ? null : menu);
  }

  closeMenu(): void { this.openMenu.set(null); }

}
