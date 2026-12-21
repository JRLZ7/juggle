import {
  linkHost,
  linkTitle,
  parseLink,
  resourceKind,
  resourceTitle,
  suggestedPlaceholders,
} from '@/goals/resources';

describe('parseLink', () => {
  it('keeps a full link', () => {
    expect(parseLink(' https://arxiv.org/abs/2101.00001 ')).toBe(
      'https://arxiv.org/abs/2101.00001',
    );
  });

  it('adds https to a bare domain', () => {
    expect(parseLink('docs.google.com/document/d/abc')).toBe(
      'https://docs.google.com/document/d/abc',
    );
  });

  it('rejects words, spaces and hosts without a dot', () => {
    expect(parseLink('Meeting notes')).toBeNull();
    expect(parseLink('notes')).toBeNull();
    expect(parseLink('')).toBeNull();
    expect(parseLink('https://.com')).toBeNull();
  });
});

describe('resourceKind', () => {
  it('tells Google files apart', () => {
    expect(resourceKind('https://docs.google.com/document/d/1/edit')).toBe(
      'google-doc',
    );
    expect(resourceKind('https://docs.google.com/spreadsheets/d/1')).toBe(
      'google-sheet',
    );
    expect(resourceKind('https://docs.google.com/presentation/d/1')).toBe(
      'google-slides',
    );
    expect(resourceKind('https://drive.google.com/file/d/1/view')).toBe(
      'google-drive',
    );
  });

  it('knows Notability, arXiv, YouTube and GitHub', () => {
    expect(resourceKind('https://notability.com/n/abc')).toBe('notability');
    expect(resourceKind('https://www.arxiv.org/abs/1')).toBe('arxiv');
    expect(resourceKind('https://youtu.be/xyz')).toBe('youtube');
    expect(resourceKind('https://www.youtube.com/watch?v=1')).toBe('youtube');
    expect(resourceKind('https://github.com/a/b')).toBe('github');
  });

  it('falls back to a plain link', () => {
    expect(resourceKind('https://example.com/a')).toBe('link');
    expect(resourceKind('https://notgithub.com/a/b')).toBe('link');
  });
});

describe('linkTitle', () => {
  it('names links by what they are', () => {
    expect(linkTitle('https://docs.google.com/document/d/1/edit')).toBe(
      'Google Doc',
    );
    expect(linkTitle('https://arxiv.org/abs/2101.12345v2')).toBe(
      'arXiv 2101.12345v2',
    );
    expect(linkTitle('https://arxiv.org/pdf/2101.12345.pdf')).toBe(
      'arXiv 2101.12345',
    );
    expect(linkTitle('https://github.com/expo/expo/tree/main')).toBe(
      'expo/expo',
    );
    expect(linkTitle('https://www.example.com/blog?id=2')).toBe('example.com');
  });

  it('reads the host without www', () => {
    expect(linkHost('https://WWW.Example.com:8080/x')).toBe('example.com');
    expect(linkHost('nope')).toBeNull();
  });
});

describe('resourceTitle', () => {
  it('prefers the given title', () => {
    expect(
      resourceTitle({ id: 'r', title: ' Notes ', url: 'https://a.com' }),
    ).toBe('Notes');
    expect(resourceTitle({ id: 'r', url: 'https://a.com' })).toBe('a.com');
    expect(resourceTitle({ id: 'r', title: 'Meeting notes' })).toBe(
      'Meeting notes',
    );
  });
});

describe('suggestedPlaceholders', () => {
  it('suggests from the step wording', () => {
    expect(suggestedPlaceholders('Call Prof. Lee about the project')).toEqual([
      'Meeting notes',
    ]);
    expect(suggestedPlaceholders('Read the CICY paper')).toEqual([
      'Paper link',
    ]);
    expect(suggestedPlaceholders('Draft the essay intro')).toEqual([
      'Draft doc',
    ]);
    expect(suggestedPlaceholders('Make slides for the presentation')).toEqual([
      'Slides',
    ]);
  });

  it('can suggest several, in a fixed order', () => {
    expect(suggestedPlaceholders('Write slides after the meeting')).toEqual([
      'Meeting notes',
      'Draft doc',
      'Slides',
    ]);
  });

  it('matches whole words only', () => {
    expect(suggestedPlaceholders('Recall the bread recipe')).toEqual([]);
    expect(suggestedPlaceholders('Install Python')).toEqual([]);
  });

  it('leaves out ones the step already has', () => {
    expect(
      suggestedPlaceholders('Meeting with the team', [
        { id: 'r', title: 'meeting notes' },
      ]),
    ).toEqual([]);
  });
});
