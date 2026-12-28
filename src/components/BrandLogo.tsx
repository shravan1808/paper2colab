"use client";

export function BrandLogo() {
  return (
    <svg
      data-testid="brand-logo"
      width="44"
      height="44"
      viewBox="0 0 44 44"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="h-11 w-11 shrink-0"
    >
      <rect
        x="1"
        y="1"
        width="42"
        height="42"
        fill="#161313"
        stroke="#2E2929"
        strokeWidth="1.5"
      />
      {/* Top-left paper sheet with folded corner */}
      <path
        d="M9 8H21L26 13V28H9V8Z"
        fill="#0E0C0C"
        stroke="#FFD84D"
        strokeWidth="1.75"
        strokeLinejoin="miter"
      />
      <path
        d="M21 8V13H26"
        stroke="#FFD84D"
        strokeWidth="1.75"
        strokeLinejoin="miter"
      />
      <path d="M13 17H21" stroke="#E3E1DF" strokeWidth="1.5" />
      <path d="M13 21H19" stroke="#9B9691" strokeWidth="1.5" />

      {/* Bottom-right Colab executable cell badge */}
      <rect
        x="19"
        y="21"
        width="17"
        height="15"
        fill="#161313"
        stroke="#E53AA3"
        strokeWidth="1.75"
      />
      <path
        d="M23.5 26L27 28.5L23.5 31"
        stroke="#FFD84D"
        strokeWidth="1.75"
        strokeLinecap="square"
        strokeLinejoin="miter"
      />
      <path d="M28.5 31H32.5" stroke="#E53AA3" strokeWidth="1.75" />
    </svg>
  );
}
