import { ImageResponse } from "next/og";
import { initials } from "@/storefront/order";
import { defaultStorefront } from "@/storefronts";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

/**
 * The icon a phone shows when a customer adds the page to their home screen. Square and full-bleed:
 * iOS rounds the corners itself. Same monogram and colour as the browser tab icon.
 */
export default function AppleIcon() {
  const sf = defaultStorefront();
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: sf.theme.accent,
          color: sf.theme.onAccent,
          fontSize: 76,
          fontWeight: 700,
          letterSpacing: -2,
        }}
      >
        {initials(sf.distributor.name)}
      </div>
    ),
    size,
  );
}
