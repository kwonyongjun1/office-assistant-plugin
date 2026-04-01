import "@testing-library/jest-dom";
import { vi } from "vitest";

Object.defineProperty(global, "chrome", {
  value: {
    runtime: {
      onMessage: { addListener: vi.fn() },
      lastError: null,
    },
    downloads: {
      download: vi.fn(),
    },
  },
  writable: true,
  configurable: true,
});
