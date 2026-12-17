import type { NextConfig } from "next";

const wsUrl = process.env.NEXT_PUBLIC_WS_URL || process.env.WS_URL;

const nextConfig: NextConfig = {
  ...(wsUrl ? { env: { NEXT_PUBLIC_WS_URL: wsUrl } } : {}),
  async rewrites() {
    const apiOrigin = (
      process.env.BACKEND_API_URL || "http://localhost:4000"
    ).replace(/\/+$/, "");

    return [
      {
        source: "/api/:path*",
        destination: `${apiOrigin}/api/:path*`,
      },
    ];
  },
};

export default nextConfig;
