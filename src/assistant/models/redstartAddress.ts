/**
 * @file Where to reach a Redstart Nest its beacon told us about.
 *
 * The beacon (port 8765) answers `{ app: "redstart-nest", running, port }`,
 * and while Nest serves HTTPS also `origin: "https://<name>"`. Then Nest's
 * gateway is reachable on the network only at that name; the plain
 * `http://<ip>:<port>` just redirects there, and a redirect to another host
 * loses the sign-in header. So the origin is used, but only when its name
 * resolves to the machine that answered (or, for a Nest on this computer,
 * to this computer's address): a beacon can't send the app to some other
 * machine. Nest's connector contract asks clients to do exactly this.
 */

/** What Nest's beacon answers. */
export interface RedstartBeacon {
  app?: unknown;
  running?: unknown;
  port?: unknown;
  origin?: unknown;
}

/** Nest's usual gateway port, for a beacon that doesn't say. */
export const REDSTART_DEFAULT_PORT = 19080;

/** The beacon's HTTPS origin when it is a bare https://name, else null. */
export function beaconOrigin(beacon: RedstartBeacon): string | null {
  const origin = beacon.origin;
  return typeof origin === 'string' && /^https:\/\/[a-z0-9](?:[a-z0-9.-]{0,251}[a-z0-9])?$/i.test(origin) ? origin.toLowerCase() : null;
}

/** The plain address the beacon points at: http://host:port. */
export function plainGatewayUrl(host: string, beacon: RedstartBeacon): string {
  const port = typeof beacon.port === 'number' && Number.isInteger(beacon.port) && beacon.port > 0 ? beacon.port : REDSTART_DEFAULT_PORT;
  return new URL(`http://${host}:${port}`).origin;
}

/** Whether an address is this computer (loopback). */
const isLoopback = (host: string) => host === 'localhost' || host.startsWith('127.');

/**
 * Where to reach the Nest whose beacon answered at `host`: its HTTPS origin
 * when the name checks out, else the plain address.
 *
 * @param resolve looks up a name's IPv4 addresses (the native side); null where names can't be looked up (a browser)
 * @param ownAddress this device's network address, for a Nest answering on 127.0.0.1
 */
export async function redstartGatewayUrl(
  host: string,
  beacon: RedstartBeacon,
  resolve: ((name: string) => Promise<string[]>) | null,
  ownAddress: string | null,
): Promise<string> {
  const plain = plainGatewayUrl(host, beacon);
  const origin = beaconOrigin(beacon);
  if (!origin || !resolve) return plain;
  const ips = await resolve(new URL(origin).hostname).catch(() => [] as string[]);
  const answeredFrom = isLoopback(host) ? [host, ownAddress].filter((a): a is string => !!a) : [host];
  return ips.some((ip) => answeredFrom.includes(ip)) ? origin : plain;
}

/** The same address written the same way ("http://1.2.3.4:80/" and "http://1.2.3.4" match). */
export function sameAddress(a: string, b: string): boolean {
  try {
    return new URL(a).origin === new URL(b).origin;
  } catch {
    return a === b;
  }
}
