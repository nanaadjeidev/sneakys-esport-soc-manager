import { useState } from 'react';
import homeTheme from '../../config/homeTheme';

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
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!roleName.trim()) {
      setError('Role name is required');
      return;
    }

    setSubmitting(true);

    try {
      const response = await fetch(`/api/committee/${uniId}/roles`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          role_name: roleName.trim(),
          role_description: roleDescription.trim() || null,
          role_order: parseInt(roleOrder) || 999,
        }),
      });

      const data = await response.json();

      if (response.ok) {
        onSuccess();
      } else {
        setError(data.error || 'Failed to create role');
      }
    } catch (error) {
      console.error('Error creating role:', error);
      setError('Failed to create role');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 z-50">
      <div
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
            <div className="p-3 rounded-lg" style={{ backgroundColor: 'rgba(239, 68, 68, 0.1)', color: '#ef4444' }}>
              <p className="text-sm">{error}</p>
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
