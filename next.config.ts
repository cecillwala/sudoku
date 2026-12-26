import type { NextConfig } from 'next';

const config: NextConfig = {
  output: 'standalone', // what the Docker image runs
  // The development database loads its own files from disk, so it can't be bundled.
  serverExternalPackages: ['@electric-sql/pglite'],
};

export default config;
