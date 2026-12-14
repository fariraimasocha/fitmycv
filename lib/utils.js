import { clsx } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      "font-size": [
        {
          text: ["app-title", "app-section", "app-body", "app-label", "app-caption", "app-eyebrow"],
        },
      ],
      rounded: [{ rounded: ["plate", "control", "panel"] }],
    },
  },
});

export function cn(...inputs) {
  return twMerge(clsx(inputs));
}