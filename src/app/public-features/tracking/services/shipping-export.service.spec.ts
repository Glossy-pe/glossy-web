import { TestBed } from '@angular/core/testing';

import { ShippingExportService } from './shipping-export.service';

describe('ShippingExportService', () => {
  let service: ShippingExportService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(ShippingExportService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
