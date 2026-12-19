/** @type {import('next').NextConfig} */
const nextConfig = {
  basePath: "/admin",
  images: { unoptimized: true },
  async redirects() {
    return [
      {
        source: "/",
        destination: "/admin",
        basePath: false,
        permanent: false,
      },
      {
        source: "/:path(enquiries|bookings|events|live-entry|notifications|reports|scanner|users|audit-logs|login)",
        destination: "/admin/:path",
        basePath: false,
        permanent: false,
      },
    ];
  },
};
export default nextConfig;
