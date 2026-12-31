import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/seo';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/', '/demo', '/about', '/developer', '/share/'],
        disallow: [
          '/run',
          '/dashboard',
          '/battles',
          '/leaderboard',
          '/profile',
          '/settings',
          '/login',
          '/register',
          '/offline',
          '/api/',
        ],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
