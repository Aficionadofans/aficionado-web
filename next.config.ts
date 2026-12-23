import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '**',
      },
    ],
  },
}

if (!process.env.VERCEL) {
  nextConfig.output = 'standalone'
}

export default nextConfig
