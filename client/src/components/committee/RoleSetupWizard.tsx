import { useState } from 'react';
import homeTheme from '../../config/homeTheme';
import { bulkCreateRoles, dismissRoleSetup, type BulkRoleEntry } from '../../services/committeeService';

interface RoleSetupWizardProps {
  uniId: number;
  onComplete: () => void;
}

interface PresetRole {
  id: string;
  name: string;
  description: string;
  order: number;
  permissions: string[];
  category: 'core' | 'game';
}

const PERMISSION_LABELS: Record<string, string> = {
  admin:           'Full admin access',
  manage_members:  'Manage members',
  manage_teams:    'Manage teams & trials',
  manage_events:   'Manage events',
  manage_welfare:  'Manage welfare',
  manage_tasks:    'Manage tasks',
  manage_meetings: 'Manage meetings',
};

const PRESET_ROLES: PresetRole[] = [
  { id: 'vice_president',  name: 'Vice President',              description: 'Deputy to the President',                       order: 2,  permissions: ['admin'],                               category: 'core' },
  { id: 'secretary',       name: 'Secretary',                   description: 'Manages committee admin and communications',     order: 3,  permissions: ['manage_members', 'manage_tasks'],      category: 'core' },
  { id: 'treasurer',       name: 'Treasurer',                   description: 'Manages society finances',                       order: 4,  permissions: [],                                      category: 'core' },
  { id: 'welfare',         name: 'Welfare Officer',             description: 'Supports member wellbeing and welfare cases',    order: 5,  permissions: ['manage_welfare'],                      category: 'core' },
  { id: 'events',          name: 'Events Coordinator',          description: 'Plans and manages society events',               order: 6,  permissions: ['manage_events'],                       category: 'core' },
  { id: 'social_media',    name: 'Social Media Manager',        description: 'Manages social media presence',                  order: 7,  permissions: [],                                      category: 'core' },
  { id: 'esports_lead',    name: 'Esports Lead',                description: 'Oversees all competitive teams and trials',      order: 8,  permissions: ['manage_teams'],                        category: 'core' },
  { id: 'rep_valorant',    name: 'Valorant Representative',     description: 'Manages Valorant teams and trials',              order: 10, permissions: ['manage_teams'],                        category: 'game' },
  { id: 'rep_lol',         name: 'League of Legends Rep',       description: 'Manages LoL teams and trials',                  order: 11, permissions: ['manage_teams'],                        category: 'game' },
  { id: 'rep_ow2',         name: 'Overwatch 2 Rep',             description: 'Manages Overwatch 2 teams and trials',           order: 12, permissions: ['manage_teams'],                        category: 'game' },
  { id: 'rep_cs2',         name: 'CS2 Representative',          description: 'Manages CS2 teams and trials',                  order: 13, permissions: ['manage_teams'],                        category: 'game' },
  { id: 'rep_rl',          name: 'Rocket League Rep',           description: 'Manages Rocket League teams and trials',         order: 14, permissions: ['manage_teams'],                        category: 'game' },
  { id: 'rep_fifa',        name: 'EA FC Rep',                   description: 'Manages EA FC / FIFA teams and trials',          order: 15, permissions: ['manage_teams'],                        category: 'game' },
  { id: 'rep_r6',          name: 'Rainbow Six Siege Rep',       description: 'Manages R6 Siege teams and trials',             order: 16, permissions: ['manage_teams'],                        category: 'game' },
  { id: 'rep_fortnite',    name: 'Fortnite Representative',     description: 'Manages Fortnite teams and trials',              order: 17, permissions: ['manage_teams'],                        category: 'game' },
];

const DEFAULT_SELECTED = new Set(['vice_president', 'secretary', 'treasurer', 'welfare', 'events', 'social_media', 'esports_lead']);

const RoleSetupWizard = ({ uniId, onComplete }: RoleSetupWizardProps) => {
  const [selected, setSelected] = useState<Set<string>>(new Set(DEFAULT_SELECTED));
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggle = (id: string) => {
    setSelected(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const handleCreate = async () => {
    const toCreate = PRESET_ROLES.filter(r => selected.has(r.id));
    if (!toCreate.length) {
      handleDismiss();
      return;
    }
    setIsSubmitting(true);
    setError(null);
    try {
      const roles: BulkRoleEntry[] = toCreate.map(r => ({
        role_name: r.name,
        role_description: r.description,
        role_order: r.order,
        permissions: r.permissions,
      }));
      await bulkCreateRoles(uniId, roles);
      onComplete();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create roles');
      setIsSubmitting(false);
    }
  };

  const handleDismiss = async () => {
    setIsSubmitting(true);
    try {
      await dismissRoleSetup(uniId);
    } catch {
      // Non-critical
    }
    onComplete();
  };

  const coreRoles = PRESET_ROLES.filter(r => r.category === 'core');
  const gameRoles = PRESET_ROLES.filter(r => r.category === 'game');

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center p-4 pt-8 sm:pt-16 overflow-y-auto">
      <div className="absolute inset-0 bg-black bg-opacity-60" />

      <div
        className="relative w-full max-w-2xl rounded-xl border shadow-2xl flex flex-col"
        style={{
          backgroundColor: homeTheme.background.primary,
          borderColor: `${homeTheme.accents.primary}44`,
        }}
      >
        {/* Header */}
        <div
          className="p-6 pb-4 border-b"
          style={{ borderColor: `${homeTheme.accents.primary}22` }}
        >
          <h2 className="text-xl font-bold mb-1" style={{ color: homeTheme.text.primary }}>
            Set up your committee roles
          </h2>
          <p className="text-sm" style={{ color: homeTheme.text.secondary }}>
            Select the roles you want to create. Names, descriptions, and permissions can all be edited afterwards in the Roles tab.
          </p>
        </div>

        <div className="p-6 space-y-6 overflow-y-auto max-h-[60vh]">
          {error && (
            <div className="p-3 rounded-lg text-sm" style={{ backgroundColor: '#ff000018', color: '#ff6666', border: '1px solid #ff000033' }}>
              {error}
            </div>
          )}

          {/* Core roles */}
          <section>
            <p className="text-xs font-semibold uppercase tracking-wider mb-3" style={{ color: homeTheme.text.muted }}>
              Core committee roles
            </p>
            <div className="space-y-2">
              {coreRoles.map(role => (
                <RoleRow key={role.id} role={role} checked={selected.has(role.id)} onToggle={() => toggle(role.id)} />
              ))}
            </div>
          </section>

          {/* Game reps */}
          <section>
            <p className="text-xs font-semibold uppercase tracking-wider mb-3" style={{ color: homeTheme.text.muted }}>
              Game representatives
            </p>
            <div className="space-y-2">
              {gameRoles.map(role => (
                <RoleRow key={role.id} role={role} checked={selected.has(role.id)} onToggle={() => toggle(role.id)} />
              ))}
            </div>
          </section>
        </div>

        {/* Footer */}
        <div
          className="p-6 pt-4 border-t flex flex-col sm:flex-row gap-3"
          style={{ borderColor: `${homeTheme.accents.primary}22` }}
        >
          <button
            onClick={handleDismiss}
            disabled={isSubmitting}
            className="sm:flex-1 px-4 py-2.5 rounded-lg text-sm border transition-colors disabled:opacity-50"
            style={{
              backgroundColor: homeTheme.background.secondary,
              borderColor: `${homeTheme.accents.primary}33`,
              color: homeTheme.text.secondary,
            }}
          >
            Skip for now
          </button>
          <button
            onClick={handleCreate}
            disabled={isSubmitting}
            className="sm:flex-[2] px-4 py-2.5 rounded-lg text-sm font-medium transition-all disabled:opacity-50"
            style={{
              background: `linear-gradient(135deg, ${homeTheme.accents.primary}, ${homeTheme.accents.secondary})`,
              color: '#fff',
            }}
          >
            {isSubmitting
              ? 'Creating roles...'
              : selected.size === 0
              ? 'Continue without roles'
              : `Create ${selected.size} role${selected.size !== 1 ? 's' : ''}`}
          </button>
        </div>
      </div>
    </div>
  );
};

interface RoleRowProps {
  role: PresetRole;
  checked: boolean;
  onToggle: () => void;
}

const RoleRow = ({ role, checked, onToggle }: RoleRowProps) => (
  <label
    className="flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition-colors"
    style={{
      backgroundColor: checked ? `${homeTheme.accents.primary}0d` : homeTheme.background.secondary,
      borderColor: checked ? `${homeTheme.accents.primary}55` : `${homeTheme.accents.primary}22`,
    }}
  >
    <input
      type="checkbox"
      checked={checked}
      onChange={onToggle}
      className="mt-0.5 h-4 w-4 shrink-0"
    />
    <div className="flex-1 min-w-0">
      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-sm font-medium" style={{ color: homeTheme.text.primary }}>
          {role.name}
        </span>
        {role.permissions.length > 0 && (
          <div className="flex gap-1 flex-wrap">
            {role.permissions.map(p => (
              <span
                key={p}
                className="text-xs px-1.5 py-0.5 rounded"
                style={{ backgroundColor: `${homeTheme.accents.primary}22`, color: homeTheme.accents.primary }}
              >
                {PERMISSION_LABELS[p] ?? p}
              </span>
            ))}
          </div>
        )}
      </div>
      <p className="text-xs mt-0.5" style={{ color: homeTheme.text.muted }}>
        {role.description}
      </p>
    </div>
  </label>
);

export default RoleSetupWizard;
