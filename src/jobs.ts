// ESQUELETO F01 - F03 acrescenta o worker do gateway; manter o nome do export.
export interface RunningJob {
  stop(): Promise<void>;
}

export interface BackgroundJob {
  name: string;
  start(): RunningJob;
}

export const backgroundJobs: BackgroundJob[] = [];
