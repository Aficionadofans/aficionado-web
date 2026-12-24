import type { MetadataRoute } from 'next'

const BASE_URL = 'https://aficionado.fans'

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: ['/', '/terms', '/privacy', '/creator-agreement', '/login', '/signup'],
      disallow: [
        '/api/',
        '/admin/',
        '/settings/',
        '/home/',
        '/circles/',
        '/create/',
        '/creator/',
        '/studio/',
        '/content/',
        '/login/mfa',
      ],
    },
    sitemap: `${BASE_URL}/sitemap.xml`,
  }
}
