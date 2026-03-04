import { describe, it, expect, vi } from 'vitest';
import { fireEvent } from '@testing-library/react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { GameBadge, GameSelect } from '../../components/shared/GameBadge';
import type { GameOption } from '../../components/shared/GameBadge';

const games: GameOption[] = [
  { game_id: 1, game_name: 'Valorant', image_url: '/icons/valorant.png' },
  { game_id: 2, game_name: 'Overwatch', image_url: null },
];

describe('GameBadge', () => {
  it('renders game name', () => {
    render(<GameBadge game={games[0]} />);
    expect(screen.getByText('Valorant')).toBeInTheDocument();
  });

  it('applies xs size classes', () => {
    const { container } = render(<GameBadge game={games[0]} size="xs" />);
    expect(container.querySelector('img')).toHaveClass('w-3.5');
  });

  it('applies md size classes', () => {
    const { container } = render(<GameBadge game={games[0]} size="md" />);
    expect(container.querySelector('img')).toHaveClass('w-7');
  });

  it('renders game icon img when image_url is set', () => {
    render(<GameBadge game={games[0]} />);
    const img = screen.getByAltText('Valorant');
    expect(img).toBeInTheDocument();
    expect(img).toHaveAttribute('src', '/icons/valorant.png');
  });

  it('renders placeholder span when no image_url', () => {
    render(<GameBadge game={games[1]} />);
    expect(screen.getByText('Overwatch')).toBeInTheDocument();
    expect(screen.queryByAltText('Overwatch')).not.toBeInTheDocument();
  });
});

describe('GameSelect', () => {
  it('renders placeholder when no value selected', () => {
    render(<GameSelect games={games} value="" onChange={() => {}} />);
    expect(screen.getByText('Select a game…')).toBeInTheDocument();
  });

  it('renders selected game name', () => {
    render(<GameSelect games={games} value="1" onChange={() => {}} />);
    expect(screen.getByText('Valorant')).toBeInTheDocument();
  });

  it('opens dropdown on click', async () => {
    const user = userEvent.setup();
    render(<GameSelect games={games} value="" onChange={() => {}} />);
    await user.click(screen.getByRole('button'));
    expect(screen.getByText('Overwatch')).toBeInTheDocument();
  });

  it('calls onChange with game id when option selected', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<GameSelect games={games} value="" onChange={onChange} />);
    await user.click(screen.getByRole('button'));
    // Click the Valorant option (skip the placeholder button)
    const buttons = screen.getAllByRole('button');
    const valorantBtn = buttons.find(b => b.textContent?.includes('Valorant'));
    await user.click(valorantBtn!);
    expect(onChange).toHaveBeenCalledWith('1');
  });

  it('calls onChange with empty string for placeholder option', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<GameSelect games={games} value="1" onChange={onChange} />);
    await user.click(screen.getAllByRole('button')[0]); // open
    const placeholderBtn = screen.getAllByRole('button').find(b => b.textContent === 'Select a game…');
    await user.click(placeholderBtn!);
    expect(onChange).toHaveBeenCalledWith('');
  });

  it('closes dropdown when clicking outside', async () => {
    const user = userEvent.setup();
    render(<GameSelect games={games} value="" onChange={() => {}} />);
    await user.click(screen.getByRole('button'));
    expect(screen.getByText('Overwatch')).toBeInTheDocument();
    fireEvent.mouseDown(document.body);
    expect(screen.queryByText('Overwatch')).not.toBeInTheDocument();
  });

  it('is disabled when disabled prop is true', () => {
    render(<GameSelect games={games} value="" onChange={() => {}} disabled />);
    expect(screen.getByRole('button')).toBeDisabled();
  });

  it('uses custom placeholder', () => {
    render(<GameSelect games={games} value="" onChange={() => {}} placeholder="Pick a game" />);
    expect(screen.getByText('Pick a game')).toBeInTheDocument();
  });
});
