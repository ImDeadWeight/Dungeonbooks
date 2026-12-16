import { describe, expect, it } from 'vitest';
import { beaconOrigin, plainGatewayUrl, redstartGatewayUrl, sameAddress } from './redstartAddress';

const https = { app: 'redstart-nest', running: true, port: 80, origin: 'https://a4jxay.nest.redstartdevelopment.com' };
/** A lookup where the name is the machine at `ip`. */
const resolvesTo = (ip: string) => async () => [ip];

describe('Redstart Nest address', () => {
  it('uses the plain address when Nest has no HTTPS', async () => {
    const beacon = { app: 'redstart-nest', running: true, port: 19080 };
    expect(await redstartGatewayUrl('192.168.0.142', beacon, resolvesTo('192.168.0.142'), null)).toBe('http://192.168.0.142:19080');
  });

  it('uses the HTTPS name when it is the machine that answered', async () => {
    expect(await redstartGatewayUrl('192.168.0.142', https, resolvesTo('192.168.0.142'), null)).toBe(https.origin);
  });

  it("won't follow a name that points at another machine", async () => {
    expect(await redstartGatewayUrl('192.168.0.142', https, resolvesTo('203.0.113.9'), null)).toBe('http://192.168.0.142');
  });

  it("keeps the plain address where names can't be looked up, or the lookup fails", async () => {
    expect(await redstartGatewayUrl('192.168.0.142', https, null, null)).toBe('http://192.168.0.142');
    const failing = async () => {
      throw new Error('no DNS');
    };
    expect(await redstartGatewayUrl('192.168.0.142', https, failing, null)).toBe('http://192.168.0.142');
  });

  it("takes a Nest on this computer at its name, which resolves to this computer's network address", async () => {
    expect(await redstartGatewayUrl('127.0.0.1', https, resolvesTo('192.168.0.58'), '192.168.0.58')).toBe(https.origin);
    expect(await redstartGatewayUrl('127.0.0.1', https, resolvesTo('192.168.0.99'), '192.168.0.58')).toBe('http://127.0.0.1');
  });

  it('accepts only a bare https origin', () => {
    expect(beaconOrigin(https)).toBe(https.origin);
    expect(beaconOrigin({ origin: 'http://plain.example.com' })).toBeNull();
    expect(beaconOrigin({ origin: 'https://evil.example.com/path' })).toBeNull();
    expect(beaconOrigin({ origin: 42 })).toBeNull();
    expect(beaconOrigin({})).toBeNull();
  });

  it('falls back to the usual gateway port', () => {
    expect(plainGatewayUrl('10.0.0.5', {})).toBe('http://10.0.0.5:19080');
    expect(plainGatewayUrl('10.0.0.5', { port: 'x' })).toBe('http://10.0.0.5:19080');
  });

  it('compares addresses however they were written', () => {
    expect(sameAddress('http://192.168.0.142:80', 'http://192.168.0.142/')).toBe(true);
    expect(sameAddress('http://192.168.0.142:19080', 'http://192.168.0.142')).toBe(false);
  });
});
