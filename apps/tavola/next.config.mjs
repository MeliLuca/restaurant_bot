/** @type {import('next').NextConfig} */
const nextConfig = {
  // the pure pricing/bill modules live in the restaurant app (../../src/lib)
  // and are imported, never copied, so both sides price the same way
  experimental: { externalDir: true },
  transpilePackages: ["@rms/qr-contracts"],
  poweredByHeader: false,
};

export default nextConfig;
