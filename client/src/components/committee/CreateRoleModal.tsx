import { useState } from 'react';
import homeTheme from '../../config/homeTheme';
import * as committeeService from '../../services/committeeService';

interface CreateRoleModalProps {
  uniId: number;
  onClose: () => void;
  onSuccess: () => void;
}

const CreateRoleModal = ({ uniId, onClose, onSuccess }: CreateRoleModalProps) => {
  const [roleName, setRoleName] = useState('');
  const [roleDescription, setRoleDescription] = useState('');
  const [roleOrder, setRoleOrder] = useState('999');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!roleName.trim()) {
      setError('Role name is required');
      return;
    }

    setSubmitting(true);

    try {
      await committeeService.createRole(uniId, roleName.trim());
      onSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create role');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 z-50">
      <div
        data-walkthrough="roles-modal"
        className="rounded-xl p-6 max-w-lg w-full"
        style={{
          backgroundColor: homeTheme.background.secondary,
          border: `1px solid ${homeTheme.accents.primary}22`,
        }}
      >
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-2xl font-bold" style={{ color: homeTheme.text.primary }}>
            Create New Role
          </h2>
          <button
            onClick={onClose}
            className="text-2xl font-bold transition-colors"
            style={{ color: homeTheme.text.muted }}
            onMouseEnter={(e) => {
              e.currentTarget.style.color = homeTheme.text.primary;
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.color = homeTheme.text.muted;
            }}
          >
            ×
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Role Name */}
          <div>
            <label className="block text-sm font-medium mb-2" style={{ color: homeTheme.text.primary }}>
              Role Name <span style={{ color: '#ef4444' }}>*</span>
            </label>
            <input
              type="text"
              value={roleName}
              onChange={(e) => setRoleName(e.target.value)}
              placeholder="e.g., Marketing Manager"
              className="w-full px-4 py-2 rounded-lg border outline-none"
              style={{
                backgroundColor: homeTheme.background.primary,
                borderColor: `${homeTheme.accents.primary}33`,
                color: homeTheme.text.primary,
              }}
              required
            />
          </div>

          {/* Role Description */}
          <div>
            <label className="block text-sm font-medium mb-2" style={{ color: homeTheme.text.primary }}>
              Description
            </label>
            <textarea
              value={roleDescription}
              onChange={(e) => setRoleDescription(e.target.value)}
              placeholder="Brief description of responsibilities..."
              rows={3}
              className="w-full px-4 py-2 rounded-lg border outline-none resize-none"
              style={{
                backgroundColor: homeTheme.background.primary,
                borderColor: `${homeTheme.accents.primary}33`,
                color: homeTheme.text.primary,
              }}
            />
          </div>

          {/* Role Order */}
          <div>
            <label className="block text-sm font-medium mb-2" style={{ color: homeTheme.text.primary }}>
              Display Order
            </label>
            <input
              type="number"
              value={roleOrder}
              onChange={(e) => setRoleOrder(e.target.value)}
              className="w-full px-4 py-2 rounded-lg border outline-none"
              style={{
                backgroundColor: homeTheme.background.primary,
                borderColor: `${homeTheme.accents.primary}33`,
                color: homeTheme.text.primary,
              }}
            />
            <p className="text-xs mt-1" style={{ color: homeTheme.text.muted }}>
              Lower numbers appear first (core roles use 1-10)
            </p>
          </div>

          {/* Error Message */}
          {error && (
            <div className="border border-red-500 bg-red-500/10 rounded p-3 flex gap-2 text-red-400 text-sm">
              <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 mt-0.5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
              </svg>
              <span>{error}</span>
            </div>
          )}

          {/* Actions */}
          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 px-4 py-3 rounded-lg font-medium transition-colors"
              style={{
                backgroundColor: `${homeTheme.accents.primary}11`,
                color: homeTheme.text.secondary,
              }}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="flex-1 px-4 py-3 rounded-lg font-medium text-white transition-all duration-300 disabled:opacity-50"
              style={{
                background: `linear-gradient(135deg, ${homeTheme.accents.primary}, ${homeTheme.accents.secondary})`,
              }}
            >
              {submitting ? 'Creating...' : 'Create Role'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default CreateRoleModal;
