import { ComponentFixture, TestBed } from '@angular/core/testing';

import { PresenceDashboard } from './presence-dashboard';

describe('PresenceDashboard', () => {
  let component: PresenceDashboard;
  let fixture: ComponentFixture<PresenceDashboard>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PresenceDashboard]
    })
    .compileComponents();

    fixture = TestBed.createComponent(PresenceDashboard);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
