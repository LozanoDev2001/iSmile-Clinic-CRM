export type RevealEffect = "fade" | "up" | "down" | "left" | "right" | "zoom";

// Spread onto any element to reveal it on scroll, e.g. <li {...reveal()}>; the CSS and observer live in site.css and RevealObserver.
export const reveal = (effect: RevealEffect = "up") => ({ "data-reveal": effect });

// Spread onto a container whose children should enter one after another as the page first paints (no JavaScript needed).
export const revealIntro = { "data-intro": "" } as const;
