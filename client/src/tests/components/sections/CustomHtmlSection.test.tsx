import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import CustomHtmlSection from '../../../components/university/sections/CustomHtmlSection';
import type { PageSection } from '../../../types/universityProfile';

const baseSection = (config: Record<string, unknown>): PageSection => ({
  section_id: 1,
  uni_id: 1,
  section_type: 'custom_html',
  position: 0,
  is_visible: true,
  config,
});

describe('CustomHtmlSection', () => {
  it('renders nothing when isPremium is false', () => {
    const { container } = render(
      <CustomHtmlSection section={baseSection({ html: '<p>Hello</p>' })} isPremium={false} />
    );
    expect(container.firstChild).toBeNull();
  });

  it('renders nothing when html is empty even for premium', () => {
    const { container } = render(
      <CustomHtmlSection section={baseSection({ html: '   ' })} isPremium={true} />
    );
    expect(container.firstChild).toBeNull();
  });

  it('renders an iframe for premium with html content', () => {
    render(
      <CustomHtmlSection section={baseSection({ html: '<p>Hello</p>' })} isPremium={true} />
    );
    const iframe = screen.getByTitle('Custom content');
    expect(iframe).toBeInTheDocument();
    expect(iframe.tagName).toBe('IFRAME');
  });

  it('uses srcDoc attribute (not src)', () => {
    render(
      <CustomHtmlSection section={baseSection({ html: '<p>Test</p>' })} isPremium={true} />
    );
    const iframe = screen.getByTitle('Custom content');
    expect(iframe).toHaveAttribute('srcdoc');
    expect(iframe).not.toHaveAttribute('src');
  });

  it('sandbox does NOT include allow-same-origin', () => {
    render(
      <CustomHtmlSection section={baseSection({ html: '<p>Test</p>' })} isPremium={true} />
    );
    const iframe = screen.getByTitle('Custom content');
    const sandbox = iframe.getAttribute('sandbox') || '';
    expect(sandbox).not.toContain('allow-same-origin');
  });

  it('clamps height to minimum of 100', () => {
    render(
      <CustomHtmlSection section={baseSection({ html: '<p>Test</p>', height: 50 })} isPremium={true} />
    );
    const iframe = screen.getByTitle('Custom content');
    expect(iframe.getAttribute('height')).toBe('100');
  });

  it('clamps height to maximum of 1200', () => {
    render(
      <CustomHtmlSection section={baseSection({ html: '<p>Test</p>', height: 9999 })} isPremium={true} />
    );
    const iframe = screen.getByTitle('Custom content');
    expect(iframe.getAttribute('height')).toBe('1200');
  });

  it('defaults height to 300 when not set', () => {
    render(
      <CustomHtmlSection section={baseSection({ html: '<p>Test</p>' })} isPremium={true} />
    );
    const iframe = screen.getByTitle('Custom content');
    expect(iframe.getAttribute('height')).toBe('300');
  });

  it('renders title as heading text and iframe title', () => {
    render(
      <CustomHtmlSection section={baseSection({ html: '<p>Test</p>', title: 'My Widget' })} isPremium={true} />
    );
    expect(screen.getByText('My Widget')).toBeInTheDocument();
    expect(screen.getByTitle('My Widget')).toBeInTheDocument();
  });
});
