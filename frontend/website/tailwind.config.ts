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
        obsidian: "#040406",
        charcoal: "#0A0B0F",
        slatePanel: "#111319",
        gold: {
          DEFAULT: "#CBD5E1",
          light: "#F8FAFC",
          antique: "#94A3B8",
          dark: "#64748B",
        },
        silver: {
          DEFAULT: "#E5E7EB",
          bright: "#F8FAFC",
          muted: "#9CA3AF",
          chrome: "#CBD5E1",
        },
      },
      fontFamily: {
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
        display: ["var(--font-cinzel)", "Georgia", "serif"],
      },
    },
  },
  plugins: [],
};

export default config;
