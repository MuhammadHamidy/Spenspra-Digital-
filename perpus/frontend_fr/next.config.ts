import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  output: 'standalone', // or 'export' for static sites
  experimental: {
    optimizePackageImports: ['@phosphor-icons/react', '@mui/material', '@mui/icons-material'],
  },
};

export default nextConfig;
