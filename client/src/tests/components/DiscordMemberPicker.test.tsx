import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import DiscordMemberPicker from '../../components/committee/DiscordMemberPicker';

vi.mock('../../services/committeeService', () => ({
  getTrialDiscordRoles: vi.fn(),
  searchTrialDiscordMembers: vi.fn(),
}));

import { getTrialDiscordRoles, searchTrialDiscordMembers } from '../../services/committeeService';

const mockRoles = getTrialDiscordRoles as ReturnType<typeof vi.fn>;
const mockSearch = searchTrialDiscordMembers as ReturnType<typeof vi.fn>;

const alpha = { id: '1', username: 'alpha', display_name: 'Alpha', avatar_url: '/a.png', already_added: false, has_platform_account: true };
const bravo = { id: '2', username: 'bravo', display_name: 'Bravo', avatar_url: '/b.png', already_added: false, has_platform_account: false };
const charlie = { id: '3', username: 'charlie', display_name: 'Charlie', avatar_url: '/c.png', already_added: true, has_platform_account: false };

beforeEach(() => {
  vi.clearAllMocks();
  mockRoles.mockResolvedValue({ roles: [{ id: 'r1', name: 'Valorant', color: '#f00', position: 1 }] });
  mockSearch.mockResolvedValue({ members: [alpha, bravo, charlie], total: 3, truncated: false });
});

function renderPicker(selected = [] as typeof alpha[], onChange = vi.fn()) {
  render(<DiscordMemberPicker uniId={5} trialSessionId={9} selected={selected} onChange={onChange} />);
  return onChange;
}

describe('DiscordMemberPicker', () => {
  it('loads roles and members for the trial', async () => {
    renderPicker();
    expect(await screen.findByText('Alpha')).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Valorant' })).toBeInTheDocument();
    expect(mockSearch).toHaveBeenCalledWith(5, 9, { q: '', roleId: null });
  });

  it('re-queries with the role filter', async () => {
    renderPicker();
    await screen.findByText('Alpha');
    await waitFor(() => expect(screen.getByRole('option', { name: 'Valorant' })).toBeInTheDocument());
    fireEvent.change(screen.getByLabelText('Filter by Discord role'), { target: { value: 'r1' } });
    await waitFor(() => expect(mockSearch).toHaveBeenLastCalledWith(5, 9, { q: '', roleId: 'r1' }));
  });

  it('disables members already on the trial', async () => {
    renderPicker();
    await screen.findByText('Charlie');
    const checkboxes = screen.getAllByRole('checkbox');
    expect(checkboxes[2]).toBeDisabled();
    expect(screen.getByText('On trial')).toBeInTheDocument();
  });

  it('toggles a member into the selection', async () => {
    const onChange = renderPicker();
    await screen.findByText('Alpha');
    fireEvent.click(screen.getAllByRole('checkbox')[0]);
    expect(onChange).toHaveBeenCalledWith([alpha]);
  });

  it('selects all shown members except those already added', async () => {
    const onChange = renderPicker();
    await screen.findByText('Alpha');
    fireEvent.click(screen.getByRole('button', { name: 'Select all shown' }));
    expect(onChange).toHaveBeenCalledWith([alpha, bravo]);
  });

  it('removes a selected member via its chip', async () => {
    const onChange = renderPicker([alpha]);
    await screen.findByText('Bravo');
    fireEvent.click(screen.getByRole('button', { name: 'Remove Alpha' }));
    expect(onChange).toHaveBeenCalledWith([]);
  });

  it('explains why members could not be loaded', async () => {
    mockSearch.mockRejectedValue(new Error('No Discord server is linked to this society.'));
    renderPicker();
    expect(await screen.findByRole('alert')).toHaveTextContent('No Discord server is linked');
  });
});
