import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import AlumniSection from '../../../components/university/sections/AlumniSection';
import type { PageSection } from '../../../types/universityProfile';

const baseSection = (config: Record<string, unknown>): PageSection => ({
  section_id: 1,
  uni_id: 1,
  section_type: 'alumni',
  position: 0,
  is_visible: true,
  config,
});

const entries = [
  { name: 'Alice Smith', role: 'Former President', years: '2021–2023', achievement: 'Built the society from scratch.' },
  { name: 'Bob Jones', role: 'Former Captain', years: '2022–2024', link_url: 'https://example.com/bob' },
];

describe('AlumniSection', () => {
  it('renders nothing when entries is empty', () => {
    const { container } = render(<AlumniSection section={baseSection({ entries: [] })} />);
    expect(container.firstChild).toBeNull();
  });

  it('renders nothing when config has no entries', () => {
    const { container } = render(<AlumniSection section={baseSection({})} />);
    expect(container.firstChild).toBeNull();
  });

  it('renders each entry name', () => {
    render(<AlumniSection section={baseSection({ entries })} />);
    expect(screen.getByText('Alice Smith')).toBeInTheDocument();
    expect(screen.getByText('Bob Jones')).toBeInTheDocument();
  });

  it('renders role and years', () => {
    render(<AlumniSection section={baseSection({ entries })} />);
    expect(screen.getByText('Former President')).toBeInTheDocument();
    expect(screen.getByText('2021–2023')).toBeInTheDocument();
  });

  it('renders achievement text', () => {
    render(<AlumniSection section={baseSection({ entries })} />);
    expect(screen.getByText('Built the society from scratch.')).toBeInTheDocument();
  });

  it('renders a link for entries with link_url', () => {
    render(<AlumniSection section={baseSection({ entries })} />);
    const link = screen.getByRole('link', { name: /bob jones/i });
    expect(link).toHaveAttribute('href', 'https://example.com/bob');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('does not render a link for entries without link_url', () => {
    render(<AlumniSection section={baseSection({ entries })} />);
    // Alice has no link — her card should not be an anchor element
    const aliceCard = screen.getByText('Alice Smith').closest('a');
    expect(aliceCard).toBeNull();
  });

  it('renders default title "Alumni"', () => {
    render(<AlumniSection section={baseSection({ entries })} />);
    expect(screen.getByText('Alumni')).toBeInTheDocument();
  });

  it('renders custom title', () => {
    render(<AlumniSection section={baseSection({ entries, title: 'Hall of Fame' })} />);
    expect(screen.getByText('Hall of Fame')).toBeInTheDocument();
  });

  it('sanitises unsafe link_url (non-http scheme renders as #)', () => {
    const unsafeEntry = [{ name: 'Hacker', link_url: 'javascript:alert(1)' }];
    render(<AlumniSection section={baseSection({ entries: unsafeEntry })} />);
    const link = screen.getByRole('link');
    expect(link.getAttribute('href')).toBe('#');
  });
});
