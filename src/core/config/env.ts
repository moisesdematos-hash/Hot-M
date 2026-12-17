import { z } from 'zod';

const clientEnvSchema = z.object({
  NEXT_PUBLIC_APP_URL: z.string().url().default('http://localhost:3000'),
  NEXT_PUBLIC_APP_ENV: z.enum(['development', 'staging', 'production']).default('development'),
  NEXT_PUBLIC_SUPABASE_URL: z.string().url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(1),
});

const serverEnvSchema = clientEnvSchema.extend({
  SUPABASE_URL: z.string().url(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),
  SUPABASE_JWT_SECRET: z.string().min(1).optional(),
  PROXYPAY_API_URL: z.string().url().default('https://api.sandbox.proxypay.co.ao'),
  PROXYPAY_TOKEN: z.string().min(1).optional(),
  PROXYPAY_ENTITY: z.string().min(1).optional(),
  PROXYPAY_WEBHOOK_SECRET: z.string().min(1).optional(),
  EMIS_GPO_API_URL: z.string().url().default('https://pagamentonline.emis.co.ao/online-payment-gateway/portal/frameToken'),
  EMIS_GPO_FRAME_TOKEN: z.string().min(1).optional(),
  EMIS_GPO_WEBHOOK_SECRET: z.string().min(1).optional(),
  PAYPAY_API_URL: z.string().url().default('https://gateway.paypayafrica.com/recv.do'),
  PAYPAY_PARTNER_ID: z.string().min(1).optional(),
  PAYPAY_PRIVATE_KEY: z.string().min(1).optional(),
  PAYPAY_WEBHOOK_SECRET: z.string().min(1).optional(),
  PAYPAL_API_URL: z.string().url().default('https://api-m.sandbox.paypal.com'),
  PAYPAL_CLIENT_ID: z.string().min(1).optional(),
  PAYPAL_CLIENT_SECRET: z.string().min(1).optional(),
  PAYPAL_WEBHOOK_ID: z.string().min(1).optional(),
  RESEND_API_KEY: z.string().min(1).optional(),
  GROQ_API_KEY: z.string().min(1).optional(),
  GROQ_MODEL: z.string().min(1).default('openai/gpt-oss-120b'),
  GEMINI_API_KEY: z.string().min(1).optional(),
  GEMINI_MODEL: z.string().min(1).default('gemini-3.5-flash-lite'),
  OPENROUTER_API_KEY: z.string().min(1).optional(),
  OPENROUTER_MODEL: z.string().min(1).default('meta-llama/llama-3.3-70b-instruct'),
  OPENAI_API_KEY: z.string().min(1).optional(),
  OPENAI_MODEL: z.string().min(1).default('gpt-5-mini'),
  HEYGEN_API_KEY: z.string().min(1).optional(),
  DID_API_KEY: z.string().min(1).optional(),
});

export type ClientEnv = z.infer<typeof clientEnvSchema>;
export type ServerEnv = z.infer<typeof serverEnvSchema>;

export function getClientEnv(): ClientEnv {
  const result = clientEnvSchema.safeParse({
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
    NEXT_PUBLIC_APP_ENV: process.env.NEXT_PUBLIC_APP_ENV,
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  });

  if (!result.success) {
    throw new Error(`Invalid Client Environment Variables: ${JSON.stringify(result.error.format())}`);
  }

  return result.data;
}

export function getServerEnv(): ServerEnv {
  if (typeof window !== 'undefined') {
    throw new Error('SECURITY VIOLATION: getServerEnv() called on client browser context!');
  }

  const result = serverEnvSchema.safeParse(process.env);
  if (!result.success) {
    throw new Error(`Invalid Server Environment Variables: ${JSON.stringify(result.error.format())}`);
  }

  return result.data;
}
