export const NAV_ITEMS = [
  { href: "/", label: "Home" },
  { href: "/about", label: "About Us" },
  { href: "/services", label: "Services" },
  { href: "/our-dentists", label: "Our Doctors" },
  { href: "/ismile-resources", label: "iSmile Resources" },
  { href: "/contact", label: "Contact" },
] as const;

export const isActive = (pathname: string, href: string) => (href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`));
