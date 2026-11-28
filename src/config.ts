export interface AppConfig {
  port: number;
  databaseUrl: string;
  partnerApiKey: string;
  gatewayDelayScale: number;
}

export class ConfigError extends Error {
  override name = 'ConfigError';
}

const DEFAULT_PORT = 3000;
const DEFAULT_PARTNER_API_KEY = 'catraca-partner-key-2026';
const DEFAULT_GATEWAY_DELAY_SCALE = 1;
const MAX_PORT = 65535;

function readPort(raw: string | undefined): number {
  if (raw === undefined || raw === '') return DEFAULT_PORT;
  const port = Number(raw);
  if (!Number.isInteger(port) || port < 1 || port > MAX_PORT) {
    throw new ConfigError('PORT inválida');
  }
  return port;
}

function readDelayScale(raw: string | undefined): number {
  if (raw === undefined || raw === '') return DEFAULT_GATEWAY_DELAY_SCALE;
  const scale = Number(raw);
  if (!Number.isFinite(scale) || scale <= 0) {
    throw new ConfigError('GATEWAY_DELAY_SCALE precisa ser um número maior que 0');
  }
  return scale;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const databaseUrl = env.DATABASE_URL;
  if (!databaseUrl) throw new ConfigError('DATABASE_URL é obrigatória');
  return Object.freeze({
    port: readPort(env.PORT),
    databaseUrl,
    partnerApiKey: env.PARTNER_API_KEY || DEFAULT_PARTNER_API_KEY,
    gatewayDelayScale: readDelayScale(env.GATEWAY_DELAY_SCALE),
  });
}
