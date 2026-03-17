import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';
import ErrorBoundary from '../../components/ErrorBoundary';

const ThrowingChild = ({ shouldThrow = false }: { shouldThrow?: boolean }) => {
  if (shouldThrow) {
    throw new Error('test error message');
  }
  return <p>OK</p>;
};

describe('ErrorBoundary', () => {
  // Prevent Vitest/React from printing the expected error stack in the console
  const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

  afterEach(() => {
    consoleSpy.mockClear();
  });

  it('renders children normally when no error is thrown', () => {
    render(
      <ErrorBoundary>
        <ThrowingChild shouldThrow={false} />
      </ErrorBoundary>
    );
    expect(screen.getByText('OK')).toBeInTheDocument();
  });

  it('renders fallback UI when a child component throws during render', () => {
    render(
      <ErrorBoundary>
        <ThrowingChild shouldThrow={true} />
      </ErrorBoundary>
    );
    
    expect(screen.getByText(/Something went wrong/i)).toBeInTheDocument();
    expect(screen.queryByText('test error message')).not.toBeInTheDocument();
  });

  it('fallback UI does not expose the error stack trace', () => {
    render(
      <ErrorBoundary>
        <ThrowingChild shouldThrow={true} />
      </ErrorBoundary>
    );
    
    // Check that common stack trace keywords or the raw error are not present in the body
    const bodyText = document.body.textContent || '';
    expect(bodyText).not.toContain('componentStack');
    expect(bodyText).not.toContain('test error message');
  });
});
