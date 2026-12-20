import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { NavBar } from './components/nav-bar/nav-bar';
import { GuestFooter } from './components/guest-footer/guest-footer';
import { CookieConsent } from './components/cookie-consent/cookie-consent';

@Component({
  selector: 'app-guest-layout',
  standalone: true,
  imports: [RouterOutlet, NavBar, GuestFooter, CookieConsent],
  templateUrl: './guest-layout.html',
  styleUrl: './guest-layout.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GuestLayout {}
