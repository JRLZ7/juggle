import type { Goal } from '@/goals/goals';
import {
  type Cloud,
  type CloudGoal,
  type Device,
  hasUnsent,
  noSync,
  recordEdits,
  type SyncState,
  syncGoals,
} from '@/sync/sync';

const goal = (id: string, text = id): Goal => ({
  id,
  text,
  createdAt: '2026-12-01T00:00:00.000Z',
  deadline: null,
  tint: 'teal',
});

/** Keeps the newest change, like the table in supabase/migrations. */
function fakeCloud() {
  const rows = new Map<string, CloudGoal>();
  const cloud: Cloud = {
    versions: async () =>
      [...rows.values()].map(({ body: _body, ...row }) => row),
    goals: async (ids) => [...rows.values()].filter((r) => ids.includes(r.id)),
    send: async (goals) =>
      goals.flatMap((sent) => {
        const at = new Date(
          Math.min(Date.parse(sent.edited_at), Date.now()),
        ).toISOString();
        const old = rows.get(sent.id);
        if (old && Date.parse(at) < Date.parse(old.edited_at)) return [];
        // Postgres writes the same moment differently.
        const edited_at = at.replace('Z', '+00:00');
        const body = JSON.parse(JSON.stringify(sent.body));
        rows.set(sent.id, { ...sent, body, edited_at });
        return [{ id: sent.id, edited_at }];
      }),
  };
  return { cloud, rows };
}

function fakeDevice(start: Goal[] = []) {
  let goals = start;
  let state: SyncState = noSync('me');
  const device: Device = {
    read: () => ({ goals, state }),
    write: (list, next) => {
      goals = list ?? goals;
      state = next;
    },
  };
  return {
    device,
    edit(change: (goals: Goal[]) => Goal[], now = new Date()) {
      const next = change(goals);
      state = recordEdits(state, goals, next, now);
      goals = next;
    },
    texts: () => goals.map((g) => g.text).sort(),
    forget: () => {
      goals = [];
    },
  };
}

const rename = (id: string, text: string) => (goals: Goal[]) =>
  goals.map((g) => (g.id === id ? { ...g, text } : g));
const remove = (id: string) => (goals: Goal[]) =>
  goals.filter((g) => g.id !== id);

let now = Date.parse('2026-12-25T12:00:00Z');
const later = (ms = 1000) => {
  now += ms;
  jest.setSystemTime(now);
};

beforeEach(() => {
  jest.useFakeTimers();
  later();
});
afterEach(() => jest.useRealTimers());

async function pair(start: Goal[] = [goal('a')]) {
  const { cloud, rows } = fakeCloud();
  const phone = fakeDevice(start);
  const laptop = fakeDevice();
  const syncAll = async () => {
    for (const { device } of [phone, laptop, phone]) {
      later();
      await syncGoals(cloud, device);
    }
  };
  await syncAll();
  return { cloud, rows, phone, laptop, syncAll };
}

describe('syncGoals', () => {
  it('combines the goals of two devices at first', async () => {
    const { cloud } = fakeCloud();
    const phone = fakeDevice([goal('a')]);
    const laptop = fakeDevice([goal('b')]);
    await syncGoals(cloud, phone.device);
    await syncGoals(cloud, laptop.device);
    await syncGoals(cloud, phone.device);
    expect(phone.texts()).toEqual(['a', 'b']);
    expect(laptop.texts()).toEqual(['a', 'b']);
    expect(hasUnsent(phone.device.read())).toBe(false);
  });

  it('carries edits and deletions over, both ways', async () => {
    const { phone, laptop, syncAll } = await pair([goal('a'), goal('b')]);
    laptop.edit(rename('a', 'from laptop'));
    phone.edit(remove('b'));
    await syncAll();
    expect(phone.texts()).toEqual(['from laptop']);
    expect(laptop.texts()).toEqual(['from laptop']);
  });

  it('keeps the newest edit, whichever device syncs first', async () => {
    const { phone, laptop, syncAll } = await pair();
    laptop.edit(rename('a', 'older'));
    later();
    phone.edit(rename('a', 'newer'));
    await syncAll();
    expect([phone.texts(), laptop.texts()]).toEqual([['newer'], ['newer']]);

    phone.edit(rename('a', 'older'));
    later();
    laptop.edit(rename('a', 'newest'));
    await syncAll();
    expect([phone.texts(), laptop.texts()]).toEqual([['newest'], ['newest']]);
  });

  it('brings a goal back when it was edited after being deleted', async () => {
    const { phone, laptop, syncAll } = await pair();
    laptop.edit(remove('a'));
    later();
    phone.edit(rename('a', 'still going'));
    await syncAll();
    expect(laptop.texts()).toEqual(['still going']);
  });

  it('undoes a deletion everywhere', async () => {
    const { phone, laptop, syncAll } = await pair();
    phone.edit(remove('a'));
    await syncAll();
    expect(laptop.texts()).toEqual([]);
    phone.edit(() => [goal('a')]);
    await syncAll();
    expect(laptop.texts()).toEqual(['a']);
  });

  it('never deletes from the cloud when the device just lost its goals', async () => {
    const { phone, laptop, syncAll } = await pair();
    phone.forget();
    await syncAll();
    expect([phone.texts(), laptop.texts()]).toEqual([['a'], ['a']]);
  });

  it('keeps an edit made while syncing', async () => {
    const { cloud, phone, laptop, syncAll } = await pair();
    phone.edit(rename('a', 'one'));
    later();
    await syncGoals(
      {
        ...cloud,
        send: async (goals) => {
          const kept = await cloud.send(goals);
          later();
          phone.edit(rename('a', 'two'));
          return kept;
        },
      },
      phone.device,
    );
    expect(hasUnsent(phone.device.read())).toBe(true);
    await syncAll();
    expect(laptop.texts()).toEqual(['two']);
  });

  it('works with a clock that runs behind or ahead', async () => {
    const { phone, laptop, syncAll } = await pair();
    phone.edit(rename('a', 'behind'), new Date(now - 3_600_000));
    await syncAll();
    expect(laptop.texts()).toEqual(['behind']);
    phone.edit(rename('a', 'ahead'), new Date(now + 3_600_000));
    await syncAll();
    later();
    laptop.edit(rename('a', 'after'));
    await syncAll();
    expect(phone.texts()).toEqual(['after']);
  });

  it('loses nothing when the connection drops', async () => {
    const { cloud, phone, laptop, syncAll } = await pair();
    phone.edit(rename('a', 'offline'));
    const offline = { ...cloud, send: () => Promise.reject(new Error('x')) };
    await expect(syncGoals(offline, phone.device)).rejects.toThrow('x');
    expect(hasUnsent(phone.device.read())).toBe(true);
    await syncAll();
    expect(laptop.texts()).toEqual(['offline']);
  });

  it('sends nothing when nothing changed', async () => {
    const { cloud, phone } = await pair();
    const send = jest.fn(cloud.send);
    await syncGoals({ ...cloud, send }, phone.device);
    expect(send).not.toHaveBeenCalled();
  });
});
