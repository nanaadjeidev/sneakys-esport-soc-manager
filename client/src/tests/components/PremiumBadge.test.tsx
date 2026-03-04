import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { PremiumBadge } from '../../components/shared/PremiumBadge';

describe('PremiumBadge', () => {
  it('renders "Premium" text', () => {
    render(<PremiumBadge />);
    expect(screen.getByText('Premium')).toBeInTheDocument();
  });

  it('has title "Premium Member" for user variant', () => {
    render(<PremiumBadge variant="user" />);
    expect(screen.getByTitle('Premium Member')).toBeInTheDocument();
  });

  it('has title "Premium University" for uni variant', () => {
    render(<PremiumBadge variant="uni" />);
    expect(screen.getByTitle('Premium University')).toBeInTheDocument();
  });

  it('defaults to user variant', () => {
    render(<PremiumBadge />);
    expect(screen.getByTitle('Premium Member')).toBeInTheDocument();
  });

  it('applies custom className', () => {
    const { container } = render(<PremiumBadge className="my-custom-class" />);
    expect(container.firstChild).toHaveClass('my-custom-class');
  });
});
