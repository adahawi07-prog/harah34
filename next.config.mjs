/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // رفع رخصة المدرب (حتى 5 ميقابايت) يمر عبر Server Action
  experimental: { serverActions: { bodySizeLimit: "6mb" } },
};

export default nextConfig;
