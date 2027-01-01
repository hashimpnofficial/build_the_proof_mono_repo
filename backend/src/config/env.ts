import { z } from 'zod';

const isConfiguredProductionValue = (value: string | undefined) => Boolean(value && !value.includes('localhost'));

// The built-in value is only a placeholder for development; production must set a real address.
const DEFAULT_CONTACT_EMAIL = 'contact@buildtheproof.dev';

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    WORKSPACE_ENABLED: z.enum(['true', 'false']).default('true').transform(v => v === 'true'),
    TRUST_PROXY: z.string().default('loopback'),
    BUILDER_APP_URL: z.string().url().default('http://localhost:5002'),
    COMPANY_APP_URL: z.string().url().default('http://localhost:5005'),
    SMTP_HOST: z.string().optional(),
    SMTP_PORT: z.coerce.number().int().positive().default(587),
    SMTP_SECURE: z.enum(['true','false']).default('false').transform(v => v === 'true'),
    SMTP_USER: z.string().optional(),
    SMTP_PASSWORD: z.string().optional(),
    SMTP_FROM: z.string().default('Build Proof <no-reply@localhost>'),
    CONTACT_EMAIL: z.string().email().default(DEFAULT_CONTACT_EMAIL),
    PORT: z.coerce.number().int().nonnegative().default(4000),

    DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),

    JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET must be at least 32 characters'),
    JWT_REFRESH_SECRET: z.string().min(32, 'JWT_REFRESH_SECRET must be at least 32 characters'),
    ACCESS_TOKEN_TTL: z.string().default('15m'),
    REFRESH_TOKEN_TTL: z.string().default('30d'),

    GOOGLE_CLIENT_ID: z.string().optional(),
    GOOGLE_CLIENT_SECRET: z.string().optional(),
    /** Encrypts two-factor secrets. Falls back to JWT_ACCESS_SECRET; set it so rotating JWT secrets cannot lock enrolled users out. */
    TWO_FACTOR_KEY: z.string().min(32, 'TWO_FACTOR_KEY must be at least 32 characters').optional(),
    GOOGLE_CALLBACK_URL: z.string().default('http://localhost:4000/api/v1/auth/google/callback'),

    /** GitHub OAuth App used to import a repository as a proof. Unset = the feature reports "not configured". */
    GITHUB_CLIENT_ID: z.string().optional().transform(value => value || undefined),
    GITHUB_CLIENT_SECRET: z.string().optional().transform(value => value || undefined),
    GITHUB_CALLBACK_URL: z.string().default('http://localhost:4000/api/v1/github/callback'),
    /** Encrypts stored GitHub tokens. Falls back to JWT_ACCESS_SECRET. */
    GITHUB_TOKEN_KEY: z.string().min(32, 'GITHUB_TOKEN_KEY must be at least 32 characters').optional(),
    /** Overridable so tests can point at a stub server. */
    GITHUB_API_URL: z.string().url().default('https://api.github.com'),
    GITHUB_OAUTH_URL: z.string().url().default('https://github.com'),

    STORAGE_DRIVER: z.enum(['s3', 'local']).default('local'),
    LOCAL_STORAGE_DIR: z.string().min(1).default('.storage'),
    S3_ENDPOINT: z.string().optional(),
    S3_REGION: z.string().optional(),
    S3_BUCKET: z.string().optional(),
    S3_ACCESS_KEY_ID: z.string().optional().transform(value => value || undefined),
    S3_SECRET_ACCESS_KEY: z.string().optional().transform(value => value || undefined),
    S3_SESSION_TOKEN: z.string().optional().transform(value => value || undefined),
    S3_FORCE_PATH_STYLE: z.enum(['true','false']).default('false').transform(v => v === 'true'),
    
    CLOUDINARY_CLOUD_NAME: z.string().optional(),
    CLOUDINARY_API_KEY: z.string().optional(),
    CLOUDINARY_API_SECRET: z.string().optional(),

    STORAGE_SIGNED_URL_TTL: z.coerce.number().int().positive().default(3600),
    STORAGE_PRIVATE_URL_TTL: z.coerce.number().int().positive().default(300),

    /** Makes page and card pictures (converter/). Without it, documents show as files and cards load the full images. */
    CONVERTER_URL: z.string().url().optional(),

    /** Takes pictures of linked websites (website-camera/). Without it, websites show as links. */
    WEBSITE_CAMERA_URL: z.string().url().optional(),

    CORS_ORIGINS: z
      .string()
      .default('')
      .transform((value) =>
        value
          .split(',')
          .map((origin) => origin.trim())
          .filter((origin) => origin.length > 0),
      ),

    COOKIE_DOMAIN: z.string().optional(),

    LOG_LEVEL: z.string().default('info'),

    SENTRY_DSN: z.string().url().optional(),
    SENTRY_ENVIRONMENT: z.string().default('development'),

    RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(60000),
    RATE_LIMIT_MAX: z.coerce.number().int().positive().default(300),
  })
  .superRefine((value, ctx) => {
    if (value.JWT_ACCESS_SECRET === value.JWT_REFRESH_SECRET) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['JWT_REFRESH_SECRET'],
        message: 'JWT_REFRESH_SECRET must differ from JWT_ACCESS_SECRET',
      });
    }

    if (value.STORAGE_DRIVER !== 's3' && value.NODE_ENV === 'production') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['STORAGE_DRIVER'],
        message: 'Production requires private S3 storage',
      });
    }

    if (value.NODE_ENV === 'production') {
      for (const key of ['SMTP_HOST', 'SMTP_FROM', 'CONTACT_EMAIL'] as const) {
        if (!isConfiguredProductionValue(value[key])) ctx.addIssue({ code:z.ZodIssueCode.custom,path:[key],message:`${key} is required in production` });
      }
      if (value.CONTACT_EMAIL === DEFAULT_CONTACT_EMAIL) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['CONTACT_EMAIL'], message: 'CONTACT_EMAIL must be set to a real address in production (the built-in default is for development)' });
      }
    }
    if (value.STORAGE_DRIVER === 's3') {
      const required = [
        'S3_ENDPOINT',
        'S3_REGION',
        'S3_BUCKET',
      ] as const;
      for (const key of required) {
        if (!value[key]) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: [key],
            message: `${key} is required when STORAGE_DRIVER=s3`,
          });
        }
      }
      if (Boolean(value.S3_ACCESS_KEY_ID) !== Boolean(value.S3_SECRET_ACCESS_KEY)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['S3_ACCESS_KEY_ID'],
          message: 'S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY must be supplied together; omit both for IAM role credentials' });
      }
      if (value.S3_SESSION_TOKEN && !value.S3_ACCESS_KEY_ID) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['S3_SESSION_TOKEN'],
          message: 'S3_SESSION_TOKEN requires explicit S3 access and secret keys' });
      }
    }


  });

export type Env = z.infer<typeof envSchema>;

export type ParseEnvResult = { success: true; data: Env } | { success: false; error: string };

export function parseEnv(source: NodeJS.ProcessEnv): ParseEnvResult {
  const result = envSchema.safeParse(source);
  if (result.success) {
    return { success: true, data: result.data };
  }

  const message = result.error.issues
    .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
    .join('; ');

  return { success: false, error: `Invalid environment configuration: ${message}` };
}

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const result = parseEnv(source);
  if (result.success) {
    return result.data;
  }

  process.stderr.write(`${result.error}\n`);
  process.exit(1);
}
