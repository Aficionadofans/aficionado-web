import type { MetadataRoute } from 'next'

const BASE_URL = 'https://aficionado.fans'

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: `${BASE_URL}/`, changeFrequency: 'weekly', priority: 1.0 },
    { url: `${BASE_URL}/login`, changeFrequency: 'monthly', priority: 0.7 },
    { url: `${BASE_URL}/terms`, changeFrequency: 'monthly', priority: 0.4 },
    { url: `${BASE_URL}/privacy`, changeFrequency: 'monthly', priority: 0.4 },
    { url: `${BASE_URL}/creator-agreement`, changeFrequency: 'monthly', priority: 0.4 },
  ]
}
