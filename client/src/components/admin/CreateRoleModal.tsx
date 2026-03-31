import { useState } from 'react';
import homeTheme from '../../config/homeTheme';
import * as adminService from '../../services/adminService';

interface CreateRoleModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  uni_id: number;
  uni_name: string;
}

const CreateRoleModal = ({ isOpen, onClose, onSuccess, uni_id, uni_name }: CreateRoleModalProps) => {
  const [formData, setFormData] = useState({
    role_name: '',
    role_description: '',
    role_order: '',
    is_president: false,
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formData.role_name.trim()) {
      setError('Role name is required');
      return;
    }

    setIsSubmitting(true);
    setError(null);

    try {
      await adminService.createUniversityRole(uni_id, formData.role_name.trim(), formData.is_president);
      onSuccess();
      handleClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create role');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleClose = () => {
    setFormData({
      role_name: '',
      role_description: '',
      role_order: '',
      is_president: false,
    });
    setError(null);
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black bg-opacity-50" onClick={handleClose}></div>

      {/* Modal */}
      <div
        className="relative w-full max-w-2xl max-h-[90vh] overflow-hidden p-6 rounded-xl border shadow-2xl"
        style={{
          backgroundColor: homeTheme.background.primary,
          borderColor: `${homeTheme.accents.primary}33`,
        }}
      >
        {/* Header */}
        <div className="mb-6">
          <h2 className="text-2xl font-bold mb-2" style={{ color: homeTheme.text.primary }}>
            Create Committee Role
          </h2>
          <p style={{ color: homeTheme.text.secondary }}>
            Create a new committee role for {uni_name}
          </p>
        </div>

        {/* Error */}
        {error && (
          <div
            className="mb-4 p-3 rounded-lg border"
            style={{
              backgroundColor: 'rgba(239, 68, 68, 0.1)',
              borderColor: 'rgba(239, 68, 68, 0.3)',
              color: '#ef4444',
            }}
          >
            {error}
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Role Name */}
          <div>
            <label className="block text-sm font-medium mb-2" style={{ color: homeTheme.text.primary }}>
              Role Name *
            </label>
            <input
              type="text"
              value={formData.role_name}
              onChange={(e) => setFormData({ ...formData, role_name: e.target.value })}
              placeholder="e.g., President, Vice President, Treasurer"
              className="w-full px-4 py-3 rounded-lg border outline-none transition-colors"
              style={{
                backgroundColor: homeTheme.background.secondary,
                borderColor: `${homeTheme.accents.primary}33`,
                color: homeTheme.text.primary,
              }}
              required
              disabled={isSubmitting}
              maxLength={100}
            />
          </div>

          {/* Role Description */}
          <div>
            <label className="block text-sm font-medium mb-2" style={{ color: homeTheme.text.primary }}>
              Description (Optional)
            </label>
            <textarea
              value={formData.role_description}
              onChange={(e) => setFormData({ ...formData, role_description: e.target.value })}
              placeholder="Describe the responsibilities of this role..."
              rows={4}
              className="w-full px-4 py-3 rounded-lg border outline-none transition-colors resize-none"
              style={{
                backgroundColor: homeTheme.background.secondary,
                borderColor: `${homeTheme.accents.primary}33`,
                color: homeTheme.text.primary,
              }}
              disabled={isSubmitting}
            />
          </div>

          {/* Role Order */}
          <div>
            <label className="block text-sm font-medium mb-2" style={{ color: homeTheme.text.primary }}>
              Display Order (Optional)
            </label>
            <input
              type="number"
              value={formData.role_order}
              onChange={(e) => setFormData({ ...formData, role_order: e.target.value })}
              placeholder="1"
              min="1"
              max="999"
              className="w-full px-4 py-3 rounded-lg border outline-none transition-colors"
              style={{
                backgroundColor: homeTheme.background.secondary,
                borderColor: `${homeTheme.accents.primary}33`,
                color: homeTheme.text.primary,
              }}
              disabled={isSubmitting}
            />
            <p className="text-sm mt-2" style={{ color: homeTheme.text.muted }}>
              Lower numbers appear first (1 = highest priority). Leave empty for default (999).
            </p>
          </div>

          {/* President flag */}
          <div
            className="flex items-start gap-3 p-3 rounded-lg border cursor-pointer"
            style={{
              backgroundColor: formData.is_president ? `${homeTheme.accents.primary}11` : homeTheme.background.secondary,
              borderColor: formData.is_president ? `${homeTheme.accents.primary}66` : `${homeTheme.accents.primary}33`,
            }}
            onClick={() => setFormData(f => ({ ...f, is_president: !f.is_president }))}
          >
            <input
              type="checkbox"
              checked={formData.is_president}
              onChange={() => setFormData(f => ({ ...f, is_president: !f.is_president }))}
              className="mt-0.5 h-4 w-4 shrink-0"
              disabled={isSubmitting}
            />
            <div>
              <p className="text-sm font-medium" style={{ color: homeTheme.text.primary }}>
                Mark as President role
              </p>
              <p className="text-xs mt-0.5" style={{ color: homeTheme.text.muted }}>
                Enables auto-assignment when the designated president signs in via Discord. Only one president role per society is allowed.
              </p>
            </div>
          </div>

          {/* Common Role Examples */}
          <div
            className="p-4 rounded-lg border"
            style={{
              backgroundColor: homeTheme.background.secondary,
              borderColor: `${homeTheme.accents.primary}22`,
            }}
          >
            <p className="text-sm font-medium mb-2" style={{ color: homeTheme.text.primary }}>
              Common Committee Roles:
            </p>
            <div className="grid grid-cols-2 gap-2 text-sm" style={{ color: homeTheme.text.secondary }}>
              <div>• President (1)</div>
              <div>• Vice President (2)</div>
              <div>• Treasurer (3)</div>
              <div>• Secretary (4)</div>
              <div>• Events Coordinator (5)</div>
              <div>• Social Media Manager (6)</div>
              <div>• Welfare Officer (7)</div>
              <div>• Splatoon Representative (8)</div>
              <div>• Valorant Representative (9)</div>
              <div>• League Representative (10)</div>
            </div>
          </div>

          {/* Actions */}
          <div className="flex gap-3 pt-4">
            <button
              type="button"
              onClick={handleClose}
              disabled={isSubmitting}
              className="flex-1 px-4 py-3 rounded-lg border font-medium transition-colors"
              style={{
                backgroundColor: homeTheme.background.secondary,
                borderColor: `${homeTheme.accents.primary}33`,
                color: homeTheme.text.primary,
              }}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || !formData.role_name.trim()}
              className="flex-1 px-4 py-3 rounded-lg font-medium transition-colors disabled:opacity-50"
              style={{
                backgroundColor: homeTheme.accents.primary,
                color: '#ffffff',
              }}
            >
              {isSubmitting ? 'Creating...' : 'Create Role'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default CreateRoleModal;
