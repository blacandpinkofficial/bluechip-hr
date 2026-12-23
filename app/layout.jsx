import {inter, anek} from "./fonts";
import "./globals.css";

export const metadata = {
  title: "UngalPro HR", icons: {icon:"/brand-sapphire-512.png"},
  description: "Recruitment operations — UngalPro HR",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={`${inter.variable} ${anek.variable}`}>
      <body>{children}</body>
    </html>
  );
}
