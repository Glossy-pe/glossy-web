import { ComponentFixture, TestBed } from '@angular/core/testing';

import { LipstickTryOnComponent } from './lipstick-try-on.component';

describe('LipstickTryOnComponent', () => {
  let component: LipstickTryOnComponent;
  let fixture: ComponentFixture<LipstickTryOnComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LipstickTryOnComponent]
    })
    .compileComponents();

    fixture = TestBed.createComponent(LipstickTryOnComponent);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
