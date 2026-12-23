import type { MetadataRoute } from "next";

/** Lets browsers install the admin console as a desktop or home-screen app. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Chomnenh Attendance",
    short_name: "Chomnenh",
    description:
      "Workforce attendance, shift scheduling, multi-branch geofencing, and analytics by Chomnenh.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    // The default "System" theme's canvas and menu bar colours.
    background_color: "#f0f2f5",
    theme_color: "#0b2545",
    // The logo sits inside the maskable safe zone, so one file serves both uses.
    icons: (["any", "maskable"] as const).flatMap((purpose) =>
      [192, 512].map((size) => ({
        src: `/icons/icon-${size}.png`,
        sizes: `${size}x${size}`,
        type: "image/png",
        purpose,
      })),
    ),
  };
}
