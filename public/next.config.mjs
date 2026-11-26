/** @type {import("next").NextConfig} */
const nextConfig = {
  output: "standalone",
  reactStrictMode: true,
  poweredByHeader: false,
  async rewrites() {
    return [
      {
        source: "/assests/images/logo/logo.png",
        destination: "/images/logo.png",
      },
      {
        source: "/assets/images/logo/logo.png",
        destination: "/images/logo.png",
      },
      {
        source: "/assests/images/:path*",
        destination: "/images/:path*",
      },
      {
        source: "/assets/images/:path*",
        destination: "/images/:path*",
      },
      {
        source: "/assests/:path*",
        destination: "/images/:path*",
      },
      {
        source: "/assets/:path*",
        destination: "/images/:path*",
      },
    ];
  },
};

export default nextConfig;
