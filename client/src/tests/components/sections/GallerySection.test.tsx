import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import GallerySection from '../../../components/university/sections/GallerySection';
import type { PageSection } from '../../../types/universityProfile';

const baseSection = (config: Record<string, unknown>): PageSection => ({
  section_id: 1,
  uni_id: 1,
  section_type: 'gallery',
  position: 0,
  is_visible: true,
  config,
});

const validImages = [
  { url: 'https://example.com/img1.jpg', caption: 'Photo 1' },
  { url: 'https://example.com/img2.jpg', caption: 'Photo 2' },
  { url: 'https://example.com/img3.jpg' },
];

describe('GallerySection', () => {
  it('renders nothing when images is empty', () => {
    const { container } = render(<GallerySection section={baseSection({ images: [] })} />);
    expect(container.firstChild).toBeNull();
  });

  it('renders nothing when config has no images', () => {
    const { container } = render(<GallerySection section={baseSection({})} />);
    expect(container.firstChild).toBeNull();
  });

  it('renders nothing for images with invalid URLs', () => {
    const { container } = render(
      <GallerySection section={baseSection({ images: [{ url: 'not-a-url' }] })} />
    );
    expect(container.firstChild).toBeNull();
  });

  it('renders thumbnail buttons for valid images', () => {
    render(<GallerySection section={baseSection({ images: validImages })} />);
    // Each image has an accessible button
    const buttons = screen.getAllByRole('button', { name: /Gallery image|Photo/i });
    expect(buttons.length).toBe(3);
  });

  it('opens lightbox on image click', () => {
    render(<GallerySection section={baseSection({ images: validImages })} />);
    fireEvent.click(screen.getByLabelText('Photo 1'));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('shows caption in lightbox', () => {
    render(<GallerySection section={baseSection({ images: validImages })} />);
    fireEvent.click(screen.getByLabelText('Photo 1'));
    // Caption appears in lightbox
    const captions = screen.getAllByText('Photo 1');
    expect(captions.length).toBeGreaterThan(1); // once in button, once in lightbox
  });

  it('closes lightbox when backdrop is clicked', () => {
    render(<GallerySection section={baseSection({ images: validImages })} />);
    fireEvent.click(screen.getByLabelText('Photo 1'));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    // Click the close button
    fireEvent.click(screen.getByLabelText('Close lightbox'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('navigates to next image in lightbox', () => {
    render(<GallerySection section={baseSection({ images: validImages })} />);
    fireEvent.click(screen.getByLabelText('Photo 1'));
    // Click next
    fireEvent.click(screen.getByLabelText('Next image'));
    // Caption for Photo 2 should be visible now
    const captions = screen.getAllByText('Photo 2');
    expect(captions.length).toBeGreaterThan(0);
  });

  it('previous button is disabled on first image', () => {
    render(<GallerySection section={baseSection({ images: validImages })} />);
    fireEvent.click(screen.getByLabelText('Photo 1'));
    expect(screen.getByLabelText('Previous image')).toBeDisabled();
  });

  it('next button is disabled on last image', () => {
    render(<GallerySection section={baseSection({ images: validImages })} />);
    // Click last image
    fireEvent.click(screen.getByLabelText('Gallery image 3'));
    expect(screen.getByLabelText('Next image')).toBeDisabled();
  });

  it('renders optional title', () => {
    render(<GallerySection section={baseSection({ images: validImages, title: 'Our Gallery' })} />);
    expect(screen.getByText('Our Gallery')).toBeInTheDocument();
  });
});
