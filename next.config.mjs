/** @type {import('next').NextConfig} */
const nextConfig = {
  // ./rms prod compila la produzione in .next-prod-a / .next-prod-b (a turno),
  // così il server di sviluppo (.next) e quello di produzione non si pestano i
  // piedi e un aggiornamento compila mentre la versione vecchia serve ancora.
  distDir: process.env.RMS_DIST_DIR || ".next",
};

export default nextConfig;
