/** @type {import('next').NextConfig} */
const nextConfig = {
  // Turf's convex hull implementation needs Node's CommonJS module resolution.
  serverExternalPackages: ['gtfs-to-geojson'],
};

export default nextConfig;
