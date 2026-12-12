import { TestBed } from '@angular/core/testing';

import { LipstickRendererService } from './lipstick-renderer.service';

describe('LipstickRendererService', () => {
  let service: LipstickRendererService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(LipstickRendererService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
