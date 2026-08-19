import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Warehouse Visual Product Search",
    short_name: "Warehouse Ops",
    description: "Mobile-first warehouse operations",
    start_url: "/dashboard",
    display: "standalone",
    background_color: "#09090b",
    theme_color: "#09090b",
  };
}
