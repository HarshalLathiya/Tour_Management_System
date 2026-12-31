import "@testing-library/jest-dom";

// Recent Node versions define an empty global localStorage that hides the one from jsdom
if (typeof window !== "undefined" && !window.localStorage) {
  const { jsdom } = globalThis as unknown as { jsdom: { window: Window } };
  Object.defineProperty(globalThis, "localStorage", { value: jsdom.window.localStorage });
}
