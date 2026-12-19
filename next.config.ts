import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Lets the service worker tell this app's pages from a Wi-Fi login page.
  headers: async () => [{ source: "/:path*", headers: [{ key: "X-Kena-Desk", value: "1" }] }],
};

export default nextConfig;
