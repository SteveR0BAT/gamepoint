import { ImageResponse } from "next/og";

export function appIcon(size: number) {
  const s = size / 64;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#121724" }}>
        <svg width={40 * s} height={48 * s} viewBox="0 0 40 48">
          <path d="M20 2C10 2 3 9 3 19c0 12 17 27 17 27s17-15 17-27C37 9 30 2 20 2z" fill="#ff5c39" />
          <circle cx="20" cy="18.5" r="7" fill="#121724" />
        </svg>
      </div>
    ),
    { width: size, height: size },
  );
}
