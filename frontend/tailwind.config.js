/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        background: "#0f0f0f",
        foreground: "#f5f5f5",
        card: "#1a1a1a",
        "card-hover": "#252525",
        border: "#2a2a2a",
        primary: "#e5e5e5",
        "primary-foreground": "#0f0f0f",
        muted: "#262626",
        "muted-foreground": "#a3a3a3",
        accent: "#262626",
        "accent-foreground": "#f5f5f5",
        destructive: "#ef4444",
        ring: "#525252",
      },
      borderRadius: {
        lg: "0.625rem",
        md: "0.5rem",
        sm: "0.375rem",
      },
      keyframes: {
        "breathing-border": {
          "0%, 100%": { boxShadow: "0 0 0 2px rgba(250,204,21,0.4)" },
          "50%": { boxShadow: "0 0 0 4px rgba(250,204,21,0.8)" },
        },
      },
      animation: {
        "breathing-border": "breathing-border 2s ease-in-out infinite",
      },
    },
  },
  plugins: [],
};
