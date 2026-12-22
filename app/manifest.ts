import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
    return {
        name: "Fitness Log",
        short_name: "Fitness",
        description:
            "Personal strength and cardio training log with live analytics.",
        start_url: "/",
        display: "standalone",
        background_color: "#181818",
        theme_color: "#181818",
        icons: [
            {
                src: "/icon.svg",
                sizes: "any",
                type: "image/svg+xml",
                purpose: "any",
            },
            {
                src: "/icon.svg",
                sizes: "any",
                type: "image/svg+xml",
                purpose: "maskable",
            },
        ],
    };
}
