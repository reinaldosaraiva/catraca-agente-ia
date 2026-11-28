import { startGatewayWorker } from './tickets/worker.js';

export interface RunningJob {
  stop(): Promise<void>;
}

export interface BackgroundJob {
  name: string;
  start(): RunningJob;
}

export const backgroundJobs: BackgroundJob[] = [
  { name: 'gateway-worker', start: () => startGatewayWorker() },
];
