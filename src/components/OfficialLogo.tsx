interface OfficialLogoProps {
  width?: number;
  height?: number;
}

export function OfficialLogo({ width = 88, height = 42 }: OfficialLogoProps) {
  return (
    <svg
      width={width}
      height={height}
      viewBox="0 0 220 105"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="46 & 2"
    >
      <text
        x="2"
        y="88"
        style={{
          fontFamily: "'Plus Jakarta Sans', 'Arial Black', Impact, sans-serif",
          fontWeight: 900,
          fontSize: '98px',
          letterSpacing: '-8px',
        }}
        fill="var(--logo-fg)"
        stroke="var(--logo-bg)"
        strokeWidth="1.5"
        paintOrder="stroke fill"
      >
        462
      </text>
      <text
        x="118"
        y="92"
        style={{
          fontFamily: "'Plus Jakarta Sans', 'Arial Black', Impact, sans-serif",
          fontWeight: 900,
          fontSize: '56px',
        }}
        fill="var(--logo-bg)"
        stroke="var(--logo-fg)"
        strokeWidth="1.4"
        paintOrder="stroke fill"
      >
        &amp;
      </text>
    </svg>
  );
}
