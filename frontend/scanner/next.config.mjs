/** @type {import('next').NextConfig} */
const nextConfig = {
  basePath: "/qr",
  images: { unoptimized: true },
  async redirects() {
    return [
      {
        source: "/",
        destination: "/qr",
        basePath: false,
        permanent: false,
      },
      {
        source: "/login",
        destination: "/qr/login",
        basePath: false,
        permanent: false,
      },
      {
        source: "/scanner",
        destination: "/qr",
        basePath: false,
        permanent: false,
      },
      {
        source: "/scanner/:path*",
        destination: "/qr/:path*",
        basePath: false,
        permanent: false,
      },
    ];
  },
};
export default nextConfig;
