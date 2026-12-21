import { Playfair_Display, Poppins } from "next/font/google";

export const siteSans = Poppins({ variable: "--font-site-sans", subsets: ["latin"], weight: ["300", "400", "500", "600"], style: ["normal", "italic"], display: "swap" });
// Classic serif for display headings, e.g. the Our Doctors page.
export const siteSerif = Playfair_Display({ variable: "--font-site-serif", subsets: ["latin"], weight: ["400", "500", "600"], style: ["normal", "italic"], display: "swap" });
