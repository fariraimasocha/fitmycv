// The one entrance transition for things that fade in on mount. A strong
// ease-out: it starts fast so the UI feels responsive, then settles.
export const ENTER = { duration: 0.25, ease: [0.23, 1, 0.32, 1] };
