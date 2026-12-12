import type { MetadataRoute } from 'next';
import { createAdminSupabaseClient } from '@/core/database/supabase-admin';

const BASE_URL = process.env.NEXT_PUBLIC_APP_URL || 'https://hot-m.vercel.app';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const staticRoutes: MetadataRoute.Sitemap = [
    { url: `${BASE_URL}/`, lastModified: new Date(), changeFrequency: 'daily', priority: 1.0 },
    { url: `${BASE_URL}/marketplace`, lastModified: new Date(), changeFrequency: 'hourly', priority: 0.95 },
    { url: `${BASE_URL}/hotplace`, lastModified: new Date(), changeFrequency: 'hourly', priority: 0.9 },
    { url: `${BASE_URL}/terms`, lastModified: new Date(), changeFrequency: 'monthly', priority: 0.3 },
    { url: `${BASE_URL}/privacy`, lastModified: new Date(), changeFrequency: 'monthly', priority: 0.3 },
    { url: `${BASE_URL}/refund-policy`, lastModified: new Date(), changeFrequency: 'monthly', priority: 0.3 },
  ];

  try {
    const admin = createAdminSupabaseClient();
    const { data: products } = await admin
      .from('products')
      .select('slug, updated_at')
      .eq('status', 'PUBLISHED')
      .limit(500);

    const productRoutes: MetadataRoute.Sitemap = (products || [])
      .filter((p) => Boolean(p.slug))
      .map((p) => ({
        url: `${BASE_URL}/p/${encodeURIComponent(p.slug)}`,
        lastModified: p.updated_at ? new Date(p.updated_at) : new Date(),
        changeFrequency: 'weekly',
        priority: 0.85,
      }));

    return [...staticRoutes, ...productRoutes];
  } catch {
    return staticRoutes;
  }
}
