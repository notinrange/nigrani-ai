import '@testing-library/jest-dom';
import { vi } from 'vitest';

// Polyfill browser globals missing in jsdom
if (typeof window !== 'undefined') {
  window.URL.createObjectURL = vi.fn(() => 'blob:mock-image-preview');
  window.URL.revokeObjectURL = vi.fn();
  window.scrollTo = vi.fn();
}
