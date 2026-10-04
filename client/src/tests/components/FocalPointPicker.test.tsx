import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import FocalPointPicker from '../../components/shared/FocalPointPicker';

function renderPicker(props: Partial<React.ComponentProps<typeof FocalPointPicker>> = {}) {
  const onChange = vi.fn();
  const utils = render(<FocalPointPicker imageUrl="/banner.png" focalX={50} focalY={25} onChange={onChange} {...props} />);
  const viewfinder = utils.container.querySelector('[style*="crosshair"]') as HTMLElement;
  viewfinder.getBoundingClientRect = () => ({ left: 100, top: 50, width: 200, height: 100, right: 300, bottom: 150, x: 100, y: 50, toJSON: () => ({}) });
  return { onChange, viewfinder };
}

beforeEach(() => vi.clearAllMocks());

describe('FocalPointPicker', () => {
  it('shows the current focal point and desktop ratio by default', () => {
    renderPicker();
    expect(screen.getByText(/50%, 25%/)).toBeInTheDocument();
    expect(screen.getByText('4:1')).toBeInTheDocument();
  });

  it('switches to the mobile aspect ratio', () => {
    renderPicker({ mobileAspect: [2, 1] });
    fireEvent.click(screen.getByRole('button', { name: 'Mobile' }));
    expect(screen.getByText('2:1')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Desktop' }));
    expect(screen.getByText('4:1')).toBeInTheDocument();
  });

  it('resizes the preview', () => {
    const { viewfinder } = renderPicker();
    fireEvent.click(screen.getByRole('button', { name: 'SM' }));
    expect(viewfinder.parentElement!.style.width).toBe('40%');
    fireEvent.click(screen.getByRole('button', { name: 'MD' }));
    expect(viewfinder.parentElement!.style.width).toBe('70%');
  });

  it('sets the focal point on click and while dragging, clamped to 0-100', () => {
    const { onChange, viewfinder } = renderPicker();
    fireEvent.mouseDown(viewfinder, { clientX: 150, clientY: 75 });
    expect(onChange).toHaveBeenLastCalledWith(25, 25);
    fireEvent.mouseMove(viewfinder, { clientX: 400, clientY: 0 });
    expect(onChange).toHaveBeenLastCalledWith(100, 0);
    fireEvent.mouseUp(viewfinder);
    fireEvent.mouseMove(viewfinder, { clientX: 200, clientY: 100 });
    expect(onChange).toHaveBeenCalledTimes(2);
  });

  it('stops dragging when the pointer leaves', () => {
    const { onChange, viewfinder } = renderPicker();
    fireEvent.mouseDown(viewfinder, { clientX: 150, clientY: 75 });
    fireEvent.mouseLeave(viewfinder);
    fireEvent.mouseMove(viewfinder, { clientX: 200, clientY: 100 });
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('supports touch', () => {
    const { onChange, viewfinder } = renderPicker();
    fireEvent.touchStart(viewfinder, { touches: [{ clientX: 300, clientY: 150 }] });
    expect(onChange).toHaveBeenLastCalledWith(100, 100);
    fireEvent.touchMove(viewfinder, { touches: [{ clientX: 100, clientY: 50 }] });
    expect(onChange).toHaveBeenLastCalledWith(0, 0);
  });
});
