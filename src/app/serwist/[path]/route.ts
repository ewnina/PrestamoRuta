import { createSerwistRoute } from "@serwist/turbopack";
import { randomUUID } from "node:crypto";

// La página /offline es estática (sin datos de clientes): es seguro precachearla.
const revision = process.env.AWS_COMMIT_ID ?? process.env.VERCEL_GIT_COMMIT_SHA ?? randomUUID();

export const { dynamic, dynamicParams, revalidate, generateStaticParams, GET } = createSerwistRoute({
  additionalPrecacheEntries: [{ url: "/offline", revision }],
  swSrc: "src/app/sw.ts",
  useNativeEsbuild: true,
});
