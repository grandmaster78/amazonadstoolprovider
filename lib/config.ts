// Environment variable configuration with validation
// Requirements: 10.1, 10.2, 10.3, 10.5

interface EnvConfig {
  // Required
  AMAZON_ADS_CLIENT_ID: string;
  AMAZON_ADS_CLIENT_SECRET: string;
  NEXT_PUBLIC_BASE_URL: string;
  AMAZON_ADS_MCP_ENDPOINT: string;
  AWS_ACCESS_KEY_ID: string;
  AWS_SECRET_ACCESS_KEY: string;
  AWS_REGION: string;
  SESSION_SECRET: string;

  // Optional
  DYNAMO_TABLE_NAME?: string;
}

const REQUIRED_ENV_VARS = [
  "AMAZON_ADS_CLIENT_ID",
  "AMAZON_ADS_CLIENT_SECRET",
  "NEXT_PUBLIC_BASE_URL",
  "AMAZON_ADS_MCP_ENDPOINT",
  "AWS_ACCESS_KEY_ID",
  "AWS_SECRET_ACCESS_KEY",
  "AWS_REGION",
  "SESSION_SECRET",
] as const;

export class ConfigValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ConfigValidationError";
  }
}

export function validateEnv(): EnvConfig {
  const missing: string[] = [];

  for (const key of REQUIRED_ENV_VARS) {
    if (!process.env[key]) {
      missing.push(key);
    }
  }

  if (missing.length > 0) {
    throw new ConfigValidationError(
      `Missing required environment variables: ${missing.join(", ")}`
    );
  }

  const sessionSecret = process.env.SESSION_SECRET!;
  if (sessionSecret.length < 32) {
    throw new ConfigValidationError(
      "SESSION_SECRET must be at least 32 characters long"
    );
  }

  return {
    AMAZON_ADS_CLIENT_ID: process.env.AMAZON_ADS_CLIENT_ID!,
    AMAZON_ADS_CLIENT_SECRET: process.env.AMAZON_ADS_CLIENT_SECRET!,
    NEXT_PUBLIC_BASE_URL: process.env.NEXT_PUBLIC_BASE_URL!,
    AMAZON_ADS_MCP_ENDPOINT: process.env.AMAZON_ADS_MCP_ENDPOINT!,
    AWS_ACCESS_KEY_ID: process.env.AWS_ACCESS_KEY_ID!,
    AWS_SECRET_ACCESS_KEY: process.env.AWS_SECRET_ACCESS_KEY!,
    AWS_REGION: process.env.AWS_REGION!,
    SESSION_SECRET: sessionSecret,
    DYNAMO_TABLE_NAME: process.env.DYNAMO_TABLE_NAME || undefined,
  };
}

// Lazy-loaded config singleton — only validates when first accessed
let _config: EnvConfig | null = null;

export function getConfig(): EnvConfig {
  if (!_config) {
    _config = validateEnv();
  }
  return _config;
}

// Derived values
export function getOAuthRedirectUri(): string {
  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || "";
  return `${baseUrl}/api/auth/amazon/callback`;
}
