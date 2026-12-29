/** @type {import('next').NextConfig} */
const nextConfig = {
  // Defaults to the normal ".next" folder. Set NEXT_DIST_DIR to give a dev
  // server its own build directory, so two servers can't clobber each other.
  distDir: process.env.NEXT_DIST_DIR || '.next',
};

export default nextConfig;
