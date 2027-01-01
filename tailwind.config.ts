import type { Config } from "tailwindcss";
import colors from "tailwindcss/colors";

const config: Config = {
  darkMode: "class",
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
    // Status-Farben stehen in src/lib/event-lifecycle.ts
    "./src/lib/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        background: "var(--background)",
        foreground: "var(--foreground)",
        sidebar: "#11100f",
        brand: {
          blue: "#0b5cff",
          yellow: "#f9d71c",
          ink: "#11100f",
        },
        // Warme Neutraltöne statt des bläulichen Tailwind-Standards
        slate: {
          50: "#f7f5f2",
          100: "#eeebe6",
          200: "#e1ddd6",
          300: "#c9c4bb",
          400: "#a09a90",
          500: "#6b665e",
          600: "#55514a",
          700: "#3d3a35",
          800: "#292723",
          900: "#1c1b19",
          950: "#11100f",
        },
        sky: colors.blue,
      },
      // Kantige Flächen; rounded-full bleibt für Badges und Punkte
      borderRadius: {
        DEFAULT: "2px",
        md: "2px",
        lg: "2px",
        xl: "2px",
        "2xl": "2px",
      },
      boxShadow: {
        sm: "none",
      },
    },
  },
  plugins: [],
};
export default config;
