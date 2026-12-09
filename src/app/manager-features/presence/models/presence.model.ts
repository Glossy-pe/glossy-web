export interface PresenceLive {
  ts: string;
  total: number;
  byPath: Record<string, number>;
}

export interface PresenceHistoryPoint {
  bucket: string;
  peak: number;
  avg: number;
}

export interface PresenceTopPage {
  path: string;
  avgUsers: number;
  peakUsers: number;
}