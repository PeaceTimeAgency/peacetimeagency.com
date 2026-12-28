import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactCompiler: true,

  async redirects() {
    return [
      {
        source: "/:path*",
        has: [
          {
            type: "host",
            value: "peacetimeagency.com",
          },
        ],
        destination: "https://www.peacetimeagency.com/:path*",
        permanent: false,
      },
    ];
  },
};

export default nextConfig;
