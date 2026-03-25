import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import VideoEmbedSection from '../../../components/university/sections/VideoEmbedSection';
import type { PageSection } from '../../../types/universityProfile';

const baseSection = (config: Record<string, unknown>): PageSection => ({
  section_id: 1,
  uni_id: 1,
  section_type: 'video_embed',
  position: 0,
  is_visible: true,
  config,
});

describe('VideoEmbedSection', () => {
  it('renders nothing when video_url is missing', () => {
    const { container } = render(<VideoEmbedSection section={baseSection({})} />);
    expect(container.firstChild).toBeNull();
  });

  it('renders nothing for unrecognised URL', () => {
    const { container } = render(
      <VideoEmbedSection section={baseSection({ video_url: 'https://example.com/video' })} />
    );
    expect(container.firstChild).toBeNull();
  });

  it('renders nothing for a plain invalid string', () => {
    const { container } = render(
      <VideoEmbedSection section={baseSection({ video_url: 'not-a-url' })} />
    );
    expect(container.firstChild).toBeNull();
  });

  it('renders an iframe for a valid YouTube watch URL', () => {
    render(
      <VideoEmbedSection section={baseSection({ video_url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' })} />
    );
    const iframe = screen.getByTitle('Video');
    expect(iframe).toBeInTheDocument();
    expect(iframe.getAttribute('src')).toContain('youtube-nocookie.com/embed/dQw4w9WgXcQ');
  });

  it('renders an iframe for a youtu.be short URL', () => {
    render(
      <VideoEmbedSection section={baseSection({ video_url: 'https://youtu.be/dQw4w9WgXcQ' })} />
    );
    const iframe = screen.getByTitle('Video');
    expect(iframe.getAttribute('src')).toContain('youtube-nocookie.com/embed/dQw4w9WgXcQ');
  });

  it('renders an iframe for a YouTube live URL', () => {
    render(
      <VideoEmbedSection section={baseSection({ video_url: 'https://youtube.com/live/dQw4w9WgXcQ' })} />
    );
    const iframe = screen.getByTitle('Video');
    expect(iframe.getAttribute('src')).toContain('youtube-nocookie.com/embed/dQw4w9WgXcQ');
  });

  it('uses title in iframe title attribute when provided', () => {
    render(
      <VideoEmbedSection section={baseSection({ video_url: 'https://youtu.be/dQw4w9WgXcQ', title: 'Our Highlights' })} />
    );
    expect(screen.getByTitle('Our Highlights')).toBeInTheDocument();
    expect(screen.getByText('Our Highlights')).toBeInTheDocument();
  });

  it('uses youtube-nocookie.com domain (privacy-enhanced mode)', () => {
    render(
      <VideoEmbedSection section={baseSection({ video_url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' })} />
    );
    const iframe = screen.getByTitle('Video');
    expect(iframe.getAttribute('src')).toContain('youtube-nocookie.com');
    expect(iframe.getAttribute('src')).not.toContain('youtube.com/embed');
  });

  it('iframe has sandbox attribute', () => {
    render(
      <VideoEmbedSection section={baseSection({ video_url: 'https://youtu.be/dQw4w9WgXcQ' })} />
    );
    const iframe = screen.getByTitle('Video');
    expect(iframe).toHaveAttribute('sandbox');
  });

  it('rejects YouTube URLs with invalid video IDs (XSS guard)', () => {
    // Video ID must match /^[a-zA-Z0-9_-]{11}$/ - script tags should not produce an embed
    const { container } = render(
      <VideoEmbedSection section={baseSection({ video_url: 'https://www.youtube.com/watch?v=<script>xss' })} />
    );
    expect(container.firstChild).toBeNull();
  });
});
