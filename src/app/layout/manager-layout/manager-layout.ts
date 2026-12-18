import { Component } from '@angular/core';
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
  constructor(readonly authService: AuthService) {}

}
