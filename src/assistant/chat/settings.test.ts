import { beforeEach, describe, expect, it } from 'vitest';
import { useAssistantSettings } from './settings';

const plain = 'http://192.168.0.142:80';
const https = 'https://a4jxay.nest.redstartdevelopment.com';

beforeEach(() => useAssistantSettings.setState({ connections: [], currentId: null }));

describe('moving a Redstart connection to its HTTPS address', () => {
  it('keeps its sign-in, model and place as the current one', () => {
    const c = useAssistantSettings.getState().connect({ kind: 'redstart', name: 'Redstart at 192.168.0.142', baseUrl: 'http://192.168.0.142', apiKey: 'tok', model: 'qwen' });
    useAssistantSettings.getState().moveAddress('redstart', plain, https);
    const { connections, currentId } = useAssistantSettings.getState();
    expect(connections).toEqual([{ ...c, baseUrl: https, name: 'Redstart at a4jxay.nest.redstartdevelopment.com' }]);
    expect(currentId).toBe(c.id);
  });

  it('keeps the name of one found by the scan', () => {
    useAssistantSettings.getState().connect({ kind: 'redstart', name: 'Redstart on 192.168.0.142', baseUrl: plain });
    useAssistantSettings.getState().moveAddress('redstart', plain, https);
    expect(useAssistantSettings.getState().connections[0]).toMatchObject({ name: 'Redstart on 192.168.0.142', baseUrl: https });
  });

  it('drops the old one when the new address is already connected', () => {
    const old = useAssistantSettings.getState().connect({ kind: 'redstart', name: 'old', baseUrl: plain });
    const kept = useAssistantSettings.getState().connect({ kind: 'redstart', name: 'new', baseUrl: https });
    useAssistantSettings.getState().use(old.id);
    useAssistantSettings.getState().moveAddress('redstart', plain, https);
    const { connections, currentId } = useAssistantSettings.getState();
    expect(connections.map((c) => c.id)).toEqual([kept.id]);
    expect(currentId).toBe(kept.id);
  });

  it('leaves other servers alone', () => {
    useAssistantSettings.getState().connect({ kind: 'openai-compatible', name: 'Ollama', baseUrl: plain });
    useAssistantSettings.getState().moveAddress('redstart', plain, https);
    expect(useAssistantSettings.getState().connections[0].baseUrl).toBe(plain);
  });
});
