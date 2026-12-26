import type { MetadataRoute } from "next";

export const dynamic = "force-static";

export default function manifest(): MetadataRoute.Manifest {
  const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
  return {
    name: "Gamepoint",
    short_name: "Gamepoint",
    description: "Your life, on the map.",
    start_url: basePath + "/",
    scope: basePath + "/",
    display: "standalone",
    background_color: "#121724",
    theme_color: "#121724",
    icons: [{ src: basePath + "/icon.svg", sizes: "any", type: "image/svg+xml" }],
  };
}
