import { readGoals } from '@/goals/read';

it('keeps only links to websites, whoever saved the goal', () => {
  const links = (urls: string[]) =>
    readGoals([
      {
        id: 'g',
        text: 'Learn guitar',
        createdAt: '2026-12-01T00:00:00.000Z',
        deadline: null,
        tint: 'teal',
        steps: [
          {
            id: 's',
            text: 'Learn G',
            createdAt: '2026-12-01T00:00:00.000Z',
            order: 0,
            resources: urls.map((url, i) => ({ id: `${i}`, title: 'A', url })),
          },
        ],
      },
    ])[0]?.steps?.[0]?.resources?.map(({ url }) => url);
  const good = [
    'https://docs.google.com/document/d/1',
    'http://localhost:8081',
  ];
  expect(
    links([
      ...good,
      'javascript:alert(1)',
      ' javascript:alert(1)//https://a.com',
      'data:text/html,hi',
      'tel:123',
      'file:///etc/hosts',
      'juggle://signed-in?code=1',
    ]),
  ).toEqual(good);
});
