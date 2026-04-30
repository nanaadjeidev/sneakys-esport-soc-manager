import { useState } from 'react';
import homeTheme from '../../config/homeTheme';
import * as adminService from '../../services/adminService';

interface AddUniversityModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

const AddUniversityModal = ({ isOpen, onClose, onSuccess }: AddUniversityModalProps) => {
  const [formData, setFormData] = useState({
    uni_name: '',
    society_name: '',
    url_slug: '',
    email_domains: '',
    logo_url: '',
    logo_file: null as File | null,
    open_enrollment: false,
    president_discord_id: '',
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const parsedEmailDomains = formData.email_domains
    .split(/[\n,]+/)
    .map((domain) => domain.trim().toLowerCase().replace(/^@+/, ''))
    .filter(Boolean);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);

    try {
      let logoUrl = formData.logo_url;

      // Upload logo file if provided
      if (formData.logo_file) {
        const uploadData = await adminService.uploadUniversityLogo(formData.logo_file);
        logoUrl = uploadData.logo_url;
      }

      await adminService.addUniversity({
        uni_name: formData.uni_name,
        society_name: formData.society_name || null,
        url_slug: formData.url_slug || undefined,
        email_domain: parsedEmailDomains[0] || undefined,
        email_domains: formData.open_enrollment ? undefined : parsedEmailDomains,
        logo_url: logoUrl,
        open_enrollment: formData.open_enrollment,
        president_discord_id: formData.president_discord_id || undefined,
      });

      // Reset form and close modal
      setFormData({ uni_name: '', society_name: '', url_slug: '', email_domains: '', logo_url: '', logo_file: null, open_enrollment: false, president_discord_id: '' });
      onSuccess();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value
    });
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 overflow-y-auto">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black bg-opacity-50"
        onClick={onClose}
      ></div>

      {/* Modal */}
      <div
        className="relative w-full max-w-md p-4 sm:p-6 rounded-xl border shadow-2xl my-8"
        style={{
          backgroundColor: homeTheme.background.primary,
          borderColor: `${homeTheme.accents.primary}33`
        }}
      >
        {/* Header */}
        <div className="mb-6">
          <h2 className="text-2xl font-bold mb-2" style={{ color: homeTheme.text.primary }}>
            Add New University
          </h2>
          <p style={{ color: homeTheme.text.secondary }}>
            Register a new university on the platform
          </p>
        </div>

        {/* Error Message */}
        {error && (
          <div
            className="mb-4 p-3 rounded-lg border"
            style={{
              backgroundColor: '#ff000011',
              borderColor: '#ff000033',
              color: '#ff6666'
            }}
          >
            {error}
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleSubmit}>
          <div className="space-y-4 mb-6">
            {/* University Name */}
            <div>
              <label
                className="block text-sm font-medium mb-2"
                style={{ color: homeTheme.text.primary }}
              >
                University Name *
              </label>
              <input
                type="text"
                name="uni_name"
                value={formData.uni_name}
                onChange={handleChange}
                required
                className="w-full px-4 py-2 rounded-lg border transition-colors focus:outline-none focus:ring-2"
                style={{
                  backgroundColor: homeTheme.background.secondary,
                  borderColor: `${homeTheme.accents.primary}33`,
                  color: homeTheme.text.primary
                }}
                placeholder="e.g., University of Portsmouth"
              />
            </div>

            {/* Society Name */}
            <div>
              <label
                className="block text-sm font-medium mb-2"
                style={{ color: homeTheme.text.primary }}
              >
                Esports Society Name (Optional)
              </label>
              <input
                type="text"
                name="society_name"
                value={formData.society_name}
                onChange={handleChange}
                className="w-full px-4 py-2 rounded-lg border transition-colors focus:outline-none focus:ring-2"
                style={{
                  backgroundColor: homeTheme.background.secondary,
                  borderColor: `${homeTheme.accents.primary}33`,
                  color: homeTheme.text.primary
                }}
                placeholder="e.g., Portsmouth Esports Society"
                disabled={isSubmitting}
              />
              <p className="mt-1 text-xs" style={{ color: homeTheme.text.muted }}>
                Shown publicly on the university card instead of the email domain
              </p>
            </div>

            {/* URL Slug */}
            <div>
              <label
                className="block text-sm font-medium mb-2"
                style={{ color: homeTheme.text.primary }}
              >
                URL Slug (Optional)
              </label>
              <input
                type="text"
                name="url_slug"
                value={formData.url_slug}
                onChange={handleChange}
                className="w-full px-4 py-2 rounded-lg border transition-colors focus:outline-none focus:ring-2 font-mono text-sm"
                style={{
                  backgroundColor: homeTheme.background.secondary,
                  borderColor: `${homeTheme.accents.primary}33`,
                  color: homeTheme.text.primary
                }}
                placeholder="e.g., university-of-portsmouth"
                disabled={isSubmitting}
              />
              <p className="mt-1 text-xs" style={{ color: homeTheme.text.muted }}>
                Used in the public profile URL. Auto-generated from the university name if left blank.
              </p>
            </div>

            {/* Open Enrollment Toggle */}
            <div
              className="flex items-start gap-3 p-3 rounded-lg border cursor-pointer"
              style={{ borderColor: `${homeTheme.accents.primary}33`, backgroundColor: homeTheme.background.secondary }}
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
              <label
                className="block text-sm font-medium mb-2"
                style={{ color: homeTheme.text.primary }}
              >
                Email Domain *
              </label>
              <input
                type="text"
                name="email_domains"
                value={formData.email_domains}
                onChange={handleChange}
                required={!formData.open_enrollment}
                className="w-full px-4 py-2 rounded-lg border transition-colors focus:outline-none focus:ring-2"
                style={{
                  backgroundColor: homeTheme.background.secondary,
                  borderColor: `${homeTheme.accents.primary}33`,
                  color: homeTheme.text.primary
                }}
                placeholder="e.g., myport.ac.uk, port.ac.uk"
              />
              <p className="mt-1 text-xs" style={{ color: homeTheme.text.muted }}>
                Enter one or more academic domains, separated by commas or new lines
              </p>
            </div>
            )}

            {/* Logo Upload */}
            <div>
              <label
                className="block text-sm font-medium mb-2"
                style={{ color: homeTheme.text.primary }}
              >
                Logo (Optional)
              </label>

              {/* File Upload */}
              <div className="mb-2">
                <label
                  className="flex items-center justify-center w-full px-4 py-3 rounded-lg border-2 border-dashed cursor-pointer transition-colors"
                  style={{
                    backgroundColor: homeTheme.background.secondary,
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
                name="logo_url"
                value={formData.logo_url}
                onChange={handleChange}
                className="w-full px-4 py-2 rounded-lg border transition-colors focus:outline-none focus:ring-2 text-sm"
                style={{
                  backgroundColor: homeTheme.background.secondary,
                  borderColor: `${homeTheme.accents.primary}33`,
                  color: homeTheme.text.primary
                }}
                placeholder="e.g., /logos/University.png"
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
              <label
                className="block text-sm font-medium mb-2"
                style={{ color: homeTheme.text.primary }}
              >
                President Discord ID (Optional)
              </label>
              <input
                type="text"
                name="president_discord_id"
                value={formData.president_discord_id}
                onChange={handleChange}
                className="w-full px-4 py-2 rounded-lg border transition-colors focus:outline-none focus:ring-2 font-mono text-sm"
                style={{
                  backgroundColor: homeTheme.background.secondary,
                  borderColor: `${homeTheme.accents.primary}33`,
                  color: homeTheme.text.primary
                }}
                placeholder="e.g., 123456789012345678"
                disabled={isSubmitting}
              />
              <p className="mt-1 text-xs" style={{ color: homeTheme.text.muted }}>
                Discord user snowflake ID. If set, this user will immediately receive their university and president roles in the support server.
              </p>
            </div>
          </div>

          {/* Actions */}
          <div className="flex gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="flex-1 px-4 py-2 rounded-lg border transition-colors"
              style={{
                backgroundColor: homeTheme.background.secondary,
                borderColor: `${homeTheme.accents.primary}33`,
                color: homeTheme.text.primary
              }}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="flex-1 px-4 py-2 rounded-lg font-medium transition-colors"
              style={{
                backgroundColor: homeTheme.accents.primary,
                color: '#FFFFFF'
              }}
            >
              {isSubmitting ? 'Adding...' : 'Add University'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default AddUniversityModal;
