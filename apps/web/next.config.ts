import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@neoenergia/shared'],
  webpack: (config) => {
    // Allow importing TS/JS files using .js extensions (NodeNext convention from @neoenergia/shared)
    config.resolve.extensionAlias = {
      '.js': ['.ts', '.tsx', '.js'],
      '.mjs': ['.mts', '.mjs'],
      '.cjs': ['.cts', '.cjs'],
    };
    return config;
  },
};

export default nextConfig;
