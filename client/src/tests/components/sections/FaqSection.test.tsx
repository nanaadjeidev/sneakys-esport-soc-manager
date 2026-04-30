import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import FaqSection from '../../../components/university/sections/FaqSection';
import type { PageSection } from '../../../types/universityProfile';

const baseSection = (config: Record<string, unknown>): PageSection => ({
  section_id: 1,
  uni_id: 1,
  section_type: 'faq',
  position: 0,
  is_visible: true,
  config,
});

const items = [
  { question: 'How do I join?', answer: 'Fill in the form on our website.' },
  { question: 'Is it free?', answer: 'Yes, membership is free for students.' },
];

describe('FaqSection', () => {
  it('renders nothing when items is empty', () => {
    const { container } = render(<FaqSection section={baseSection({ items: [] })} />);
    expect(container.firstChild).toBeNull();
  });

  it('renders nothing when config has no items', () => {
    const { container } = render(<FaqSection section={baseSection({})} />);
    expect(container.firstChild).toBeNull();
  });

  it('renders all question buttons', () => {
    render(<FaqSection section={baseSection({ items })} />);
    expect(screen.getByText('How do I join?')).toBeInTheDocument();
    expect(screen.getByText('Is it free?')).toBeInTheDocument();
  });

  it('answers are not visible before clicking', () => {
    render(<FaqSection section={baseSection({ items })} />);
    expect(screen.queryByText('Fill in the form on our website.')).not.toBeInTheDocument();
  });

  it('expands answer on click', () => {
    render(<FaqSection section={baseSection({ items })} />);
    fireEvent.click(screen.getByText('How do I join?'));
    expect(screen.getByText('Fill in the form on our website.')).toBeInTheDocument();
  });

  it('collapses answer on second click', () => {
    render(<FaqSection section={baseSection({ items })} />);
    const btn = screen.getByText('How do I join?');
    fireEvent.click(btn);
    expect(screen.getByText('Fill in the form on our website.')).toBeInTheDocument();
    fireEvent.click(btn);
    expect(screen.queryByText('Fill in the form on our website.')).not.toBeInTheDocument();
  });

  it('only one item is open at a time', () => {
    render(<FaqSection section={baseSection({ items })} />);
    fireEvent.click(screen.getByText('How do I join?'));
    expect(screen.getByText('Fill in the form on our website.')).toBeInTheDocument();
    // Click second item - first should close
    fireEvent.click(screen.getByText('Is it free?'));
    expect(screen.queryByText('Fill in the form on our website.')).not.toBeInTheDocument();
    expect(screen.getByText('Yes, membership is free for students.')).toBeInTheDocument();
  });

  it('renders a custom title', () => {
    render(<FaqSection section={baseSection({ items, title: 'Common Questions' })} />);
    expect(screen.getByText('Common Questions')).toBeInTheDocument();
  });

  it('sets aria-expanded correctly', () => {
    render(<FaqSection section={baseSection({ items })} />);
    const btn = screen.getByText('How do I join?').closest('button')!;
    expect(btn).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(btn);
    expect(btn).toHaveAttribute('aria-expanded', 'true');
  });
});
