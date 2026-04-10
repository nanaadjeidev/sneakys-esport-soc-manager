import { useState, useEffect } from 'react';
import homeTheme from '../../config/homeTheme';
import { useDialog } from '../../contexts/DialogContext';
import Modal from './shared/Modal';
import ConfirmDialog from './shared/ConfirmDialog';
import AssignRoleModal from './AssignRoleModal';
import CreateRoleModal from './CreateRoleModal';
import PremiumBadge from '../shared/PremiumBadge';
import * as adminService from '../../services/adminService';

interface University {
  uni_id: number;
  uni_name: string;
  society_name: string | null;
  email_domain: string;
  email_domains: string[];
  logo_url: string | null;
  url_slug: string | null;
  president_discord_id?: string | null;
  created_at: string;
  member_count?: number;
  team_count?: number;
  open_enrollment?: boolean;
  is_premium?: boolean;
  is_hidden?: boolean;
  is_disabled?: boolean;
}

interface UniversityFormData {
  uni_name: string;
  society_name: string;
  email_domains: string;
  logo_url: string;
  logo_file?: File | null;
  open_enrollment: boolean;
  president_discord_id: string;
}

const parseEmailDomains = (value: string): string[] => (
  [...new Set(
    value
      .split(/[\n,]+/)
      .map((domain) => domain.trim().toLowerCase().replace(/^@+/, ''))
      .filter(Boolean)
  )]
);

const UniversitiesManager = () => {
  const dialog = useDialog();
  const [universities, setUniversities] = useState<University[]>([]);
  const [filteredUniversities, setFilteredUniversities] = useState<University[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  // Modal states
  const [showAddModal, setShowAddModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [showAssignRoleModal, setShowAssignRoleModal] = useState(false);
  const [showCreateRoleModal, setShowCreateRoleModal] = useState(false);
  const [selectedUniversity, setSelectedUniversity] = useState<University | null>(null);

  // Form state
  const [formData, setFormData] = useState<UniversityFormData>({
    uni_name: '',
    society_name: '',
    email_domains: '',
    logo_url: '',
    open_enrollment: false,
    president_discord_id: '',
  });
  const [formErrors, setFormErrors] = useState<Partial<UniversityFormData>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    fetchUniversities();
  }, []);

  useEffect(() => {
    // Filter universities based on search query
    if (searchQuery.trim() === '') {
      setFilteredUniversities(universities);
    } else {
      const query = searchQuery.toLowerCase();
      const filtered = universities.filter(
        (uni) =>
          uni.uni_name.toLowerCase().includes(query) ||
          uni.email_domains.some((domain) => domain.toLowerCase().includes(query))
      );
      setFilteredUniversities(filtered);
    }
  }, [searchQuery, universities]);

  const fetchUniversities = async () => {
    try {
      const data = await adminService.getAdminUniversities();
      setUniversities(data.universities as unknown as University[]);
      setFilteredUniversities(data.universities as unknown as University[]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load universities');
    } finally {
      setIsLoading(false);
    }
  };

  const validateForm = (): boolean => {
    const errors: Partial<UniversityFormData> = {};

    const parsedDomains = parseEmailDomains(formData.email_domains);

    if (!formData.uni_name.trim()) {
      errors.uni_name = 'University name is required';
    }

    if (!formData.open_enrollment) {
      if (parsedDomains.length === 0) {
        errors.email_domains = 'At least one email domain is required';
      } else if (parsedDomains.some((domain) => !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(domain))) {
        errors.email_domains = 'One or more email domains are invalid';
      }
    }

    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleAddUniversity = async () => {
    if (!validateForm()) return;

    setIsSubmitting(true);
    try {
      let logoUrl = formData.logo_url;

      // Upload logo file if provided
      if (formData.logo_file) {
        const uploadData = await adminService.uploadUniversityLogo(formData.logo_file);
        logoUrl = uploadData.logo_url;
      }

      const parsedDomains = parseEmailDomains(formData.email_domains);
      await adminService.addUniversity({
        uni_name: formData.uni_name,
        society_name: formData.society_name || null,
        email_domain: formData.open_enrollment ? undefined : parsedDomains[0],
        email_domains: formData.open_enrollment ? undefined : parsedDomains,
        logo_url: logoUrl,
        open_enrollment: formData.open_enrollment,
        president_discord_id: formData.president_discord_id || undefined,
      });

      await fetchUniversities();
      setShowAddModal(false);
      resetForm();
    } catch (err) {
      setFormErrors({ uni_name: err instanceof Error ? err.message : 'Failed to add university' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEditUniversity = async () => {
    if (!selectedUniversity || !validateForm()) return;

    setIsSubmitting(true);
    try {
      let logoUrl = formData.logo_url;

      // Upload logo file if provided
      if (formData.logo_file) {
        const uploadData = await adminService.uploadUniversityLogo(formData.logo_file);
        logoUrl = uploadData.logo_url;
      }

      const parsedDomains = parseEmailDomains(formData.email_domains);
      await adminService.updateUniversity(selectedUniversity.uni_id, {
        uni_name: formData.uni_name,
        society_name: formData.society_name || null,
        email_domain: formData.open_enrollment ? undefined : parsedDomains[0],
        email_domains: formData.open_enrollment ? undefined : parsedDomains,
        logo_url: logoUrl,
        open_enrollment: formData.open_enrollment,
        president_discord_id: formData.president_discord_id || null,
      } as Partial<import('../../services/adminService').AdminUniversity>);

      await fetchUniversities();
      setShowEditModal(false);
      setSelectedUniversity(null);
      resetForm();
    } catch (err) {
      setFormErrors({ uni_name: err instanceof Error ? err.message : 'Failed to update university' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteUniversity = async () => {
    if (!selectedUniversity) return;

    setIsSubmitting(true);
    try {
      await adminService.deleteUniversity(selectedUniversity.uni_id);
      await fetchUniversities();
      setShowDeleteDialog(false);
      setSelectedUniversity(null);
    } catch (err) {
      await dialog.alert({ message: err instanceof Error ? err.message : 'Failed to delete university', variant: 'danger' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const openAddModal = () => {
    resetForm();
    setShowAddModal(true);
  };

  const openEditModal = (university: University) => {
    setSelectedUniversity(university);
    setFormData({
      uni_name: university.uni_name,
      society_name: university.society_name || '',
      email_domains: university.email_domains.join(', '),
      logo_url: university.logo_url || '',
      open_enrollment: university.open_enrollment ?? false,
      president_discord_id: university.president_discord_id || '',
    });
    setFormErrors({});
    setShowEditModal(true);
  };

  const openDeleteDialog = (university: University) => {
    setSelectedUniversity(university);
    setShowDeleteDialog(true);
  };

  const resetForm = () => {
    setFormData({
      uni_name: '',
      society_name: '',
      email_domains: '',
      logo_url: '',
      open_enrollment: false,
      president_discord_id: '',
    });
    setFormErrors({});
  };

  const closeAddModal = () => {
    setShowAddModal(false);
    resetForm();
  };

  const closeEditModal = () => {
    setShowEditModal(false);
    setSelectedUniversity(null);
    resetForm();
  };

  const openAssignRoleModal = (university: University) => {
    setSelectedUniversity(university);
    setShowAssignRoleModal(true);
  };

  const openCreateRoleModal = (university: University) => {
    setSelectedUniversity(university);
    setShowCreateRoleModal(true);
  };

  const toggleUniPremium = async (university: University) => {
    const grant = !university.is_premium;
    try {
      await adminService.setUniversityPremium(university.uni_id, grant);
      setUniversities(prev => prev.map(u =>
        u.uni_id === university.uni_id ? { ...u, is_premium: grant } : u
      ));
    } catch {
      // silent - premium toggle failure is non-critical
    }
  };

  const toggleUniHidden = async (university: University) => {
    const hide = !university.is_hidden;
    try {
      await adminService.setUniversityHidden(university.uni_id, hide);
      setUniversities(prev => prev.map(u =>
        u.uni_id === university.uni_id ? { ...u, is_hidden: hide } : u
      ));
    } catch (err) {
      await dialog.alert({ message: err instanceof Error ? err.message : 'Failed to update university visibility', variant: 'danger' });
    }
  };

  const toggleUniDisabled = async (university: University) => {
    const disable = !university.is_disabled;
    try {
      await adminService.setUniversityDisabled(university.uni_id, disable);
      setUniversities(prev => prev.map(u =>
        u.uni_id === university.uni_id ? { ...u, is_disabled: disable } : u
      ));
    } catch (err) {
      await dialog.alert({ message: err instanceof Error ? err.message : 'Failed to update university disabled state', variant: 'danger' });
    }
  };

  return (
    <div>
      {/* Header */}
      <div className="mb-8 flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold mb-2" style={{ color: homeTheme.text.primary }}>
            Universities
          </h1>
          <p style={{ color: homeTheme.text.secondary }}>
            Manage registered universities on the platform
          </p>
        </div>
        <button
          onClick={openAddModal}
          className="px-5 py-2.5 rounded-lg font-medium transition-all duration-300 hover:shadow-lg flex items-center gap-2"
          style={{
            backgroundColor: homeTheme.accents.primary,
            color: '#ffffff',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.opacity = '0.9';
            e.currentTarget.style.transform = 'translateY(-2px)';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.opacity = '1';
            e.currentTarget.style.transform = 'translateY(0)';
          }}
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
          </svg>
          Add University
        </button>
      </div>

      {/* Search Bar */}
      <div className="mb-6">
        <div className="relative">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search universities by name or email domain..."
            className="w-full px-4 py-3 pl-12 rounded-lg border outline-none transition-colors"
            style={{
              backgroundColor: homeTheme.background.secondary,
              borderColor: `${homeTheme.accents.primary}33`,
              color: homeTheme.text.primary,
            }}
            onFocus={(e) => {
              e.currentTarget.style.borderColor = homeTheme.accents.primary;
            }}
            onBlur={(e) => {
              e.currentTarget.style.borderColor = `${homeTheme.accents.primary}33`;
            }}
          />
          <svg
            className="absolute left-4 top-1/2 transform -translate-y-1/2 w-5 h-5"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
            style={{ color: homeTheme.text.muted }}
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
        </div>
      </div>

      {/* Content */}
      {isLoading ? (
        <div className="text-center py-12">
          <div
            className="inline-block animate-spin rounded-full h-12 w-12 border-b-2"
            style={{ borderColor: homeTheme.accents.primary }}
          ></div>
        </div>
      ) : error ? (
        <div
          className="p-4 rounded-lg border"
          style={{
            backgroundColor: `${homeTheme.accents.primary}11`,
            borderColor: `${homeTheme.accents.primary}33`,
            color: homeTheme.text.secondary,
          }}
        >
          Error: {error}
        </div>
      ) : filteredUniversities.length === 0 ? (
        <div className="text-center py-12">
          <p style={{ color: homeTheme.text.secondary }}>
            {searchQuery ? 'No universities match your search' : 'No universities found'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredUniversities.map((university) => (
            <UniversityCard
              key={university.uni_id}
              university={university}
              onEdit={openEditModal}
              onDelete={openDeleteDialog}
              onAssignRole={openAssignRoleModal}
              onCreateRole={openCreateRoleModal}
              onTogglePremium={toggleUniPremium}
              onToggleHidden={toggleUniHidden}
              onToggleDisabled={toggleUniDisabled}
            />
          ))}
        </div>
      )}

      {/* Add University Modal */}
      <Modal isOpen={showAddModal} onClose={closeAddModal} title="Add University">
        <UniversityForm
          formData={formData}
          setFormData={setFormData}
          formErrors={formErrors}
          isSubmitting={isSubmitting}
          onSubmit={handleAddUniversity}
          onCancel={closeAddModal}
          submitText="Add University"
        />
      </Modal>

      {/* Edit University Modal */}
      <Modal isOpen={showEditModal} onClose={closeEditModal} title="Edit University">
        <UniversityForm
          formData={formData}
          setFormData={setFormData}
          formErrors={formErrors}
          isSubmitting={isSubmitting}
          onSubmit={handleEditUniversity}
          onCancel={closeEditModal}
          submitText="Save Changes"
          isEdit
        />
      </Modal>

      {/* Delete Confirmation Dialog */}
      <ConfirmDialog
        isOpen={showDeleteDialog}
        onClose={() => setShowDeleteDialog(false)}
        onConfirm={handleDeleteUniversity}
        title="Delete University"
        message={`This will permanently delete ${selectedUniversity?.uni_name} and all associated data including users, teams, and roles. This action cannot be undone.`}
        confirmText="Delete"
        cancelText="Cancel"
        isDangerous={true}
        confirmPhrase={selectedUniversity?.uni_name}
      />

      {/* Assign Role Modal */}
      {selectedUniversity && (
        <AssignRoleModal
          isOpen={showAssignRoleModal}
          onClose={() => {
            setShowAssignRoleModal(false);
            setSelectedUniversity(null);
          }}
          onSuccess={() => {
            fetchUniversities();
          }}
          uni_id={selectedUniversity.uni_id}
          uni_name={selectedUniversity.uni_name}
        />
      )}

      {/* Create Role Modal */}
      {selectedUniversity && (
        <CreateRoleModal
          isOpen={showCreateRoleModal}
          onClose={() => {
            setShowCreateRoleModal(false);
            setSelectedUniversity(null);
          }}
          onSuccess={() => {
            fetchUniversities();
          }}
          uni_id={selectedUniversity.uni_id}
          uni_name={selectedUniversity.uni_name}
        />
      )}
    </div>
  );
};

// University Card Component
interface UniversityCardProps {
  university: University;
  onEdit: (university: University) => void;
  onDelete: (university: University) => void;
  onAssignRole: (university: University) => void;
  onCreateRole: (university: University) => void;
  onTogglePremium: (university: University) => void;
  onToggleHidden: (university: University) => void;
  onToggleDisabled: (university: University) => void;
}

const UniversityCard = ({ university, onEdit, onDelete, onAssignRole, onCreateRole, onTogglePremium, onToggleHidden, onToggleDisabled }: UniversityCardProps) => {
  const [copiedInvite, setCopiedInvite] = useState(false);

  const handleCopyInviteLink = () => {
    if (!university.url_slug) return;
    const link = `${window.location.origin}/login?uni=${university.url_slug}&type=president`;
    navigator.clipboard.writeText(link).then(() => {
      setCopiedInvite(true);
      setTimeout(() => setCopiedInvite(false), 2000);
    });
  };

  const borderColor = university.is_disabled
    ? 'rgba(239,68,68,0.35)'
    : university.is_hidden
    ? 'rgba(234,179,8,0.35)'
    : university.is_premium
    ? '#8b5cf644'
    : `${homeTheme.accents.primary}22`;

  return (
    <div
      className="p-6 rounded-xl border transition-all duration-200 hover:shadow-lg"
      style={{
        backgroundColor: homeTheme.background.secondary,
        borderColor,
      }}
    >
      {/* Logo and Name */}
      <div className="flex items-start gap-4 mb-4">
        {university.logo_url ? (
          <img
            src={university.logo_url}
            alt={university.uni_name}
            className="w-16 h-16 rounded-lg object-cover"
          />
        ) : (
          <div
            className="w-16 h-16 rounded-lg flex items-center justify-center text-2xl font-bold"
            style={{
              background: `linear-gradient(135deg, ${homeTheme.accents.primary}, ${homeTheme.accents.secondary})`,
              color: '#ffffff',
            }}
          >
            {university.uni_name.charAt(0)}
          </div>
        )}
        <div className="flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="text-lg font-bold" style={{ color: homeTheme.text.primary }}>
              {university.uni_name}
            </h3>
            {university.is_premium && <PremiumBadge variant="uni" size={12} />}
          </div>
          <div className="flex flex-wrap gap-1 mt-1">
            {university.open_enrollment && (
              <span className="px-2 py-0.5 rounded text-xs font-medium" style={{ backgroundColor: '#22c55e22', color: '#22c55e' }}>
                Open Enrollment
              </span>
            )}
            {university.is_hidden && (
              <span className="px-2 py-0.5 rounded text-xs font-medium" style={{ backgroundColor: 'rgba(234,179,8,0.15)', color: '#eab308' }}>
                Hidden
              </span>
            )}
            {university.is_disabled && (
              <span className="px-2 py-0.5 rounded text-xs font-medium" style={{ backgroundColor: 'rgba(239,68,68,0.15)', color: '#ef4444' }}>
                Disabled
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 gap-4 mb-4">
        <div>
          <p className="text-xs mb-1" style={{ color: homeTheme.text.muted }}>
            Users
          </p>
          <p className="text-xl font-bold" style={{ color: homeTheme.accents.primary }}>
            {university.member_count || 0}
          </p>
        </div>
        <div>
          <p className="text-xs mb-1" style={{ color: homeTheme.text.muted }}>
            Teams
          </p>
          <p className="text-xl font-bold" style={{ color: homeTheme.accents.primary }}>
            {university.team_count || 0}
          </p>
        </div>
      </div>

      {/* Society Name / Email Domain */}
      <div className="mb-4">
        <p className="text-xs mb-1" style={{ color: homeTheme.text.muted }}>
          {university.society_name ? 'Society' : 'Email Domains'}
        </p>
        <p className={`text-sm ${!university.society_name ? 'font-mono' : ''}`} style={{ color: homeTheme.text.secondary }}>
          {university.society_name || university.email_domains.join(', ')}
        </p>
      </div>

      {/* Committee Actions */}
      <div className="mb-3">
        <p className="text-xs mb-2 font-medium" style={{ color: homeTheme.text.muted }}>
          Committee Management
        </p>
        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={() => onAssignRole(university)}
            className="px-3 py-2 rounded-lg font-medium text-xs transition-colors flex items-center justify-center gap-1"
            style={{
              backgroundColor: `${homeTheme.accents.secondary}22`,
              color: homeTheme.accents.secondary,
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.backgroundColor = `${homeTheme.accents.secondary}33`;
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.backgroundColor = `${homeTheme.accents.secondary}22`;
            }}
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
            </svg>
            Assign Role
          </button>
          <button
            onClick={() => onCreateRole(university)}
            className="px-3 py-2 rounded-lg font-medium text-xs transition-colors flex items-center justify-center gap-1"
            style={{
              backgroundColor: `${homeTheme.accents.secondary}22`,
              color: homeTheme.accents.secondary,
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.backgroundColor = `${homeTheme.accents.secondary}33`;
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.backgroundColor = `${homeTheme.accents.secondary}22`;
            }}
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
            </svg>
            Create Role
          </button>
        </div>
      </div>

      {/* University Actions */}
      <div className="flex flex-col gap-2">
        <button
          onClick={() => onTogglePremium(university)}
          className="w-full px-4 py-2 rounded-lg font-medium text-sm transition-colors"
          style={{
            backgroundColor: university.is_premium ? 'rgba(139,92,246,0.15)' : 'rgba(139,92,246,0.08)',
            color: '#8b5cf6',
            border: `1px solid ${university.is_premium ? 'rgba(139,92,246,0.4)' : 'rgba(139,92,246,0.2)'}`,
          }}
        >
          {university.is_premium ? 'Revoke Premium' : 'Grant Premium'}
        </button>
        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={() => onToggleHidden(university)}
            className="px-3 py-2 rounded-lg font-medium text-xs transition-colors flex items-center justify-center gap-1.5"
            style={{
              backgroundColor: university.is_hidden ? 'rgba(234,179,8,0.2)' : 'rgba(234,179,8,0.08)',
              color: '#eab308',
              border: `1px solid ${university.is_hidden ? 'rgba(234,179,8,0.4)' : 'rgba(234,179,8,0.2)'}`,
            }}
          >
            {university.is_hidden ? (
              <>
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                </svg>
                Unhide
              </>
            ) : (
              <>
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" />
                </svg>
                Hide
              </>
            )}
          </button>
          <button
            onClick={() => onToggleDisabled(university)}
            className="px-3 py-2 rounded-lg font-medium text-xs transition-colors flex items-center justify-center gap-1.5"
            style={{
              backgroundColor: university.is_disabled ? 'rgba(239,68,68,0.2)' : 'rgba(239,68,68,0.08)',
              color: '#ef4444',
              border: `1px solid ${university.is_disabled ? 'rgba(239,68,68,0.4)' : 'rgba(239,68,68,0.2)'}`,
            }}
          >
            {university.is_disabled ? (
              <>
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                Enable
              </>
            ) : (
              <>
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636" />
                </svg>
                Disable
              </>
            )}
          </button>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => onEdit(university)}
            className="flex-1 px-4 py-2 rounded-lg font-medium text-sm transition-colors"
            style={{
              backgroundColor: `${homeTheme.accents.primary}22`,
              color: homeTheme.accents.primary,
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.backgroundColor = `${homeTheme.accents.primary}33`;
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.backgroundColor = `${homeTheme.accents.primary}22`;
            }}
          >
            Edit
          </button>
          <button
            onClick={() => onDelete(university)}
            className="flex-1 px-4 py-2 rounded-lg font-medium text-sm transition-colors"
            style={{
              backgroundColor: 'rgba(239, 68, 68, 0.2)',
              color: '#ef4444',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.backgroundColor = 'rgba(239, 68, 68, 0.3)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.backgroundColor = 'rgba(239, 68, 68, 0.2)';
            }}
          >
            Delete
          </button>
        </div>
        {university.url_slug && (
          <button
            onClick={handleCopyInviteLink}
            className="w-full px-4 py-2 rounded-lg font-medium text-sm transition-colors flex items-center justify-center gap-2"
            style={{
              backgroundColor: copiedInvite ? 'rgba(34,197,94,0.15)' : `${homeTheme.accents.primary}11`,
              color: copiedInvite ? '#22c55e' : homeTheme.text.secondary,
              border: `1px solid ${copiedInvite ? 'rgba(34,197,94,0.3)' : `${homeTheme.accents.primary}22`}`,
            }}
          >
            {copiedInvite ? (
              <>
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
                Invite Link Copied
              </>
            ) : (
              <>
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" />
                </svg>
                Copy President Invite Link
              </>
            )}
          </button>
        )}
      </div>
    </div>
  );
};

// University Form Component
interface UniversityFormProps {
  formData: UniversityFormData;
  setFormData: React.Dispatch<React.SetStateAction<UniversityFormData>>;
  formErrors: Partial<UniversityFormData>;
  isSubmitting: boolean;
  onSubmit: () => void;
  onCancel: () => void;
  submitText: string;
  isEdit?: boolean;
}

const UniversityForm = ({
  formData,
  setFormData,
  formErrors,
  isSubmitting,
  onSubmit,
  onCancel,
  submitText,
  isEdit = false,
}: UniversityFormProps) => {
  const handleChange = (field: keyof UniversityFormData, value: string) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  return (
    <div className="space-y-4">
      {/* Name */}
      <div>
        <label className="block text-sm font-medium mb-2" style={{ color: homeTheme.text.primary }}>
          University Name *
        </label>
        <input
          type="text"
          value={formData.uni_name}
          onChange={(e) => handleChange('uni_name', e.target.value)}
          placeholder="e.g., University of Portsmouth"
          className="w-full px-4 py-2 rounded-lg border outline-none transition-colors"
          style={{
            backgroundColor: homeTheme.background.primary,
            borderColor: formErrors.uni_name ? '#ef4444' : `${homeTheme.accents.primary}33`,
            color: homeTheme.text.primary,
          }}
          disabled={isSubmitting}
        />
        {formErrors.uni_name && (
          <p className="text-xs mt-1" style={{ color: '#ef4444' }}>
            {formErrors.uni_name}
          </p>
        )}
      </div>

      {/* Society Name */}
      <div>
        <label className="block text-sm font-medium mb-2" style={{ color: homeTheme.text.primary }}>
          Esports Society Name (Optional)
        </label>
        <input
          type="text"
          value={formData.society_name}
          onChange={(e) => handleChange('society_name', e.target.value)}
          placeholder="e.g., University of Portsmouth Esports Society"
          className="w-full px-4 py-2 rounded-lg border outline-none transition-colors"
          style={{
            backgroundColor: homeTheme.background.primary,
            borderColor: formErrors.society_name ? '#ef4444' : `${homeTheme.accents.primary}33`,
            color: homeTheme.text.primary,
          }}
          disabled={isSubmitting}
        />
        {formErrors.society_name && (
          <p className="text-xs mt-1" style={{ color: '#ef4444' }}>
            {formErrors.society_name}
          </p>
        )}
        <p className="text-xs mt-1" style={{ color: homeTheme.text.muted }}>
          Full name of the esports society (shown publicly instead of email domain)
        </p>
      </div>

      {/* Open Enrollment Toggle */}
      <div
        className="flex items-start gap-3 p-3 rounded-lg border cursor-pointer"
        style={{ borderColor: `${homeTheme.accents.primary}33`, backgroundColor: homeTheme.background.primary }}
        onClick={() => setFormData(prev => ({ ...prev, open_enrollment: !prev.open_enrollment }))}
      >
        <div
          className="mt-0.5 w-9 h-5 rounded-full relative flex-shrink-0 transition-colors duration-200"
          style={{ backgroundColor: formData.open_enrollment ? homeTheme.accents.primary : '#4B5563' }}
        >
          <div
            className="absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform duration-200"
            style={{ transform: formData.open_enrollment ? 'translateX(17px)' : 'translateX(2px)' }}
          />
        </div>
        <div>
          <p className="text-sm font-medium" style={{ color: homeTheme.text.primary }}>Open Enrollment (Test Mode)</p>
          <p className="text-xs mt-0.5" style={{ color: homeTheme.text.muted }}>
            Anyone can join with any email, no university email verification required
          </p>
        </div>
      </div>

      {/* Email Domain - hidden when open enrollment is on */}
      {!formData.open_enrollment && (
      <div>
        <label className="block text-sm font-medium mb-2" style={{ color: homeTheme.text.primary }}>
          Email Domains *
        </label>
        <textarea
          value={formData.email_domains}
          onChange={(e) => handleChange('email_domains', e.target.value.toLowerCase())}
          placeholder="e.g., myport.ac.uk, port.ac.uk"
          className="w-full px-4 py-2 rounded-lg border outline-none transition-colors font-mono min-h-[88px]"
          style={{
            backgroundColor: homeTheme.background.primary,
            borderColor: formErrors.email_domains ? '#ef4444' : `${homeTheme.accents.primary}33`,
            color: homeTheme.text.primary,
          }}
          disabled={isSubmitting}
        />
        {formErrors.email_domains && (
          <p className="text-xs mt-1" style={{ color: '#ef4444' }}>
            {formErrors.email_domains}
          </p>
        )}
        <p className="text-xs mt-1" style={{ color: homeTheme.text.muted }}>
          Separate multiple domains with commas or new lines. Suffix matches are allowed, so `student@exeter.ox.ac.uk` matches `ox.ac.uk`.
        </p>
      </div>
      )}

      {/* Logo Upload */}
      <div>
        <label className="block text-sm font-medium mb-2" style={{ color: homeTheme.text.primary }}>
          Logo (Optional)
        </label>

        {/* File Upload */}
        <div className="mb-2">
          <label
            className="flex items-center justify-center w-full px-4 py-3 rounded-lg border-2 border-dashed cursor-pointer transition-colors"
            style={{
              backgroundColor: homeTheme.background.primary,
              borderColor: `${homeTheme.accents.primary}33`,
              color: homeTheme.text.secondary,
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.borderColor = homeTheme.accents.primary;
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.borderColor = `${homeTheme.accents.primary}33`;
            }}
          >
            <input
              type="file"
              accept="image/*"
              onChange={(e) => {
                const file = e.target.files?.[0] || null;
                setFormData(prev => ({ ...prev, logo_file: file }));
              }}
              className="hidden"
              disabled={isSubmitting}
            />
            <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
            </svg>
            {formData.logo_file ? formData.logo_file.name : 'Click to upload image'}
          </label>
        </div>

        {/* URL Input */}
        <div className="text-xs mb-2" style={{ color: homeTheme.text.muted }}>
          Or provide a URL:
        </div>
        <input
          type="text"
          value={formData.logo_url}
          onChange={(e) => handleChange('logo_url', e.target.value)}
          placeholder="e.g., /logos/university.png"
          className="w-full px-4 py-2 rounded-lg border outline-none transition-colors font-mono text-sm"
          style={{
            backgroundColor: homeTheme.background.primary,
            borderColor: `${homeTheme.accents.primary}33`,
            color: homeTheme.text.primary,
          }}
          disabled={isSubmitting || !!formData.logo_file}
        />
        {formData.logo_file && (
          <p className="text-xs mt-1" style={{ color: homeTheme.text.muted }}>
            File upload takes priority over URL
          </p>
        )}
      </div>

      {/* President Discord ID */}
      <div>
        <label className="block text-sm font-medium mb-2" style={{ color: homeTheme.text.primary }}>
          President Discord ID (Optional)
        </label>
        <input
          type="text"
          value={formData.president_discord_id}
          onChange={(e) => handleChange('president_discord_id', e.target.value.trim())}
          placeholder="e.g., 123456789012345678"
          className="w-full px-4 py-2 rounded-lg border outline-none transition-colors font-mono text-sm"
          style={{
            backgroundColor: homeTheme.background.primary,
            borderColor: `${homeTheme.accents.primary}33`,
            color: homeTheme.text.primary,
          }}
          disabled={isSubmitting}
        />
        <p className="text-xs mt-1" style={{ color: homeTheme.text.muted }}>
          {isEdit
            ? 'Update to assign a new future president. If they already have an account they will be assigned immediately.'
            : 'When this person signs in via Discord, they are automatically assigned the President role.'}
        </p>
      </div>

      {/* Actions */}
      <div className="flex gap-3 mt-6">
        <button
          onClick={onCancel}
          disabled={isSubmitting}
          className="flex-1 px-4 py-2 rounded-lg font-medium transition-colors border"
          style={{
            backgroundColor: 'transparent',
            borderColor: `${homeTheme.accents.primary}33`,
            color: homeTheme.text.secondary,
          }}
          onMouseEnter={(e) => {
            if (!isSubmitting) {
              e.currentTarget.style.backgroundColor = `${homeTheme.accents.primary}11`;
              e.currentTarget.style.color = homeTheme.text.primary;
            }
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.backgroundColor = 'transparent';
            e.currentTarget.style.color = homeTheme.text.secondary;
          }}
        >
          Cancel
        </button>
        <button
          onClick={onSubmit}
          disabled={isSubmitting}
          className="flex-1 px-4 py-2 rounded-lg font-medium transition-colors"
          style={{
            backgroundColor: homeTheme.accents.primary,
            color: '#ffffff',
            opacity: isSubmitting ? 0.6 : 1,
          }}
          onMouseEnter={(e) => {
            if (!isSubmitting) {
              e.currentTarget.style.opacity = '0.9';
            }
          }}
          onMouseLeave={(e) => {
            if (!isSubmitting) {
              e.currentTarget.style.opacity = '1';
            }
          }}
        >
          {isSubmitting ? 'Saving...' : submitText}
        </button>
      </div>
    </div>
  );
};

export default UniversitiesManager;
