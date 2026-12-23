/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./app/**/*.{js,jsx}", "./components/**/*.{js,jsx}", "./lib/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        chip: {50:"#F6F6F6",100:"#EEEEEE",200:"#E2E2E2",300:"#D6D6D6",400:"#A3A3A3",500:"#5E5E5E",600:"#171717",700:"#000000",800:"#000000",900:"#000000",950:"#000000"},
        slate: {50:"#F6F6F6",100:"#F3F3F3",200:"#E8E8E8",300:"#D6D6D6",400:"#717171",500:"#5E5E5E",600:"#494949",700:"#333333",800:"#222222",900:"#121212",950:"#000000"},
        brass:"#333333",
      },
      fontFamily: {
        sans: ["var(--font-inter)", "var(--font-anek)", "system-ui", "Segoe UI", "sans-serif"],
      },
    },
  },
  plugins: [],
};
