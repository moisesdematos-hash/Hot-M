import type { MetadataRoute } from 'next';

const BASE_URL = process.env.NEXT_PUBLIC_APP_URL || 'https://hot-m.vercel.app';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/', '/marketplace', '/hotplace', '/p/', '/embed/hotplace'],
        disallow: ['/dashboard/', '/api/', '/checkout/', '/pay/', '/orders/', '/library/'],
      },
    ],
    sitemap: `${BASE_URL}/sitemap.xml`,
  };
}
