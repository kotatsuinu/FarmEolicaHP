import { afterEach } from 'vitest';
import { cleanup } from '@testing-library/react';

afterEach(() => {
  cleanup();
  try { window.localStorage.clear(); } catch { /* 使えない環境の試しで差し替えた後は無視 */ }
});
