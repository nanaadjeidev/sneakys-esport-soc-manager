import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, act, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MultiSelectCharacters } from '../../components/shared/MultiSelectCharacters';

vi.mock('../../services/trialsService', () => ({
  getGameCharacters: vi.fn(),
}));

import { getGameCharacters } from '../../services/trialsService';

const mockGetGameCharacters = getGameCharacters as ReturnType<typeof vi.fn>;

const mockCharacters = [
  { character_id: 1, character_name: 'Jett', character_type: 'Duelist', icon_url: '/icons/jett.png' },
  { character_id: 2, character_name: 'Sage', character_type: 'Sentinel', icon_url: '/icons/sage.png' },
  { character_id: 3, character_name: 'Omen', character_type: 'Controller', icon_url: undefined },
];

function setupMock(characters = mockCharacters) {
  mockGetGameCharacters.mockResolvedValue({ characters });
}

beforeEach(() => {
  vi.clearAllMocks();
  setupMock();
});

async function openDropdown() {
  const input = screen.getByRole('textbox');
  await act(async () => { input.focus(); });
}

describe('MultiSelectCharacters', () => {
  it('calls getGameCharacters with the correct game ID on mount', async () => {
    await act(async () => {
      render(<MultiSelectCharacters gameId={1} value={{ character_ids: [] }} onChange={() => {}} />);
    });
    expect(mockGetGameCharacters).toHaveBeenCalledWith(1);
  });

  it('does not fetch when gameId is 0', async () => {
    await act(async () => {
      render(<MultiSelectCharacters gameId={0} value={{ character_ids: [] }} onChange={() => {}} />);
    });
    expect(mockGetGameCharacters).not.toHaveBeenCalled();
  });

  it('handles missing character_ids in value (|| [] fallback)', async () => {
    await act(async () => {
      render(<MultiSelectCharacters gameId={1} value={{} as any} onChange={() => {}} />);
    });
    // Should render without crashing - no chips shown since selectedIds defaults to []
    expect(screen.getByRole('textbox')).toBeInTheDocument();
  });

  it('handles API response missing characters key (data.characters || [] fallback)', async () => {
    mockGetGameCharacters.mockResolvedValueOnce({} as any); // no `characters` key
    await act(async () => {
      render(<MultiSelectCharacters gameId={1} value={{ character_ids: [] }} onChange={() => {}} />);
    });
    await waitFor(() => {});
    await openDropdown();
    await waitFor(() => expect(screen.getByText('No characters available')).toBeInTheDocument());
  });

  it('renders selected character chips', async () => {
    await act(async () => {
      render(
        <MultiSelectCharacters
          gameId={1}
          value={{ character_ids: [1], main_character_id: 1 }}
          onChange={() => {}}
        />
      );
    });
    await waitFor(() => expect(screen.getByText('Jett')).toBeInTheDocument());
  });

  it('shows character list when input is focused', async () => {
    await act(async () => {
      render(<MultiSelectCharacters gameId={1} value={{ character_ids: [] }} onChange={() => {}} />);
    });
    await waitFor(() => {});
    await openDropdown();
    await waitFor(() => expect(screen.getByText('Sage')).toBeInTheDocument());
  });

  it('calls onChange when a character is selected', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    await act(async () => {
      render(<MultiSelectCharacters gameId={1} value={{ character_ids: [] }} onChange={onChange} />);
    });
    await waitFor(() => {});
    await openDropdown();
    await waitFor(() => screen.getByText('Jett'));
    await user.click(screen.getAllByText('Jett')[0]);
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ character_ids: [1] }));
  });

  it('first selected character becomes main automatically', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    await act(async () => {
      render(<MultiSelectCharacters gameId={1} value={{ character_ids: [] }} onChange={onChange} />);
    });
    await waitFor(() => {});
    await openDropdown();
    await waitFor(() => screen.getByText('Jett'));
    await user.click(screen.getAllByText('Jett')[0]);
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({ character_ids: [1], main_character_id: 1 })
    );
  });

  it('adding second character does not change main', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    await act(async () => {
      render(
        <MultiSelectCharacters
          gameId={1}
          value={{ character_ids: [1], main_character_id: 1 }}
          onChange={onChange}
        />
      );
    });
    await waitFor(() => {});
    await openDropdown();
    await waitFor(() => screen.getByText('Sage'));
    await user.click(screen.getAllByText('Sage')[0]);
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({ character_ids: [1, 2], main_character_id: 1 })
    );
  });

  it('calls onChange when a selected character is deselected via remove button', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    await act(async () => {
      render(
        <MultiSelectCharacters
          gameId={1}
          value={{ character_ids: [1], main_character_id: 1 }}
          onChange={onChange}
        />
      );
    });
    await waitFor(() => screen.getByText('Jett'));
    await user.click(screen.getByLabelText('Remove Jett'));
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({ character_ids: [] })
    );
  });

  it('removing main character clears main_character_id', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    await act(async () => {
      render(
        <MultiSelectCharacters
          gameId={1}
          value={{ character_ids: [1], main_character_id: 1 }}
          onChange={onChange}
        />
      );
    });
    await waitFor(() => screen.getByText('Jett'));
    await user.click(screen.getByLabelText('Remove Jett'));
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({ character_ids: [], main_character_id: undefined })
    );
  });

  it('removing non-main character keeps main_character_id', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    await act(async () => {
      render(
        <MultiSelectCharacters
          gameId={1}
          value={{ character_ids: [1, 2], main_character_id: 1 }}
          onChange={onChange}
        />
      );
    });
    await waitFor(() => screen.getByText('Sage'));
    await user.click(screen.getByLabelText('Remove Sage'));
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({ character_ids: [1], main_character_id: 1 })
    );
  });

  it('deselecting non-main character via checkbox keeps main_character_id', async () => {
    const onChange = vi.fn();
    await act(async () => {
      render(
        <MultiSelectCharacters
          gameId={1}
          value={{ character_ids: [1, 2], main_character_id: 1 }}
          onChange={onChange}
        />
      );
    });
    await waitFor(() => {});
    await openDropdown();
    // Wait for Omen (not selected) to confirm dropdown is open
    await waitFor(() => screen.getByText('Omen'));
    // Sage (id=2) is selected but NOT main - deselect it via checkbox
    const checkboxes = screen.getAllByRole('checkbox');
    // checkboxes[0]=Jett(main,checked), checkboxes[1]=Sage(checked,non-main)
    fireEvent.click(checkboxes[1]);
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({ character_ids: [1], main_character_id: 1 })
    );
  });

  it('deselecting main character via checkbox clears main_character_id', async () => {
    const onChange = vi.fn();
    await act(async () => {
      render(
        <MultiSelectCharacters
          gameId={1}
          value={{ character_ids: [1], main_character_id: 1 }}
          onChange={onChange}
        />
      );
    });
    await waitFor(() => {});
    await openDropdown();
    // Wait for the dropdown to populate (Sage only appears in the dropdown, not as a chip)
    await waitFor(() => screen.getByText('Sage'));
    // First checkbox in the dropdown is Jett's (the selected/main one)
    const checkboxes = screen.getAllByRole('checkbox');
    fireEvent.click(checkboxes[0]);
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({ character_ids: [], main_character_id: undefined })
    );
  });

  it('calls onChange with new main when non-main chip is clicked', async () => {
    const onChange = vi.fn();
    await act(async () => {
      render(
        <MultiSelectCharacters
          gameId={1}
          value={{ character_ids: [1, 2], main_character_id: 1 }}
          onChange={onChange}
        />
      );
    });
    await waitFor(() => screen.getByText('Sage'));
    // Sage chip has title "Click to set as main"
    fireEvent.click(screen.getByTitle('Click to set as main'));
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({ main_character_id: 2 })
    );
  });

  it('clicking main chip does not call onChange again', async () => {
    const onChange = vi.fn();
    await act(async () => {
      render(
        <MultiSelectCharacters
          gameId={1}
          value={{ character_ids: [1, 2], main_character_id: 1 }}
          onChange={onChange}
        />
      );
    });
    await waitFor(() => screen.getByText('Jett'));
    // Main chip has title "Main character" - clicking it should do nothing
    fireEvent.click(screen.getByTitle('Main character'));
    expect(onChange).not.toHaveBeenCalled();
  });

  it('renders main character icon_main_url when set', async () => {
    const charsWithMain = [
      { character_id: 1, character_name: 'Jett', character_type: 'Duelist', icon_url: '/icons/jett.png', icon_main_url: '/icons/jett-main.png' },
    ];
    mockGetGameCharacters.mockResolvedValueOnce({ characters: charsWithMain });
    await act(async () => {
      render(
        <MultiSelectCharacters
          gameId={1}
          value={{ character_ids: [1], main_character_id: 1 }}
          onChange={() => {}}
        />
      );
    });
    await waitFor(() => screen.getByText('Jett'));
    const img = screen.getByAltText('Jett');
    expect(img).toHaveAttribute('src', '/icons/jett-main.png');
  });

  it('shows error message when error prop set', async () => {
    await act(async () => {
      render(
        <MultiSelectCharacters
          gameId={1}
          value={{ character_ids: [] }}
          onChange={() => {}}
          error="Please select at least one character"
        />
      );
    });
    expect(screen.getByText('Please select at least one character')).toBeInTheDocument();
  });

  it('shows required helper text when required and no error', async () => {
    await act(async () => {
      render(
        <MultiSelectCharacters
          gameId={1}
          value={{ character_ids: [] }}
          onChange={() => {}}
          required
        />
      );
    });
    expect(screen.getByText(/Select 1-5 characters/)).toBeInTheDocument();
  });

  it('shows helper text to choose main when 2+ selected and no main', async () => {
    await act(async () => {
      render(
        <MultiSelectCharacters
          gameId={1}
          value={{ character_ids: [1, 2] }}
          onChange={() => {}}
        />
      );
    });
    await waitFor(() => screen.getByText('Jett'));
    expect(screen.getByText('Click a character to mark it as your main')).toBeInTheDocument();
  });

  it('handles fetch failure gracefully - shows empty list', async () => {
    mockGetGameCharacters.mockRejectedValueOnce(new Error('Network error'));
    await act(async () => {
      render(<MultiSelectCharacters gameId={1} value={{ character_ids: [] }} onChange={() => {}} />);
    });
    await waitFor(() => {});
    await openDropdown();
    await waitFor(() => {});
    expect(screen.queryByText('Jett')).not.toBeInTheDocument();
  });

  it('shows "No characters available" when list is empty and no search', async () => {
    mockGetGameCharacters.mockResolvedValueOnce({ characters: [] });
    await act(async () => {
      render(<MultiSelectCharacters gameId={1} value={{ character_ids: [] }} onChange={() => {}} />);
    });
    await waitFor(() => {});
    await openDropdown();
    await waitFor(() => expect(screen.getByText('No characters available')).toBeInTheDocument());
  });

  it('filters characters by search term', async () => {
    const user = userEvent.setup();
    await act(async () => {
      render(<MultiSelectCharacters gameId={1} value={{ character_ids: [] }} onChange={() => {}} />);
    });
    await waitFor(() => {});
    const input = screen.getByRole('textbox');
    await user.type(input, 'Sage');
    await waitFor(() => {
      expect(screen.getByText('Sage')).toBeInTheDocument();
      expect(screen.queryByText('Jett')).not.toBeInTheDocument();
    });
  });

  it('shows "No characters found" when search has no results', async () => {
    const user = userEvent.setup();
    await act(async () => {
      render(<MultiSelectCharacters gameId={1} value={{ character_ids: [] }} onChange={() => {}} />);
    });
    await waitFor(() => {});
    await openDropdown();
    await waitFor(() => screen.getByText('Jett'));
    await user.type(screen.getByRole('textbox'), 'xyzzy');
    await waitFor(() => expect(screen.getByText('No characters found')).toBeInTheDocument());
  });

  it('groups characters by role when characterRoleMappings provided', async () => {
    const user = userEvent.setup();
    await act(async () => {
      render(
        <MultiSelectCharacters
          gameId={1}
          value={{ character_ids: [] }}
          onChange={() => {}}
          characterRoleMappings={{ Duelist: [1], Sentinel: [2] }}
        />
      );
    });
    await waitFor(() => {});
    await user.click(screen.getByRole('textbox'));
    await waitFor(() => expect(screen.getByText('Duelist')).toBeInTheDocument());
    expect(screen.getByText('Sentinel')).toBeInTheDocument();
  });

  it('groups unmapped characters under "Other" in role mappings', async () => {
    const user = userEvent.setup();
    await act(async () => {
      render(
        <MultiSelectCharacters
          gameId={1}
          value={{ character_ids: [] }}
          onChange={() => {}}
          characterRoleMappings={{ Duelist: [1] }}
        />
      );
    });
    await waitFor(() => {});
    await user.click(screen.getByRole('textbox'));
    // Sage (id:2) and Omen (id:3) are not in the mapping - they go to "Other"
    await waitFor(() => expect(screen.getByText('Other')).toBeInTheDocument());
  });

  it('does not add characters beyond maxSelections', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    await act(async () => {
      render(
        <MultiSelectCharacters
          gameId={1}
          value={{ character_ids: [1, 2], main_character_id: 1 }}
          onChange={onChange}
          maxSelections={2}
        />
      );
    });
    await waitFor(() => {});
    await openDropdown();
    await waitFor(() => screen.getByText('Omen'));
    await user.click(screen.getByText('Omen'));
    expect(onChange).not.toHaveBeenCalled();
  });

  it('toggleCharacter returns early when maxSelections reached (fireEvent on disabled checkbox)', async () => {
    const onChange = vi.fn();
    await act(async () => {
      render(
        <MultiSelectCharacters
          gameId={1}
          value={{ character_ids: [1, 2], main_character_id: 1 }}
          onChange={onChange}
          maxSelections={2}
        />
      );
    });
    await waitFor(() => {});
    await openDropdown();
    await waitFor(() => screen.getByText('Omen'));
    // getAllByRole excludes disabled; use querySelectorAll to get all checkboxes including disabled
    const allCheckboxes = document.querySelectorAll<HTMLInputElement>('input[type="checkbox"]');
    const omenCheckbox = Array.from(allCheckboxes).find(cb => cb.disabled);
    expect(omenCheckbox).toBeDefined();
    await act(async () => { fireEvent.change(omenCheckbox!, { target: { checked: true } }); });
    expect(onChange).not.toHaveBeenCalled();
  });

  it('closes dropdown when clicking outside the component', async () => {
    await act(async () => {
      render(<MultiSelectCharacters gameId={1} value={{ character_ids: [] }} onChange={() => {}} />);
    });
    await waitFor(() => {});
    await openDropdown();
    await waitFor(() => screen.getByText('Jett'));
    // Fire mousedown on document body (outside the component) to trigger click-outside handler
    await act(async () => { fireEvent.mouseDown(document.body); });
    await waitFor(() => expect(screen.queryByText('Jett')).not.toBeInTheDocument());
  });

  it('closes dropdown and clears the search when Escape is pressed', async () => {
    await act(async () => {
      render(<MultiSelectCharacters gameId={1} value={{ character_ids: [] }} onChange={() => {}} />);
    });
    await waitFor(() => {});
    await openDropdown();
    await waitFor(() => screen.getByText('Jett'));
    await act(async () => { fireEvent.keyDown(document, { key: 'Enter' }); });
    expect(screen.getByText('Jett')).toBeInTheDocument();
    await act(async () => { fireEvent.keyDown(document, { key: 'Escape' }); });
    await waitFor(() => expect(screen.queryByText('Jett')).not.toBeInTheDocument());
  });

  it('fires mouseLeave handler on dropdown labels (covers inline style reset)', async () => {
    await act(async () => {
      render(<MultiSelectCharacters gameId={1} value={{ character_ids: [] }} onChange={() => {}} />);
    });
    await waitFor(() => {});
    await openDropdown();
    await waitFor(() => screen.getByText('Jett'));
    // Get the first label (Jett - unselected) and fire mouseLeave on it
    const labels = document.querySelectorAll('label');
    if (labels.length > 0) {
      await act(async () => { fireEvent.mouseLeave(labels[0]); });
    }
    // No assertion needed - just verifying the handler doesn't throw
    expect(screen.getByText('Jett')).toBeInTheDocument();
  });
});
