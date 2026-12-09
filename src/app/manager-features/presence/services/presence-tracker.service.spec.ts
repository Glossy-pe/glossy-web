import { TestBed } from '@angular/core/testing';

import { PresenceTrackerService } from './presence-tracker.service';

describe('PresenceTrackerService', () => {
  let service: PresenceTrackerService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(PresenceTrackerService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
