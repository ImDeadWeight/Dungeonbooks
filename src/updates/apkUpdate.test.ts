import { describe, expect, it } from 'vitest';
import { isNewer } from './apkUpdate';

describe('isNewer', () => {
  it('compares release versions number by number', () => {
    expect(isNewer('0.3.4', '0.3.3')).toBe(true);
    expect(isNewer('0.10.0', '0.9.9')).toBe(true);
    expect(isNewer('1.0.0', '0.99.99')).toBe(true);
    expect(isNewer('v0.4.0', '0.3.3')).toBe(true);
    expect(isNewer('0.3.3', '0.3.3')).toBe(false);
    expect(isNewer('0.3.2', '0.3.3')).toBe(false);
  });

  it('never offers something that is not a release version', () => {
    expect(isNewer('0.4.0-beta', '0.3.3')).toBe(false);
    expect(isNewer('', '0.3.3')).toBe(false);
    expect(isNewer('9.9.9', 'dev')).toBe(false);
  });
});
