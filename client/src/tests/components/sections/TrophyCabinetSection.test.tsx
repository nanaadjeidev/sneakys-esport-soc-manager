import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import TrophyCabinetSection from '../../../components/university/sections/TrophyCabinetSection';
import type { PageSection, PublicAchievement } from '../../../types/universityProfile';

const baseSection = (config: Record<string, unknown>): PageSection => ({
  section_id: 1,
  uni_id: 1,
  section_type: 'trophy_cabinet',
  position: 0,
  is_visible: true,
  config,
});

const achievements: PublicAchievement[] = [
  {
    achievement_id: 1, uni_id: 1, competition: 'NUEL Winter 2024',
    game_id: 1, game_name: 'Valorant', placement: '1st', season: null,
    team_name: 'Team A', team_id: 1, link_url: null, display_order: 1, is_visible: true,
  },
  {
    achievement_id: 2, uni_id: 1, competition: 'NUEL Spring 2024',
    game_id: 1, game_name: 'Valorant', placement: '2nd', season: null,
    team_name: 'Team B', team_id: 2, link_url: null, display_order: 2, is_visible: true,
  },
  {
    achievement_id: 3, uni_id: 1, competition: 'Local Tournament',
    game_id: 2, game_name: 'CS2', placement: '3rd', season: null,
    team_name: 'Team C', team_id: 3, link_url: null, display_order: 3, is_visible: false,
  },
];

describe('TrophyCabinetSection', () => {
  it('renders nothing when achievements list is empty', () => {
    const { container } = render(
      <TrophyCabinetSection section={baseSection({})} achievements={[]} />
    );
    expect(container.firstChild).toBeNull();
  });

  it('renders visible achievements', () => {
    render(<TrophyCabinetSection section={baseSection({})} achievements={achievements} />);
    expect(screen.getByText('NUEL Winter 2024')).toBeInTheDocument();
    expect(screen.getByText('NUEL Spring 2024')).toBeInTheDocument();
  });

  it('excludes achievements with is_visible = false', () => {
    render(<TrophyCabinetSection section={baseSection({})} achievements={achievements} />);
    expect(screen.queryByText('Local Tournament')).not.toBeInTheDocument();
  });

  it('shows the placement prominently', () => {
    render(<TrophyCabinetSection section={baseSection({})} achievements={achievements} />);
    expect(screen.getByText('1st')).toBeInTheDocument();
    expect(screen.getByText('2nd')).toBeInTheDocument();
  });

  it('renders default title "Trophy Cabinet"', () => {
    render(<TrophyCabinetSection section={baseSection({})} achievements={achievements} />);
    expect(screen.getByText('Trophy Cabinet')).toBeInTheDocument();
  });

  it('renders custom title', () => {
    render(
      <TrophyCabinetSection section={baseSection({ title: 'Our Wins' })} achievements={achievements} />
    );
    expect(screen.getByText('Our Wins')).toBeInTheDocument();
  });

  it('respects limit configuration', () => {
    const manyAchievements: PublicAchievement[] = Array.from({ length: 20 }, (_, i) => ({
      achievement_id: i + 1, uni_id: 1, competition: `Competition ${i + 1}`,
      game_id: 1, game_name: 'Valorant', placement: '1st', season: null,
      team_name: null, team_id: null, link_url: null, display_order: i, is_visible: true,
    }));
    render(<TrophyCabinetSection section={baseSection({ limit: 5 })} achievements={manyAchievements} />);
    // Only 5 competition names should appear
    expect(screen.queryAllByText(/Competition \d+/).length).toBeLessThanOrEqual(5);
  });

  it('shows game name for each achievement', () => {
    render(<TrophyCabinetSection section={baseSection({})} achievements={achievements} />);
    const valorantInstances = screen.getAllByText('Valorant');
    expect(valorantInstances.length).toBeGreaterThan(0);
  });
});
