import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        arc: {
          bg: "#0E0C0C",
          surface: "#161313",
          surfaceElevated: "#1E1A1A",
          border: "#2A2626",
          text: "#E3E1DF",
          muted: "#9E9A96",
          yellow: "#FFD84D",
          magenta: "#E53AA3",
          pink: "#FF5FAE",
        },
      },
      fontFamily: {
        sans: ["var(--font-sans)"],
        mono: ["var(--font-mono)"],
      },
    },
  },
  plugins: [],
};

export default config;
