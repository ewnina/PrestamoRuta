import type { NextConfig } from "next";
import { withSerwist } from "@serwist/turbopack";

const nextConfig: NextConfig = {
  cacheComponents: false,
  partialPrefetching: false,
};

export default withSerwist(nextConfig);
