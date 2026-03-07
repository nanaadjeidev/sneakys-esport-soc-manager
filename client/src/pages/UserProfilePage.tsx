import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import {
  siX, siInstagram, siTwitch, siYoutube, siSteam, siDiscord,
  siRiotgames, siEpicgames, siUbisoft, siBattledotnet,
} from 'simple-icons';
import { useAuth } from '../contexts/AuthContext';
import ShareButton from '../components/shared/ShareButton';
import PremiumBadge from '../components/shared/PremiumBadge';
import FocalPointPicker from '../components/shared/FocalPointPicker';

// ─── Types ─────────────────────────────────────────────────────────────────────

interface UserProfile {
  user_id: number;
  username: string;
  display_name: string;
  avatar_url: string | null;
  bio: string | null;
  social_links: Record<string, string>;
  real_name: string | null;
  graduation_year: number | null;
  course: string | null;
  banner_color: string | null;
  preferred_playstyle: string | null;
  pronouns: string | null;
  is_alumni: boolean;
  created_at: string;
  is_premium: boolean;
  premium_since: string | null;
  banner_image_url: string | null;
  banner_focal_x: number;
  banner_focal_y: number;
  profile_bg_url: string | null;
  profile_bg_focal_x: number;
  profile_bg_focal_y: number;
  profile_bg_full_page: boolean;
  accent_color: string | null;
  spotlight_game_id: number | null;
  spotlight_game_name: string | null;
  spotlight_game_image_url: string | null;
  spotlight_headline: string | null;
  secondary_uni_id: number | null;
  active_uni_id: number | null;
  university: {
    uni_id: number;
    uni_name: string;
    society_name: string | null;
    logo_url: string | null;
    url_slug: string | null;
  } | null;
  secondary_university: {
    uni_id: number;
    uni_name: string;
    society_name: string | null;
    logo_url: string | null;
    url_slug: string | null;
  } | null;
}

interface TeamEntry {
  team_id: number;
  team_name: string;
  game_id: number;
  game_name: string;
  game_image_url: string | null;
  player_role: string | null;
  is_active: boolean;
  is_captain: boolean;
  team_rating: string | null;
}

interface AchievementEntry {
  achievement_id: number;
  competition: string;
  placement: string;
  season: string | null;
  team_name: string | null;
  link_url: string | null;
  game_id: number | null;
  game_name: string | null;
  game_image_url: string | null;
}

interface GameCharacter {
  character_id: number;
  character_name: string;
  icon_url: string | null;
}

interface GameProfile {
  game_id: number;
  game_name: string;
  game_image_url: string | null;
  rank_label: string | null;
  role_label: string | null;
  tracker_url: string | null;
  main_character_ids: number[];
  characters: GameCharacter[]; // populated character objects for selected IDs
}

interface CommitteeRole {
  role_id: number;
  role_name: string;
  role_order: number;
}

interface ExhibitionResult {
  match_id: number;
  challenger_team_id: number;
  challenged_team_id: number;
  challenger_name: string;
  challenged_name: string;
  winner_team_id: number | null;
  score: string | null;
  game_name: string;
  game_image_url: string | null;
  scheduled_at: string | null;
}

// ─── Platform config ────────────────────────────────────────────────────────────

const PLATFORMS: Record<string, {
  label: string;
  placeholder: string;
  svgPath?: string;
  hex: string;
  prefix?: string;
}> = {
  // Social / streaming
  x:          { label: 'Twitter / X',        placeholder: 'username',              svgPath: siX.path,           hex: '#1DA1F2', prefix: 'https://x.com/' },
  instagram:  { label: 'Instagram',           placeholder: 'username',              svgPath: siInstagram.path,   hex: '#E1306C', prefix: 'https://instagram.com/' },
  twitch:     { label: 'Twitch',              placeholder: 'username',              svgPath: siTwitch.path,      hex: '#9146FF', prefix: 'https://twitch.tv/' },
  youtube:    { label: 'YouTube',             placeholder: '@channel',              svgPath: siYoutube.path,     hex: '#FF0000', prefix: 'https://youtube.com/' },
  // PC Gaming
  steam:      { label: 'Steam',               placeholder: 'profile ID or URL',    svgPath: siSteam.path,       hex: '#1b2838', prefix: 'https://steamcommunity.com/id/' },
  battlenet:  { label: 'Battle.net',          placeholder: 'Name#1234',            svgPath: siBattledotnet.path,hex: '#4381C3' },
  riot:       { label: 'Riot ID',             placeholder: 'Name#TAG',             svgPath: siRiotgames.path,   hex: '#EB0029' },
  epic:       { label: 'Epic Games',          placeholder: 'username',             svgPath: siEpicgames.path,   hex: '#2563EB' },
  ubisoft:    { label: 'Ubisoft Connect',     placeholder: 'username',             svgPath: siUbisoft.path,     hex: '#0070f3' },
  // Nintendo
  nintendo:   { label: 'Nintendo (Friend Code)', placeholder: 'SW-XXXX-XXXX-XXXX', hex: '#E60012' },
  splatoon:   { label: 'Splatoon (In-game Name)',placeholder: 'YourName#0000',      hex: '#19D719' },
  // Chat
  discord:    { label: 'Discord',             placeholder: 'username',             svgPath: siDiscord.path,     hex: '#5865F2' },
};

const PLATFORM_KEYS = Object.keys(PLATFORMS);

// ─── Brand SVG Icon ─────────────────────────────────────────────────────────────

const BrandIcon = ({ path, hex, size = 16 }: { path?: string; hex: string; size?: number }) => {
  if (!path) {
    // Nintendo "N" / Splatoon ink blob — custom mini icons
    return null;
  }
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill={hex} style={{ flexShrink: 0 }}>
      <path d={path} />
    </svg>
  );
};

// Colored circle badge for platforms without an SVG (Nintendo, Splatoon)
const LetterBadge = ({ letter, hex }: { letter: string; hex: string }) => (
  <span className="inline-flex items-center justify-center rounded-full font-bold text-white text-xs"
    style={{ width: 20, height: 20, backgroundColor: hex, flexShrink: 0 }}>
    {letter}
  </span>
);

const PlatformIcon = ({ platform, size = 18 }: { platform: string; size?: number }) => {
  const p = PLATFORMS[platform];
  if (!p) return null;
  if (p.svgPath) return <BrandIcon path={p.svgPath} hex={p.hex} size={size} />;
  // Fallback letter badges
  const letters: Record<string, string> = { nintendo: 'N', splatoon: 'S' };
  return <LetterBadge letter={letters[platform] || platform[0].toUpperCase()} hex={p.hex} />;
};

// ─── Avatar ─────────────────────────────────────────────────────────────────────

const Avatar = ({ src, name, size = 96 }: { src: string | null; name: string; size?: number }) => {
  const initials = name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
  return src ? (
    <img src={src} alt={name} className="rounded-full object-cover ring-4 ring-gray-900"
      style={{ width: size, height: size }} />
  ) : (
    <div className="rounded-full flex items-center justify-center font-bold ring-4 ring-gray-900"
      style={{ width: size, height: size, background: 'linear-gradient(135deg,#6366f1,#8b5cf6)', color: '#fff', fontSize: size / 3 }}>
      {initials || '?'}
    </div>
  );
};

// ─── Game icon ──────────────────────────────────────────────────────────────────

const GameIcon = ({ url, name, size = 28 }: { url: string | null; name: string; size?: number }) =>
  url ? (
    <img src={url} alt={name} style={{ width: size, height: size }} className="rounded object-contain flex-shrink-0"
      onError={e => { (e.target as HTMLImageElement).style.display = 'none'; }} />
  ) : (
    <div className="rounded flex items-center justify-center text-xs font-bold text-indigo-300 flex-shrink-0"
      style={{ width: size, height: size, background: 'rgba(99,102,241,0.2)' }}>
      {name[0]}
    </div>
  );

const placementColour = (p: string) => {
  if (/^1(st)?$/.test(p)) return '#FFD700';
  if (/^2(nd)?$/.test(p)) return '#C0C0C0';
  if (/^3(rd)?$/.test(p)) return '#CD7F32';
  return '#818cf8';
};

// ─── Profile checklist item ──────────────────────────────────────────────────────

const ChecklistItem = ({ done, label, onFix }: { done: boolean; label: string; onFix: () => void }) => (
  <div className="flex items-center gap-2">
    <span className="w-4 h-4 rounded-full flex items-center justify-center shrink-0 text-[10px] font-bold"
      style={{ backgroundColor: done ? 'rgba(34,197,94,0.2)' : 'rgba(99,102,241,0.2)', color: done ? '#4ade80' : '#a5b4fc' }}>
      {done ? '✓' : '○'}
    </span>
    <span className="text-xs flex-1" style={{ color: done ? 'rgba(255,255,255,0.4)' : 'rgba(255,255,255,0.7)', textDecoration: done ? 'line-through' : 'none' }}>
      {label}
    </span>
    {!done && (
      <button onClick={onFix} className="text-[10px] px-2 py-0.5 rounded text-indigo-400 hover:text-indigo-300 shrink-0 border border-indigo-500/30 hover:border-indigo-400 transition-colors">
        Fix
      </button>
    )}
  </div>
);

// ─── Section wrapper ─────────────────────────────────────────────────────────────

const Section = ({ title, children, className = '' }: { title: string; children: React.ReactNode; className?: string }) => (
  <div className={`rounded-2xl p-5 ${className}`} style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)' }}>
    <h2 className="text-xs font-semibold uppercase tracking-widest mb-4" style={{ color: 'var(--text-muted)' }}>{title}</h2>
    {children}
  </div>
);

// ─── Premium image uploads (shown in edit modal appearance tab) ─────────────────

const PremiumImageUploads = ({ profile, onSaved, allGames }: { profile: UserProfile; onSaved: () => void; allGames: { game_id: number; game_name: string; image_url: string | null }[] }) => {
  const [bannerUploading, setBannerUploading] = useState(false);
  const [bannerRemoving, setBannerRemoving] = useState(false);
  const [bgUploading, setBgUploading] = useState(false);
  const [bgRemoving, setBgRemoving] = useState(false);
  const [bgFullPage, setBgFullPage] = useState(profile.profile_bg_full_page ?? false);
  const [bgFullPageSaving, setBgFullPageSaving] = useState(false);
  const [accentColor, setAccentColor] = useState(profile.accent_color || '#6366f1');
  const [accentSaving, setAccentSaving] = useState(false);
  const [spotlightGameId, setSpotlightGameId] = useState<number | ''>(profile.spotlight_game_id || '');
  const [spotlightHeadline, setSpotlightHeadline] = useState(profile.spotlight_headline || '');
  const [spotlightSaving, setSpotlightSaving] = useState(false);
  const [focalX, setFocalX] = useState(profile.banner_focal_x ?? 50);
  const [focalY, setFocalY] = useState(profile.banner_focal_y ?? 50);
  const [focalSaving, setFocalSaving] = useState(false);
  const [bgFocalX, setBgFocalX] = useState(profile.profile_bg_focal_x ?? 50);
  const [bgFocalY, setBgFocalY] = useState(profile.profile_bg_focal_y ?? 50);
  const [bgFocalSaving, setBgFocalSaving] = useState(false);
  const [msg, setMsg] = useState('');

  const uploadFile = async (endpoint: string, field: string, file: File, setLoading: (v: boolean) => void) => {
    setLoading(true); setMsg('');
    try {
      const fd = new FormData();
      fd.append(field, file);
      const res = await fetch(endpoint, { method: 'POST', credentials: 'include', body: fd });
      if (!res.ok) throw new Error((await res.json()).error || 'Upload failed');
      setMsg('Saved! Refresh to see changes.');
      onSaved();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Upload failed');
    } finally { setLoading(false); }
  };

  const removeImage = async (endpoint: string, setLoading: (v: boolean) => void) => {
    setLoading(true); setMsg('');
    try {
      const res = await fetch(endpoint, { method: 'DELETE', credentials: 'include' });
      if (!res.ok) throw new Error((await res.json()).error || 'Failed to remove');
      setMsg('Image removed.');
      onSaved();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Failed to remove');
    } finally { setLoading(false); }
  };

  const saveSpotlight = async () => {
    setSpotlightSaving(true); setMsg('');
    try {
      const res = await fetch('/api/users/me/spotlight', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, credentials: 'include',
        body: JSON.stringify({ game_id: spotlightGameId || null, headline: spotlightHeadline || null }),
      });
      if (!res.ok) throw new Error((await res.json()).error || 'Failed');
      setMsg(spotlightGameId ? 'Spotlight saved!' : 'Spotlight cleared!');
      onSaved();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Failed');
    } finally { setSpotlightSaving(false); }
  };

  const saveFocal = async () => {
    setFocalSaving(true); setMsg('');
    try {
      const res = await fetch('/api/users/me/banner-focal', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, credentials: 'include',
        body: JSON.stringify({ focal_x: focalX, focal_y: focalY }),
      });
      if (!res.ok) throw new Error((await res.json()).error || 'Failed');
      setMsg('Banner focus point saved!');
      onSaved();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Failed');
    } finally { setFocalSaving(false); }
  };

  const saveBgFocal = async () => {
    setBgFocalSaving(true); setMsg('');
    try {
      const res = await fetch('/api/users/me/profile-bg-focal', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, credentials: 'include',
        body: JSON.stringify({ focal_x: bgFocalX, focal_y: bgFocalY }),
      });
      if (!res.ok) throw new Error((await res.json()).error || 'Failed');
      setMsg('Background focus point saved!');
      onSaved();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Failed');
    } finally { setBgFocalSaving(false); }
  };

  const saveAccent = async () => {
    setAccentSaving(true); setMsg('');
    try {
      const res = await fetch('/api/users/me/accent-color', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, credentials: 'include',
        body: JSON.stringify({ accent_color: accentColor }),
      });
      if (!res.ok) throw new Error((await res.json()).error || 'Failed');
      setMsg('Accent colour saved!');
      onSaved();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Failed');
    } finally { setAccentSaving(false); }
  };

  const saveBgFullPage = async (val: boolean) => {
    setBgFullPage(val);
    setBgFullPageSaving(true);
    try {
      const res = await fetch('/api/users/me/profile-bg-full-page', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, credentials: 'include',
        body: JSON.stringify({ full_page: val }),
      });
      if (!res.ok) throw new Error((await res.json()).error || 'Failed');
      onSaved();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Failed');
      setBgFullPage(!val); // revert
    } finally { setBgFullPageSaving(false); }
  };

  const inputFileCls = 'flex-1 text-xs text-white/60 file:mr-3 file:py-1.5 file:px-3 file:rounded file:border-0 file:text-xs file:font-medium file:bg-white/10 file:text-white/70 hover:file:bg-white/20 cursor-pointer';

  const RemoveBtn = ({ onClick, loading }: { onClick: () => void; loading: boolean }) => (
    <button
      type="button"
      onClick={onClick}
      disabled={loading}
      className="shrink-0 px-2 py-1.5 rounded text-xs font-medium border border-red-500/30 text-red-400 hover:bg-red-500/10 disabled:opacity-50 transition-colors"
      title="Remove image"
    >
      {loading ? '…' : (
        <svg viewBox="0 0 20 20" fill="currentColor" width={14} height={14} aria-hidden="true">
          <path fillRule="evenodd" d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v6a1 1 0 102 0V8a1 1 0 00-1-1z" clipRule="evenodd" />
        </svg>
      )}
    </button>
  );

  return (
    <div className="border-t border-white/10 pt-4 space-y-4">
      <p className="text-xs font-semibold text-white/30 uppercase tracking-wider">Premium Customisation</p>

      {/* Banner Image */}
      <div>
        <label className="block text-xs font-medium text-white/50 mb-1">Banner Image</label>
        <div className="flex items-center gap-2">
          <input type="file" accept="image/jpeg,image/jpg,image/png,image/webp" className={inputFileCls}
            disabled={bannerUploading}
            onChange={e => e.target.files?.[0] && uploadFile('/api/users/me/banner-image', 'image', e.target.files[0], setBannerUploading)} />
          {profile.banner_image_url && (
            <RemoveBtn onClick={() => removeImage('/api/users/me/banner-image', setBannerRemoving)} loading={bannerRemoving} />
          )}
        </div>
        {bannerUploading && <p className="text-xs text-white/30 mt-1">Uploading…</p>}
        {profile.banner_image_url && (
          <div className="mt-2 space-y-2">
            <FocalPointPicker
              imageUrl={profile.banner_image_url}
              focalX={focalX}
              focalY={focalY}
              desktopAspect={[6, 1]}
              mobileAspect={[2, 1]}
              onChange={(x, y) => { setFocalX(x); setFocalY(y); }}
            />
            <button onClick={saveFocal} disabled={focalSaving}
              className="px-3 py-1 rounded text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50">
              {focalSaving ? 'Saving…' : 'Save Focus Point'}
            </button>
          </div>
        )}
      </div>

      {/* Profile Background */}
      <div>
        <label className="block text-xs font-medium text-white/50 mb-1">Profile Background</label>
        <div className="flex items-center gap-2">
          <input type="file" accept="image/jpeg,image/jpg,image/png,image/webp" className={inputFileCls}
            disabled={bgUploading}
            onChange={e => e.target.files?.[0] && uploadFile('/api/users/me/profile-bg', 'image', e.target.files[0], setBgUploading)} />
          {profile.profile_bg_url && (
            <RemoveBtn onClick={() => removeImage('/api/users/me/profile-bg', setBgRemoving)} loading={bgRemoving} />
          )}
        </div>
        {bgUploading && <p className="text-xs text-white/30 mt-1">Uploading…</p>}
        {profile.profile_bg_url && (
          <div className="mt-2 space-y-2">
            <FocalPointPicker
              imageUrl={profile.profile_bg_url}
              focalX={bgFocalX}
              focalY={bgFocalY}
              desktopAspect={[16, 9]}
              mobileAspect={[9, 16]}
              onChange={(x, y) => { setBgFocalX(x); setBgFocalY(y); }}
            />
            <button onClick={saveBgFocal} disabled={bgFocalSaving}
              className="px-3 py-1 rounded text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50">
              {bgFocalSaving ? 'Saving…' : 'Save Focus Point'}
            </button>
            {/* Full-page toggle */}
            <label className="flex items-center gap-2.5 cursor-pointer select-none pt-1">
              <div
                onClick={() => !bgFullPageSaving && saveBgFullPage(!bgFullPage)}
                className="w-9 h-5 rounded-full transition-colors relative shrink-0"
                style={{ backgroundColor: bgFullPage ? '#6366f1' : 'rgba(255,255,255,0.15)', cursor: bgFullPageSaving ? 'wait' : 'pointer' }}
              >
                <div className="absolute top-0.5 transition-all w-4 h-4 rounded-full bg-white shadow"
                  style={{ left: bgFullPage ? '18px' : '2px' }} />
              </div>
              <span className="text-xs text-white/60">Extend background over banner (full-page wallpaper)</span>
            </label>
          </div>
        )}
      </div>

      {/* Accent Colour */}
      <div>
        <label className="block text-xs font-medium text-white/50 mb-1">Accent Colour</label>
        <p className="text-xs text-white/30 mb-2">Applied throughout your profile — links, badges, and highlights.</p>
        <div className="flex items-center gap-3">
          <input type="color" value={accentColor} onChange={e => setAccentColor(e.target.value)}
            className="w-10 h-10 rounded border border-white/20 cursor-pointer p-0.5 bg-transparent shrink-0" />
          <input className="flex-1 px-3 py-2 rounded-lg bg-white/10 border border-white/20 text-white text-sm focus:outline-none focus:border-indigo-400"
            value={accentColor} onChange={e => setAccentColor(e.target.value)} placeholder="#6366f1" maxLength={7} />
          <button onClick={saveAccent} disabled={accentSaving}
            className="px-3 py-2 rounded-lg text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 shrink-0">
            {accentSaving ? '…' : 'Save'}
          </button>
        </div>
        <div className="mt-2 h-1.5 rounded-full" style={{ background: accentColor }} />
      </div>

      {/* Game Spotlight */}
      <div>
        <label className="block text-xs font-medium text-white/50 mb-1">Game Spotlight</label>
        <div className="space-y-2">
          <select
            value={spotlightGameId}
            onChange={e => setSpotlightGameId(e.target.value ? Number(e.target.value) : '')}
            className="w-full px-3 py-2 rounded-lg border border-white/20 text-white text-sm focus:outline-none focus:border-indigo-400"
            style={{ backgroundColor: 'rgba(255,255,255,0.08)' }}
          >
            <option value="">No spotlight</option>
            {allGames.map(g => (
              <option key={g.game_id} value={g.game_id}>{g.game_name}</option>
            ))}
          </select>
          <input
            className="w-full px-3 py-2 rounded-lg bg-white/10 border border-white/20 text-white placeholder-white/30 focus:outline-none focus:border-amber-400 text-sm"
            value={spotlightHeadline}
            onChange={e => setSpotlightHeadline(e.target.value)}
            placeholder="e.g. Currently maining Jett, looking for a team"
            maxLength={200}
          />
          <button onClick={saveSpotlight} disabled={spotlightSaving}
            className="px-3 py-2 rounded-lg text-xs font-medium text-white bg-amber-600/80 hover:bg-amber-500 disabled:opacity-50">
            {spotlightSaving ? '…' : 'Save Spotlight'}
          </button>
        </div>
      </div>

      {msg && <p className="text-xs" style={{ color: msg.startsWith('Saved') || msg.startsWith('Background') || msg.startsWith('Banner') || msg.startsWith('Spotlight') || msg.startsWith('Image removed') ? '#4ade80' : '#f87171' }}>{msg}</p>}
    </div>
  );
};

// ─── Edit Modal ──────────────────────────────────────────────────────────────────

interface EditModalProps {
  profile: UserProfile;
  gameProfiles: GameProfile[];
  onClose: () => void;
  onSaved: () => void;
}

const PLAYSTYLE_OPTIONS = [
  { value: 'competitive', label: 'Competitive', emoji: '🏆' },
  { value: 'casual',      label: 'Casual',      emoji: '🎮' },
  { value: 'social',      label: 'Social',       emoji: '👥' },
  { value: 'for-fun',     label: 'For Fun',      emoji: '😄' },
];

const BANNER_PRESETS = [
  { label: 'Indigo', value: '#4f46e5' },
  { label: 'Purple', value: '#7c3aed' },
  { label: 'Teal',   value: '#0d9488' },
  { label: 'Rose',   value: '#e11d48' },
  { label: 'Amber',  value: '#d97706' },
  { label: 'Slate',  value: '#334155' },
];

const EditModal = ({ profile, gameProfiles, onClose, onSaved }: EditModalProps) => {
  const [tab, setTab] = useState<'profile' | 'appearance' | 'games'>('profile');
  const [displayName, setDisplayName] = useState(profile.display_name);
  const [bio, setBio] = useState(profile.bio || '');
  const [socials, setSocials] = useState<Record<string, string>>(profile.social_links || {});
  const [realName, setRealName] = useState(profile.real_name || '');
  const [showRealName, setShowRealName] = useState(false); // owners see own real_name; API returns null if hidden
  const [graduationYear, setGraduationYear] = useState(profile.graduation_year ? String(profile.graduation_year) : '');
  const [course, setCourse] = useState(profile.course || '');
  const [bannerColor, setBannerColor] = useState(profile.banner_color || '#4f46e5');
  const [playstyle, setPlaystyle] = useState(profile.preferred_playstyle || '');
  const [pronouns, setPronouns] = useState(profile.pronouns || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [games, setGames] = useState<GameProfile[]>(gameProfiles);
  const [allGames, setAllGames] = useState<{ game_id: number; game_name: string; image_url: string | null }[]>([]);
  const [addingGame, setAddingGame] = useState<number | ''>('');
  const [addRank, setAddRank] = useState('');
  const [addRole, setAddRole] = useState('');

  // Fetch own real_name (since public API hides it if show_real_name=false)
  useEffect(() => {
    fetch('/api/users/me/profile-private', { credentials: 'include' })
      .then(r => r.ok ? r.json() : null)
      .then(d => {
        if (d) {
          setRealName(d.real_name || '');
          setShowRealName(d.show_real_name || false);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    fetch('/api/games').then(r => r.ok ? r.json() : { games: [] }).then(d => setAllGames(d.games || []));
  }, []);

  const inputCls = 'w-full px-3 py-2 rounded-lg bg-white/10 border border-white/20 text-white placeholder-white/30 focus:outline-none focus:border-indigo-400 text-sm';
  // select needs solid background — browsers render option elements with system colours
  const selectCls = 'w-full px-3 py-2 rounded-lg border border-white/20 text-white focus:outline-none focus:border-indigo-400 text-sm';

  const saveProfile = async () => {
    setSaving(true); setError('');
    try {
      const res = await fetch('/api/users/me/profile', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, credentials: 'include',
        body: JSON.stringify({
          display_name: displayName,
          bio,
          social_links: socials,
          real_name: realName,
          show_real_name: showRealName,
          graduation_year: graduationYear ? Number(graduationYear) : null,
          course: course || null,
          banner_color: bannerColor || null,
          preferred_playstyle: playstyle || null,
          pronouns: pronouns || null,
        }),
      });
      if (!res.ok) throw new Error((await res.json()).error || 'Failed');
      onSaved(); onClose();
    } catch (e) { setError(e instanceof Error ? e.message : 'Error'); }
    finally { setSaving(false); }
  };

  const saveGame = async (game_id: number, rank: string | null, role: string | null, charIds: number[], trackerUrl?: string | null) => {
    const res = await fetch('/api/users/me/game-profile', {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, credentials: 'include',
      body: JSON.stringify({ game_id, rank_label: rank, role_label: role, main_character_ids: charIds, tracker_url: trackerUrl ?? null }),
    });
    if (!res.ok) throw new Error(`Failed to save game profile (${res.status})`);
  };

  const removeGame = async (gameId: number) => {
    await fetch(`/api/users/me/game-profile/${gameId}`, { method: 'DELETE', credentials: 'include' });
    setGames(prev => prev.filter(g => g.game_id !== gameId));
  };

  const handleAddGame = async () => {
    if (!addingGame) return;
    const g = allGames.find(x => x.game_id === Number(addingGame));
    if (!g) return;
    try {
      await saveGame(g.game_id, addRank || null, addRole || null, [], null);
      setGames(prev => [...prev, { game_id: g.game_id, game_name: g.game_name, game_image_url: g.image_url, rank_label: addRank || null, role_label: addRole || null, tracker_url: null, main_character_ids: [], characters: [] }]);
      setAddingGame(''); setAddRank(''); setAddRole('');
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to add game');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
      <div className="bg-gray-900 border border-white/10 rounded-2xl w-full max-w-lg shadow-2xl max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10 shrink-0">
          <h2 className="text-lg font-bold text-white">Edit Profile</h2>
          <button onClick={onClose} className="text-white/40 hover:text-white text-2xl leading-none">×</button>
        </div>

        <div className="flex border-b border-white/10 shrink-0 overflow-x-auto">
          {(['profile', 'appearance', 'games'] as const).map(t => (
            <button key={t} onClick={() => setTab(t)}
              className="px-5 py-3 text-sm font-medium whitespace-nowrap transition-colors shrink-0"
              style={{ color: tab === t ? '#818cf8' : 'rgba(255,255,255,0.4)', borderBottom: tab === t ? '2px solid #818cf8' : '2px solid transparent' }}>
              {t === 'profile' ? 'Profile & Links' : t === 'appearance' ? 'Appearance' : 'Game Profiles'}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {tab === 'profile' && <>
            <div>
              <label className="block text-xs font-medium text-white/50 mb-1">Display Name</label>
              <input className={inputCls} value={displayName} onChange={e => setDisplayName(e.target.value)} maxLength={100} />
            </div>
            <div>
              <label className="block text-xs font-medium text-white/50 mb-1">Bio</label>
              <textarea className={`${inputCls} resize-none`} rows={3} value={bio} onChange={e => setBio(e.target.value)} maxLength={profile.is_premium ? 750 : 500} placeholder="Tell people a bit about yourself..." />
              <p className="text-right text-xs text-white/25 mt-0.5">{bio.length}/{profile.is_premium ? 750 : 500}</p>
            </div>

            {/* Personal details */}
            <div className="border-t border-white/10 pt-4 space-y-3">
              <p className="text-xs font-semibold text-white/30 uppercase tracking-wider">Personal Details</p>
              <div>
                <label className="block text-xs font-medium text-white/50 mb-1">Real Name (optional)</label>
                <input className={inputCls} value={realName} onChange={e => setRealName(e.target.value)} maxLength={100} placeholder="Your actual name" />
              </div>
              <label className="flex items-center gap-2.5 cursor-pointer select-none">
                <div
                  onClick={() => setShowRealName(v => !v)}
                  className="w-9 h-5 rounded-full transition-colors relative shrink-0"
                  style={{ backgroundColor: showRealName ? '#6366f1' : 'rgba(255,255,255,0.15)' }}
                >
                  <div className="absolute top-0.5 transition-all w-4 h-4 rounded-full bg-white shadow"
                    style={{ left: showRealName ? '18px' : '2px' }} />
                </div>
                <span className="text-sm text-white/60">Show real name publicly</span>
              </label>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-medium text-white/50 mb-1">Graduation Year</label>
                  <input className={inputCls} value={graduationYear} onChange={e => setGraduationYear(e.target.value)} placeholder="e.g. 2026" type="number" min={1990} max={2100} />
                </div>
                <div>
                  <label className="block text-xs font-medium text-white/50 mb-1">Course / Degree</label>
                  <input className={inputCls} value={course} onChange={e => setCourse(e.target.value)} maxLength={150} placeholder="e.g. Computer Science" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-white/50 mb-2">Preferred Playstyle</label>
                <div className="grid grid-cols-2 gap-2">
                  {PLAYSTYLE_OPTIONS.map(opt => (
                    <button key={opt.value} type="button"
                      onClick={() => setPlaystyle(p => p === opt.value ? '' : opt.value)}
                      className="px-3 py-2 rounded-lg border text-sm text-left transition-all"
                      style={{
                        borderColor: playstyle === opt.value ? '#6366f1' : 'rgba(255,255,255,0.1)',
                        backgroundColor: playstyle === opt.value ? 'rgba(99,102,241,0.15)' : 'transparent',
                        color: playstyle === opt.value ? '#a5b4fc' : 'rgba(255,255,255,0.5)',
                      }}>
                      {opt.emoji} {opt.label}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-white/50 mb-1">Pronouns (optional)</label>
                <input className={inputCls} value={pronouns} onChange={e => setPronouns(e.target.value)} maxLength={50} placeholder="e.g. they/them, she/her, he/him" />
              </div>
            </div>

            <div className="border-t border-white/10 pt-4">
              <label className="block text-xs font-medium text-white/50 mb-3">Social & Gaming Links</label>
              <div className="space-y-2">
                {PLATFORM_KEYS.map(key => {
                  const p = PLATFORMS[key];
                  return (
                    <div key={key} className="flex items-center gap-2.5">
                      <div className="w-5 h-5 flex items-center justify-center shrink-0">
                        <PlatformIcon platform={key} size={16} />
                      </div>
                      <span className="w-36 text-xs text-white/40 shrink-0 truncate">{p.label}</span>
                      <input
                        className={inputCls}
                        value={socials[key] || ''}
                        onChange={e => setSocials(prev => ({ ...prev, [key]: e.target.value }))}
                        placeholder={p.placeholder}
                      />
                    </div>
                  );
                })}
              </div>
            </div>
            {error && <p className="text-red-400 text-sm">{error}</p>}
          </>}

          {tab === 'appearance' && <>
            <div>
              <label className="block text-xs font-medium text-white/50 mb-2">Banner Colour</label>
              <p className="text-xs text-white/30 mb-3">Choose a colour for your profile banner gradient.</p>
              <div className="grid grid-cols-3 gap-2 mb-3">
                {BANNER_PRESETS.map(preset => (
                  <button key={preset.value} type="button"
                    onClick={() => setBannerColor(preset.value)}
                    className="rounded-lg h-10 flex items-center justify-center text-xs font-medium border-2 transition-all"
                    style={{
                      background: `linear-gradient(135deg, ${preset.value}44 0%, ${preset.value} 100%)`,
                      borderColor: bannerColor === preset.value ? '#fff' : 'transparent',
                      color: '#fff',
                    }}>
                    {preset.label}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-3">
                <input
                  type="color"
                  value={bannerColor}
                  onChange={e => setBannerColor(e.target.value)}
                  className="w-10 h-10 rounded border border-white/20 cursor-pointer p-0.5 bg-transparent shrink-0"
                />
                <input
                  className={inputCls}
                  value={bannerColor}
                  onChange={e => setBannerColor(e.target.value)}
                  placeholder="#4f46e5"
                  maxLength={50}
                />
              </div>
              {/* Preview */}
              <div className="mt-3 rounded-xl overflow-hidden" style={{ height: 72,
                background: `linear-gradient(135deg, ${bannerColor}66 0%, ${bannerColor} 60%, ${bannerColor}88 100%)` }}>
                <div className="h-full w-full opacity-20"
                  style={{ backgroundImage: 'repeating-linear-gradient(45deg,rgba(255,255,255,.05) 0,rgba(255,255,255,.05) 1px,transparent 0,transparent 50%)', backgroundSize: '8px 8px' }} />
              </div>
              <p className="text-xs text-white/25 mt-1 text-center">Banner preview</p>
            </div>

            {profile.is_premium ? (
              <PremiumImageUploads profile={profile} onSaved={onSaved} allGames={allGames} />
            ) : (
              <div className="rounded-xl p-4 space-y-3"
                style={{ border: '1.5px dashed #f59e0b55', backgroundColor: 'rgba(245,158,11,0.06)' }}>
                <div className="flex items-center gap-2 mb-1">
                  <svg viewBox="0 0 20 20" fill="#f59e0b" width={16} height={16} aria-hidden="true">
                    <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                  </svg>
                  <span className="text-sm font-semibold" style={{ color: '#f59e0b' }}>Premium Customisation</span>
                </div>
                <ul className="space-y-1">
                  {[
                    'Custom banner image',
                    'Profile background image (with full-page wallpaper mode)',
                    'Extended bio (up to 750 characters)',
                    'Game spotlight section on profile',
                    'Full match history (all-time)',
                  ].map(feat => (
                    <li key={feat} className="flex items-center gap-2 text-xs" style={{ color: 'rgba(255,255,255,0.5)' }}>
                      <span className="w-1 h-1 rounded-full shrink-0" style={{ backgroundColor: '#f59e0b' }} />
                      {feat}
                    </li>
                  ))}
                </ul>
                <p className="text-xs" style={{ color: 'rgba(255,255,255,0.35)' }}>
                  Contact a platform admin to unlock premium.
                </p>
              </div>
            )}

            {error && <p className="text-red-400 text-sm">{error}</p>}
          </>}

          {tab === 'games' && <>
            {games.map(g => (
              <GameEditRow key={g.game_id} entry={g}
                onSave={async (rank, role, charIds, trackerUrl) => {
                  await saveGame(g.game_id, rank, role, charIds, trackerUrl);
                  setGames(prev => prev.map(x => x.game_id === g.game_id ? { ...x, rank_label: rank, role_label: role, main_character_ids: charIds, tracker_url: trackerUrl } : x));
                  onSaved();
                }}
                onRemove={() => removeGame(g.game_id)}
              />
            ))}

            <div className="border border-dashed border-white/15 rounded-xl p-4 space-y-3">
              <p className="text-xs font-medium text-white/50">Add a game</p>
              <select className={selectCls} style={{ backgroundColor: '#1e1b3a' }} value={addingGame}
                onChange={e => setAddingGame(e.target.value === '' ? '' : Number(e.target.value))}>
                <option value="" style={{ backgroundColor: '#1e1b3a' }}>Select a game...</option>
                {allGames.filter(g => !games.find(x => x.game_id === g.game_id)).map(g => (
                  <option key={g.game_id} value={g.game_id} style={{ backgroundColor: '#1e1b3a' }}>{g.game_name}</option>
                ))}
              </select>
              {addingGame !== '' && <>
                <input className={inputCls} value={addRank} onChange={e => setAddRank(e.target.value)} placeholder="Rank (e.g. Diamond 2)" />
                <input className={inputCls} value={addRole} onChange={e => setAddRole(e.target.value)} placeholder="Main role (e.g. Support, Mid)" />
                <button onClick={handleAddGame}
                  className="w-full py-2 rounded-lg text-sm font-medium text-white"
                  style={{ background: 'linear-gradient(135deg,#6366f1,#8b5cf6)' }}>
                  Add Game Profile
                </button>
              </>}
            </div>
          </>}
        </div>

        {(tab === 'profile' || tab === 'appearance') && (
          <div className="px-5 py-4 border-t border-white/10 shrink-0 flex gap-3">
            <button onClick={onClose} className="flex-1 py-2 rounded-lg border border-white/15 text-white/60 text-sm hover:bg-white/5">Cancel</button>
            <button onClick={saveProfile} disabled={saving}
              className="flex-1 py-2 rounded-lg text-sm font-medium text-white disabled:opacity-50"
              style={{ background: 'linear-gradient(135deg,#6366f1,#8b5cf6)' }}>
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

interface GameEditChar { character_id: number; character_name: string; icon_url: string | null; }

const getCharacterTerm = (gameName: string): string => {
  const n = gameName.toLowerCase();
  if (n.includes('valorant'))                                                      return 'Agents';
  if (n.includes('splatoon'))                                                      return 'Weapons';
  if (n.includes('overwatch'))                                                     return 'Heroes';
  if (n.includes('league of legends') || n.includes(' lol'))                      return 'Champions';
  if (n.includes('apex legends'))                                                  return 'Legends';
  if (n.includes('street fighter') || n.includes('tekken') || n.includes('smash') || n.includes('mortal kombat')) return 'Fighters';
  if (n.includes('rocket league'))                                                 return 'Cars';
  if (n.includes('counter-strike') || n.includes('cs2') || n.includes('csgo'))    return 'Maps';
  return 'Characters';
};

const CharacterPicker = ({
  gameId,
  selectedIds,
  onChange,
  term = 'Characters',
  onHasChars,
}: {
  gameId: number;
  selectedIds: number[];
  onChange: (ids: number[]) => void;
  term?: string;
  onHasChars?: (has: boolean) => void;
}) => {
  const [chars, setChars] = useState<GameEditChar[]>([]);
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState(false);
  const [loadingChars, setLoadingChars] = useState(true);
  const MAX = 5;

  useEffect(() => {
    setLoadingChars(true);
    fetch(`/api/games/${gameId}/characters`)
      .then(r => r.ok ? r.json() : { characters: [] })
      .then(d => {
        const list = d.characters || [];
        setChars(list);
        onHasChars?.(list.length > 0);
      })
      .catch(() => { setChars([]); onHasChars?.(false); })
      .finally(() => setLoadingChars(false));
  }, [gameId]);

  if (loadingChars || chars.length === 0) return null;

  // Preserve selection order; first selected = main
  const filtered = chars.filter(c => c.character_name.toLowerCase().includes(search.toLowerCase()));
  const selected = selectedIds
    .map(id => chars.find(c => c.character_id === id))
    .filter((c): c is GameEditChar => Boolean(c));

  const toggle = (id: number) => {
    if (selectedIds.includes(id)) {
      onChange(selectedIds.filter(x => x !== id));
    } else if (selectedIds.length < MAX) {
      onChange([...selectedIds, id]);
    }
  };

  return (
    <div className="space-y-1.5">
      {(open || selected.length > 0) && (
        <p className="text-[10px] text-indigo-300/60">
          ★ First {term.toLowerCase().replace(/s$/, '')} selected = main
        </p>
      )}
      <div className="flex items-center gap-1.5 flex-wrap">
        {selected.map((c, i) => (
          <button key={c.character_id} type="button" onClick={() => toggle(c.character_id)}
            title={`${i === 0 ? 'Main: ' : ''}${c.character_name} (click to remove)`}
            className="relative group flex items-center gap-1 pl-1 pr-2 py-0.5 rounded-full border hover:border-red-400/50 transition-all text-xs text-white/70"
            style={{
              borderColor: i === 0 ? 'rgba(99,102,241,0.6)' : 'rgba(255,255,255,0.15)',
              backgroundColor: i === 0 ? 'rgba(99,102,241,0.18)' : 'rgba(255,255,255,0.05)',
            }}>
            {c.icon_url
              ? <img src={c.icon_url} alt={c.character_name} className="w-5 h-5 rounded-full object-contain" />
              : <span className="w-5 h-5 rounded-full bg-indigo-500/30 flex items-center justify-center text-[9px]">{c.character_name[0]}</span>
            }
            {i === 0 && <span className="text-indigo-400 text-[9px] font-bold">★</span>}
            {c.character_name}
            <span className="opacity-0 group-hover:opacity-100 text-red-400 ml-0.5">×</span>
          </button>
        ))}
        <button type="button" onClick={() => setOpen(v => !v)}
          className="text-xs px-2.5 py-1 rounded-full border border-dashed transition-all"
          style={selected.length === 0 && !open
            ? { borderColor: 'rgba(99,102,241,0.5)', color: 'rgba(165,180,252,0.8)', backgroundColor: 'rgba(99,102,241,0.08)' }
            : { borderColor: 'rgba(255,255,255,0.2)', color: 'rgba(255,255,255,0.4)' }}>
          {open ? 'Close' : selected.length === 0 ? `+ Pick your ${term.toLowerCase()}` : `+ Edit (${selectedIds.length}/${MAX})`}
        </button>
      </div>
      {open && (
        <div className="rounded-xl border border-white/10 p-2 space-y-1.5" style={{ backgroundColor: '#12101e' }}>
          <p className="text-[10px] text-white/30 px-0.5">Select up to {MAX} {term.toLowerCase()}, <span className="text-indigo-300/70">first pick is your main</span></p>
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder={`Search ${term.toLowerCase()}...`}
            className="w-full px-2.5 py-1.5 rounded-lg bg-white/10 border border-white/15 text-white text-xs placeholder-white/30 focus:outline-none focus:border-indigo-400"
          />
          <div className="grid grid-cols-4 sm:grid-cols-6 gap-1 max-h-48 overflow-y-auto">
            {filtered.map(c => {
              const selIdx = selectedIds.indexOf(c.character_id);
              const sel = selIdx !== -1;
              return (
                <button key={c.character_id} type="button" onClick={() => toggle(c.character_id)}
                  disabled={!sel && selectedIds.length >= MAX}
                  title={sel ? (selIdx === 0 ? `Main: ${c.character_name}` : `#${selIdx + 1}: ${c.character_name}`) : c.character_name}
                  className="relative flex flex-col items-center p-1 rounded-lg transition-all disabled:opacity-30"
                  style={{ backgroundColor: sel ? 'rgba(99,102,241,0.25)' : 'transparent',
                    outline: sel ? '1px solid rgba(99,102,241,0.6)' : 'none' }}>
                  {sel && (
                    <span className="absolute top-0.5 right-0.5 text-[8px] font-bold leading-none px-0.5 rounded"
                      style={{ backgroundColor: selIdx === 0 ? '#6366f1' : 'rgba(99,102,241,0.5)', color: '#fff' }}>
                      {selIdx === 0 ? '★' : selIdx + 1}
                    </span>
                  )}
                  {c.icon_url
                    ? <img src={c.icon_url} alt={c.character_name} className="w-8 h-8 object-contain rounded" />
                    : <div className="w-8 h-8 rounded bg-white/10 flex items-center justify-center text-xs text-white/50">{c.character_name[0]}</div>
                  }
                  <span className="text-[8px] text-white/40 truncate w-full text-center mt-0.5">{c.character_name}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

const GameEditRow = ({ entry, onSave, onRemove }: {
  entry: GameProfile;
  onSave: (rank: string | null, role: string | null, charIds: number[], trackerUrl: string | null) => Promise<void>;
  onRemove: () => void;
}) => {
  const [rank, setRank] = useState(entry.rank_label || '');
  const [role, setRole] = useState(entry.role_label || '');
  const [trackerUrl, setTrackerUrl] = useState(entry.tracker_url || '');
  const [charIds, setCharIds] = useState<number[]>(entry.main_character_ids || []);
  const [hasChars, setHasChars] = useState<boolean | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveErr, setSaveErr] = useState('');
  const [savedOk, setSavedOk] = useState(false);
  const term = getCharacterTerm(entry.game_name);

  const doSave = async (newCharIds?: number[]) => {
    setSaving(true); setSaveErr(''); setSavedOk(false);
    try {
      await onSave(rank || null, role || null, newCharIds ?? charIds, trackerUrl || null);
      setSavedOk(true);
      setTimeout(() => setSavedOk(false), 1500);
    } catch (e) {
      setSaveErr(e instanceof Error ? e.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const handleCharChange = (ids: number[]) => {
    setCharIds(ids);
    doSave(ids);
  };

  return (
    <div className="border border-white/10 rounded-xl p-3 space-y-2.5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <GameIcon url={entry.game_image_url} name={entry.game_name} size={20} />
          <span className="text-sm font-medium text-white">{entry.game_name}</span>
        </div>
        <button onClick={onRemove} className="text-xs text-red-400/60 hover:text-red-400">Remove</button>
      </div>
      <div className="flex flex-wrap gap-2">
        <input className="flex-1 min-w-[100px] px-2.5 py-1.5 rounded bg-white/10 border border-white/15 text-white text-sm focus:outline-none focus:border-indigo-400" value={rank} onChange={e => setRank(e.target.value)} placeholder="Rank" />
        <input className="flex-1 min-w-[100px] px-2.5 py-1.5 rounded bg-white/10 border border-white/15 text-white text-sm focus:outline-none focus:border-indigo-400" value={role} onChange={e => setRole(e.target.value)} placeholder="Role" />
        <button onClick={() => doSave()} disabled={saving}
          className="px-3 py-1.5 rounded text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 shrink-0">
          {saving ? '...' : savedOk ? 'Saved' : 'Save'}
        </button>
      </div>
      <div>
        <label className="block text-xs font-medium mb-1" style={{ color: 'rgba(165,180,252,0.7)' }}>
          Tracker URL <span className="font-normal text-white/30">(optional, e.g. tracker.gg profile)</span>
        </label>
        <input
          className="w-full px-2.5 py-1.5 rounded bg-white/10 border border-white/15 text-white text-sm focus:outline-none focus:border-indigo-400 placeholder-white/20"
          value={trackerUrl}
          onChange={e => setTrackerUrl(e.target.value)}
          placeholder="https://tracker.gg/..."
          type="url"
        />
      </div>
      {saveErr && <p className="text-xs text-red-400">{saveErr}</p>}
      {/* CharacterPicker fires onHasChars once loaded; label only shows when chars exist */}
      {hasChars === true && (
        <p className="text-xs font-medium mb-1.5" style={{ color: 'rgba(165,180,252,0.7)' }}>
          {term} <span className="font-normal text-white/30">(up to 5, first = main)</span>
        </p>
      )}
      <CharacterPicker
        gameId={entry.game_id}
        selectedIds={charIds}
        onChange={handleCharChange}
        term={term}
        onHasChars={setHasChars}
      />
    </div>
  );
};

// ─── Main Page ──────────────────────────────────────────────────────────────────

const NUDGE_KEY = 'profile_nudge_dismissed';

const UserProfilePage = () => {
  const { username } = useParams<{ username: string }>();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [teams, setTeams] = useState<TeamEntry[]>([]);
  const [achievements, setAchievements] = useState<AchievementEntry[]>([]);
  const [gameProfiles, setGameProfiles] = useState<GameProfile[]>([]);
  const [committeeRoles, setCommitteeRoles] = useState<CommitteeRole[]>([]);
  const [exhibitionResults, setExhibitionResults] = useState<ExhibitionResult[]>([]);
  const [exhibitionResultsTruncated, setExhibitionResultsTruncated] = useState(false);
  const [gameCharAvailable, setGameCharAvailable] = useState<Record<number, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [serverError, setServerError] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [nudgeDismissed, setNudgeDismissed] = useState(() => {
    try { return localStorage.getItem(NUDGE_KEY) === 'true'; } catch { return false; }
  });

  const isOwn = !!user && profile?.username?.toLowerCase() === user.username?.toLowerCase();

  const dismissNudge = () => {
    setNudgeDismissed(true);
    try { localStorage.setItem(NUDGE_KEY, 'true'); } catch {}
  };

  const fetchProfile = useCallback(async () => {
    if (!username) return;
    try {
      const res = await fetch(`/api/users/${username}`);
      if (res.status === 404) { setNotFound(true); return; }
      if (!res.ok) { setServerError(true); return; }
      const data = await res.json();
      setProfile(data.profile);
      setTeams(data.teams || []);
      setAchievements(data.achievements || []);
      setGameProfiles(data.game_profiles || []);
      setCommitteeRoles(data.committee_roles || []);
      setExhibitionResults(data.exhibition_results || []);
      setExhibitionResultsTruncated(data.exhibition_results_truncated || false);
    } catch { setServerError(true); }
    finally { setLoading(false); }
  }, [username]);

  useEffect(() => { fetchProfile(); }, [fetchProfile]);

  // Pre-fetch character availability per game so we can gate tips correctly
  useEffect(() => {
    if (gameProfiles.length === 0) return;
    gameProfiles.forEach(g => {
      fetch(`/api/games/${g.game_id}/characters`)
        .then(r => r.ok ? r.json() : { characters: [] })
        .then(d => setGameCharAvailable(prev => ({ ...prev, [g.game_id]: (d.characters || []).length > 0 })))
        .catch(() => setGameCharAvailable(prev => ({ ...prev, [g.game_id]: false })));
    });
  }, [gameProfiles]);

  if (loading) return (
    <div className="min-h-screen flex items-center justify-center" style={{ background: 'var(--bg-primary)' }}>
      <div className="w-10 h-10 rounded-full border-2 border-indigo-400 border-t-transparent animate-spin" />
    </div>
  );

  if (serverError) return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-4" style={{ background: 'var(--bg-primary)' }}>
      <p style={{ color: 'var(--text-secondary)' }} className="text-lg">Failed to load profile</p>
      <button onClick={() => navigate(window.history.state?.idx ? -1 : '/')} className="text-indigo-400 hover:underline text-sm">← Go back</button>
    </div>
  );

  if (notFound || !profile) return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-4" style={{ background: 'var(--bg-primary)' }}>
      <p style={{ color: 'var(--text-secondary)' }} className="text-lg">User not found</p>
      <button onClick={() => navigate(window.history.state?.idx ? -1 : '/')} className="text-indigo-400 hover:underline text-sm">← Go back</button>
    </div>
  );

  const activeTeams  = teams.filter(t => t.is_active);
  const pastTeams    = teams.filter(t => !t.is_active);
  const socialLinks  = Object.entries(profile.social_links || {}).filter(([, v]) => v);
  const hasLeftCol   = !!profile.bio || socialLinks.length > 0;
  const effectiveAccent = profile.accent_color || profile.banner_color || '#6366f1';

  return (
    <div className="min-h-screen relative" style={{
      background: 'var(--bg-primary)',
      color: 'var(--text-primary)',
      '--accent': effectiveAccent,
      '--accent-dim': `${effectiveAccent}33`,
      '--accent-mid': `${effectiveAccent}88`,
    } as React.CSSProperties}>

      {/* Premium profile background */}
      {profile.is_premium && profile.profile_bg_url && (
        <img
          src={profile.profile_bg_url}
          alt=""
          className="absolute inset-0 w-full h-full object-cover pointer-events-none select-none"
          style={{
            opacity: profile.profile_bg_full_page ? 0.30 : 0.07,
            zIndex: 0,
            objectPosition: `${profile.profile_bg_focal_x ?? 50}% ${profile.profile_bg_focal_y ?? 50}%`,
          }}
        />
      )}

      {/* ── Banner + Avatar header ── */}
      {(() => {
        const c = profile.banner_color || '#4f46e5';
        const AVATAR_SIZE = 112;
        const OVERLAP = AVATAR_SIZE / 2; // 56px below banner bottom
        return (
          <>
            {/* Banner (overflow visible so avatar peeks below) */}
            <div className="relative w-full" style={{ height: 180, overflow: 'visible', zIndex: 0 }}>
              {/* Banner image (premium) or gradient fill */}
              <div className="absolute inset-0 overflow-hidden">
                {profile.is_premium && profile.banner_image_url && !profile.profile_bg_full_page ? (
                  <img
                    src={profile.banner_image_url}
                    alt=""
                    className="w-full h-full object-cover"
                    style={{ objectPosition: `${profile.banner_focal_x ?? 50}% ${profile.banner_focal_y ?? 50}%` }}
                  />
                ) : profile.is_premium && profile.profile_bg_full_page ? (
                  // Full-page mode: show a frosted dark overlay over the bg image instead of the gradient
                  <div className="absolute inset-0" style={{ backgroundColor: 'rgba(0,0,0,0.35)' }} />
                ) : (
                  <>
                    <div className="absolute inset-0" style={{
                      background: `linear-gradient(135deg, ${c}44 0%, ${c}cc 50%, ${c}aa 100%)`,
                    }} />
                    <div className="absolute inset-0"
                      style={{ backgroundImage: 'repeating-linear-gradient(45deg,rgba(255,255,255,.04) 0,rgba(255,255,255,.04) 1px,transparent 0,transparent 50%)', backgroundSize: '8px 8px' }} />
                  </>
                )}
              </div>

              {/* Coloured separator at banner bottom — visually divides banner from page content */}
              <div className="absolute bottom-0 left-0 right-0" style={{ height: 3, backgroundColor: effectiveAccent, zIndex: 2 }} />

              {/* Back button */}
              <div className="absolute top-4 left-4 z-10">
                <button onClick={() => navigate(window.history.state?.idx ? -1 : '/')} className="flex items-center gap-1 text-white/60 hover:text-white text-sm transition-colors">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" /></svg>
                  Back
                </button>
              </div>

              {/* Avatar + Edit — anchored to bottom of banner, poking below */}
              <div className="absolute left-0 right-0 z-10" style={{ bottom: -OVERLAP }}>
                <div className="max-w-6xl mx-auto px-4 sm:px-8 flex items-end justify-between">
                  <Avatar src={profile.avatar_url} name={profile.display_name} size={AVATAR_SIZE} />
                  <div className="flex items-center gap-2" style={{ marginBottom: 4 }}>
                    <ShareButton
                      url={`/user/${profile.username}`}
                      title={profile.display_name}
                      style={{ backgroundColor: 'rgba(0,0,0,0.45)', backdropFilter: 'blur(6px)', color: 'rgba(255,255,255,0.85)' }}
                    />
                    {isOwn && (
                      <button onClick={() => setEditOpen(true)}
                        className="px-5 py-2 rounded-lg text-sm font-medium transition-colors hover:opacity-90"
                        style={{ backgroundColor: 'rgba(0,0,0,0.45)', backdropFilter: 'blur(6px)', border: '1px solid rgba(255,255,255,0.2)', color: 'rgba(255,255,255,0.85)' }}>
                        Edit Profile
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Spacer so content clears the avatar */}
            <div style={{ height: OVERLAP + 16 }} />
          </>
        );
      })()}

      {/* ── Verification banner (own profile, unverified) ── */}
      {isOwn && !user?.verified && (
        <div className="max-w-6xl mx-auto px-4 sm:px-8 mb-4">
          <div className="rounded-xl p-4 flex items-start gap-3"
            style={{ backgroundColor: 'rgba(234,179,8,0.1)', border: '1px solid rgba(234,179,8,0.35)' }}>
            <svg className="w-5 h-5 mt-0.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" style={{ color: '#fbbf24' }}>
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
            <div className="flex-1">
              <p className="text-sm font-semibold" style={{ color: '#fbbf24' }}>Your account is not yet verified</p>
              <p className="text-xs mt-0.5" style={{ color: 'rgba(251,191,36,0.75)' }}>
                Verify your university email to unlock members-only content, the committee portal, and your Discord verified role.
              </p>
            </div>
            <a
              href="/settings"
              className="shrink-0 px-3 py-1.5 rounded-lg text-xs font-semibold text-white"
              style={{ background: 'linear-gradient(135deg,#f59e0b,#d97706)' }}
            >
              Verify now
            </a>
          </div>
        </div>
      )}

      {/* ── Profile setup checklist banner (own profile, sparse) ── */}
      {isOwn && !nudgeDismissed && (() => {
        const hasBio = !!profile.bio;
        const hasGameProfiles = gameProfiles.length > 0;
        const hasCharacters = gameProfiles.some(g => g.main_character_ids.length > 0);
        // Only nudge about characters if at least one of the user's games actually has characters defined
        const anyGameHasChars = gameProfiles.some(g => gameCharAvailable[g.game_id] === true);
        const needsCharCheck = anyGameHasChars && !hasCharacters;
        const allDone = hasBio && hasGameProfiles && (!needsCharCheck);
        if (allDone) return null;
        return (
          <div className="max-w-6xl mx-auto px-4 sm:px-8 mb-4">
            <div className="rounded-xl p-4 flex items-start gap-3"
              style={{ backgroundColor: 'rgba(99,102,241,0.12)', border: '1px solid rgba(99,102,241,0.3)' }}>
              <div className="flex-1 space-y-2">
                <p className="text-sm font-semibold" style={{ color: '#a5b4fc' }}>Complete your profile</p>
                <div className="space-y-1">
                  <ChecklistItem done={hasBio} label="Add a bio" onFix={() => setEditOpen(true)} />
                  <ChecklistItem done={hasGameProfiles} label="Add at least one game profile" onFix={() => setEditOpen(true)} />
                  {needsCharCheck && (
                    <ChecklistItem done={hasCharacters} label="Add characters to your game profiles" onFix={() => setEditOpen(true)} />
                  )}
                </div>
              </div>
              <button onClick={dismissNudge} className="text-white/30 hover:text-white/60 transition-colors text-lg leading-none shrink-0" title="Dismiss">×</button>
            </div>
          </div>
        );
      })()}

      {/* ── Profile header (name, badges, etc.) ── */}
      <div className="max-w-6xl mx-auto px-4 sm:px-8">

        {/* Name / meta */}
        <div className="mb-6">
          <h1 className="text-3xl font-bold tracking-tight" style={{ color: 'var(--text-primary)' }}>{profile.display_name}</h1>
          {profile.real_name && (
            <p className="text-base mt-0.5 font-medium" style={{ color: 'var(--text-secondary)' }}>{profile.real_name}</p>
          )}
          <p className="text-sm mt-0.5" style={{ color: 'var(--text-muted)' }}>
            @{profile.username}
            {profile.pronouns && <span> · {profile.pronouns}</span>}
          </p>

          {/* Course / Graduation */}
          {(profile.course || profile.graduation_year) && (
            <p className="text-sm mt-1.5" style={{ color: 'var(--text-secondary)' }}>
              {[profile.course, profile.graduation_year ? `Class of ${profile.graduation_year}` : null].filter(Boolean).join(' · ')}
            </p>
          )}

          {/* Badges */}
          <div className="flex flex-wrap gap-2 mt-3">
            {profile.is_premium && <PremiumBadge variant="user" size={14} />}
            {profile.is_alumni && (
              <span className="px-3 py-1 rounded-full text-xs font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/25">Alumni</span>
            )}
            {profile.preferred_playstyle && (() => {
              const opt = PLAYSTYLE_OPTIONS.find(o => o.value === profile.preferred_playstyle);
              return opt ? (
                <span className="px-3 py-1 rounded-full text-xs font-semibold"
                  style={{ backgroundColor: 'var(--bg-tertiary)', color: 'var(--text-secondary)', border: '1px solid var(--border)' }}>
                  {opt.emoji} {opt.label}
                </span>
              ) : null;
            })()}
            {committeeRoles.map(r => (
              <span key={r.role_id} className="px-3 py-1 rounded-full text-xs font-semibold bg-indigo-500/15 text-indigo-300 border border-indigo-500/25">
                {r.role_name}
              </span>
            ))}
          </div>

          {/* University */}
          {profile.university && (
            <div className="flex flex-wrap items-center gap-3 mt-3">
              <a
                href={profile.university.url_slug ? `/university/${profile.university.url_slug}` : `/university/${profile.university.uni_id}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 group"
              >
                {profile.university.logo_url && (
                  <img src={profile.university.logo_url} alt="" className="w-5 h-5 rounded object-contain" />
                )}
                <span className="text-sm transition-colors underline-offset-2 group-hover:underline" style={{ color: 'var(--text-secondary)' }}>
                  {profile.university.society_name || profile.university.uni_name}
                </span>
              </a>
              {profile.secondary_university && (
                <a
                  href={profile.secondary_university.url_slug ? `/university/${profile.secondary_university.url_slug}` : `/university/${profile.secondary_university.uni_id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs group"
                  style={{ backgroundColor: 'rgba(99,102,241,0.15)', color: 'var(--text-secondary)', border: '1px solid rgba(99,102,241,0.3)' }}
                >
                  {profile.secondary_university.logo_url && (
                    <img src={profile.secondary_university.logo_url} alt="" className="w-3.5 h-3.5 rounded object-contain" />
                  )}
                  <span className="group-hover:underline underline-offset-2">{profile.secondary_university.society_name || profile.secondary_university.uni_name}</span>
                </a>
              )}
            </div>
          )}

          {/* W/L/D overall exhibition record (free feature) */}
          {exhibitionResults.length > 0 && (() => {
            const totalWins   = exhibitionResults.filter(r => teams.some(t => t.team_id === r.winner_team_id)).length;
            const totalLosses = exhibitionResults.filter(r => r.winner_team_id !== null && !teams.some(t => t.team_id === r.winner_team_id)).length;
            const totalDraws  = exhibitionResults.filter(r => r.winner_team_id === null).length;
            return (
              <div className="flex items-center gap-2 mt-3">
                <span className="text-xs font-semibold px-2 py-1 rounded"
                  style={{ backgroundColor: 'rgba(34,197,94,0.12)', color: '#4ade80' }}>
                  {totalWins}W
                </span>
                <span className="text-xs font-semibold px-2 py-1 rounded"
                  style={{ backgroundColor: 'rgba(239,68,68,0.12)', color: '#f87171' }}>
                  {totalLosses}L
                </span>
                {totalDraws > 0 && (
                  <span className="text-xs font-semibold px-2 py-1 rounded"
                    style={{ backgroundColor: 'rgba(100,116,139,0.15)', color: '#94a3b8' }}>
                    {totalDraws}D
                  </span>
                )}
                <span className="text-xs" style={{ color: 'var(--text-muted)' }}>exhibition record</span>
                {exhibitionResultsTruncated && (
                  <span className="text-xs" style={{ color: 'rgba(245,158,11,0.8)' }}>(last 5 shown)</span>
                )}
              </div>
            );
          })()}
        </div>

        {/* ── Two-column body ── */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 pb-16">

          {/* Left column (1/3) */}
          {hasLeftCol && (
            <div className="lg:col-span-1 space-y-5 order-2 lg:order-1">
              {profile.bio && (
                <Section title="About">
                  <p className="text-sm leading-relaxed whitespace-pre-line" style={{ color: 'var(--text-secondary)' }}>{profile.bio}</p>
                </Section>
              )}

              {socialLinks.length > 0 && (
                <Section title="Links & Accounts">
                  <div className="space-y-2.5">
                    {socialLinks.map(([key, value]) => {
                      const p = PLATFORMS[key];
                      if (!p || !value) return null;
                      const href = p.prefix ? `${p.prefix}${value}` : null;
                      const inner = (
                        <div className="flex items-center gap-2.5 group">
                          <div className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
                            style={{ backgroundColor: `${p.hex}22` }}>
                            <PlatformIcon platform={key} size={14} />
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>{p.label}</p>
                            <p className="text-sm truncate group-hover:text-indigo-400 transition-colors" style={{ color: 'var(--text-primary)' }}>{value}</p>
                          </div>
                          {href && (
                            <svg className="w-3.5 h-3.5 group-hover:text-indigo-400 ml-auto shrink-0" style={{ color: 'var(--text-muted)' }} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                            </svg>
                          )}
                        </div>
                      );
                      return href ? (
                        <a key={key} href={href} target="_blank" rel="noopener noreferrer">{inner}</a>
                      ) : (
                        <div key={key}>{inner}</div>
                      );
                    })}
                  </div>
                </Section>
              )}
            </div>
          )}

          {/* Right column (2/3 or full) */}
          <div className={`${hasLeftCol ? 'lg:col-span-2' : 'lg:col-span-3'} space-y-5 order-1 lg:order-2`}>

            {/* Game Spotlight (premium) */}
            {profile.is_premium && profile.spotlight_game_id && (
              <div className="rounded-2xl p-5 relative overflow-hidden"
                style={{ backgroundColor: 'var(--surface)', border: '2px solid rgba(245,158,11,0.3)', background: 'linear-gradient(135deg, rgba(245,158,11,0.08) 0%, var(--surface) 60%)' }}>
                <div className="flex items-center gap-2 mb-3">
                  <svg viewBox="0 0 24 24" width={16} height={16} fill="#f59e0b">
                    <path d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z" />
                  </svg>
                  <span className="text-xs font-semibold uppercase tracking-widest" style={{ color: '#f59e0b' }}>Spotlight</span>
                </div>
                <div className="flex items-center gap-3">
                  <GameIcon url={profile.spotlight_game_image_url} name={profile.spotlight_game_name!} size={44} />
                  <div>
                    <p className="text-base font-bold" style={{ color: 'var(--text-primary)' }}>{profile.spotlight_game_name}</p>
                    {profile.spotlight_headline && (
                      <p className="text-sm mt-0.5" style={{ color: 'var(--text-secondary)' }}>{profile.spotlight_headline}</p>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Teams */}
            {activeTeams.length > 0 && (
              <Section title="Teams">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {activeTeams.map(t => (
                    <TeamCard key={t.team_id} team={t}
                      exhibitionResults={exhibitionResults.filter(r =>
                        r.challenger_team_id === t.team_id || r.challenged_team_id === t.team_id
                      )} />
                  ))}
                </div>
              </Section>
            )}

            {/* Game Profiles */}
            {gameProfiles.length > 0 && (
              <Section title="Game Profiles">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {gameProfiles.map(g => (
                    <div key={g.game_id} className="flex flex-col gap-2 p-3.5 rounded-xl"
                      style={{ backgroundColor: 'var(--bg-tertiary)', border: '1px solid var(--border)' }}>
                      <div className="flex items-center gap-3">
                        <GameIcon url={g.game_image_url} name={g.game_name} size={36} />
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>{g.game_name}</p>
                          <div className="flex flex-wrap gap-x-2 gap-y-0.5 mt-0.5">
                            {g.rank_label && <span className="text-xs font-medium text-indigo-400">{g.rank_label}</span>}
                            {g.role_label && <span className="text-xs" style={{ color: 'var(--text-muted)' }}>{g.role_label}</span>}
                          </div>
                        </div>
                        {g.tracker_url && (
                          <a href={g.tracker_url} target="_blank" rel="noopener noreferrer"
                            title="View tracker profile"
                            className="shrink-0 flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium transition-colors hover:opacity-80"
                            style={{ backgroundColor: 'var(--bg-secondary)', color: 'var(--text-muted)', border: '1px solid var(--border)' }}>
                            <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                            </svg>
                            Tracker
                          </a>
                        )}
                      </div>
                      {g.characters && g.characters.length > 0 && (
                        <div className="flex items-center gap-1.5 flex-wrap pt-1" style={{ borderTop: '1px solid var(--border)' }}>
                          {g.characters.map((c, i) => (
                            <div key={c.character_id} title={c.character_name}
                              className="flex items-center gap-1 px-1.5 py-0.5 rounded-full text-xs"
                              style={{ color: 'var(--text-secondary)', backgroundColor: i === 0 ? 'rgba(99,102,241,0.18)' : 'var(--bg-secondary)' }}>
                              {c.icon_url
                                ? <img src={c.icon_url} alt={c.character_name} className="w-4 h-4 object-contain rounded-full" />
                                : <span className="w-4 h-4 rounded-full bg-white/10 text-center text-[9px] leading-4">{c.character_name[0]}</span>
                              }
                              <span className="truncate max-w-[72px]">{c.character_name}</span>
                              {i === 0 && <span className="text-indigo-400 text-[9px]">★</span>}
                            </div>
                          ))}
                        </div>
                      )}
                      {/* Character reminder tip — only show when the game actually has characters configured */}
                      {isOwn && g.main_character_ids.length === 0 && gameCharAvailable[g.game_id] === true && (
                        <p className="text-[11px] pt-1 border-t" style={{ borderColor: 'var(--border)', color: 'rgba(165,180,252,0.6)' }}>
                          Tip: Add your main characters so teammates know your playstyle!{' '}
                          <button onClick={() => setEditOpen(true)} className="underline hover:text-indigo-400 transition-colors">Add now</button>
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </Section>
            )}

            {/* Achievements */}
            {achievements.length > 0 && (
              <Section title="Achievements">
                <div className="space-y-2">
                  {achievements.map(a => (
                    <div key={a.achievement_id} className="flex items-center gap-3 p-3.5 rounded-xl"
                      style={{ backgroundColor: 'var(--bg-tertiary)', border: '1px solid var(--border)' }}>
                      <span className="text-xl font-black w-10 text-center shrink-0"
                        style={{ color: placementColour(a.placement) }}>{a.placement}</span>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>{a.competition}</p>
                        <div className="flex flex-wrap items-center gap-x-2 mt-0.5">
                          {a.game_name && (
                            <span className="flex items-center gap-1">
                              <GameIcon url={a.game_image_url} name={a.game_name} size={14} />
                              <span className="text-xs" style={{ color: 'var(--text-muted)' }}>{a.game_name}</span>
                            </span>
                          )}
                          {a.team_name && <span className="text-xs" style={{ color: 'var(--text-muted)' }}>· {a.team_name}</span>}
                          {a.season && <span className="text-xs" style={{ color: 'var(--text-muted)' }}>· {a.season}</span>}
                        </div>
                      </div>
                      {a.link_url && (
                        <a href={a.link_url} target="_blank" rel="noopener noreferrer"
                          className="text-xs text-indigo-400 hover:text-indigo-300 shrink-0">View →</a>
                      )}
                    </div>
                  ))}
                </div>
              </Section>
            )}

            {/* Past Teams */}
            {pastTeams.length > 0 && (
              <Section title="Past Teams">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 opacity-60">
                  {pastTeams.map(t => (
                    <TeamCard key={`${t.team_id}-past`} team={t}
                      exhibitionResults={exhibitionResults.filter(r =>
                        r.challenger_team_id === t.team_id || r.challenged_team_id === t.team_id
                      )} />
                  ))}
                </div>
              </Section>
            )}

            {/* Empty state for own profile */}
            {isOwn && activeTeams.length === 0 && gameProfiles.length === 0 && achievements.length === 0 && (
              <div className="flex flex-col items-center justify-center gap-3 py-16 text-center">
                <p className="text-base" style={{ color: 'var(--text-muted)' }}>Your profile is looking a bit empty</p>
                <button onClick={() => setEditOpen(true)}
                  className="px-5 py-2 rounded-lg text-sm font-medium text-white"
                  style={{ background: 'linear-gradient(135deg,#6366f1,#8b5cf6)' }}>
                  Set up your profile
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {editOpen && profile && (
        <EditModal profile={profile} gameProfiles={gameProfiles} onClose={() => setEditOpen(false)} onSaved={fetchProfile} />
      )}
    </div>
  );
};

const TeamCard = ({ team, exhibitionResults = [] }: { team: TeamEntry; exhibitionResults?: ExhibitionResult[] }) => {
  const wins   = exhibitionResults.filter(r => r.winner_team_id === team.team_id).length;
  const losses = exhibitionResults.filter(r => r.winner_team_id !== null && r.winner_team_id !== team.team_id).length;
  const draws  = exhibitionResults.filter(r => r.winner_team_id === null).length;

  return (
    <Link to={`/team/${team.team_id}`}
      className="flex items-center gap-3 p-3.5 rounded-xl transition-opacity hover:opacity-85 block"
      style={{ backgroundColor: 'var(--bg-tertiary)', border: '1px solid var(--border)' }}>
      <GameIcon url={team.game_image_url} name={team.game_name} size={32} />
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <p className="text-sm font-semibold truncate" style={{ color: 'var(--text-primary)' }}>{team.team_name}</p>
          {team.is_captain && (
            <span className="shrink-0 flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-bold"
              style={{ backgroundColor: 'rgba(234,179,8,0.15)', color: '#eab308', border: '1px solid rgba(234,179,8,0.3)' }}
              title="Team Captain">
              ★ Captain
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
          <p className="text-xs truncate" style={{ color: 'var(--text-muted)' }}>{team.game_name}{team.player_role ? ` · ${team.player_role}` : ''}</p>
          {team.team_rating && (
            <span className="shrink-0 px-1.5 py-0.5 rounded-full text-[10px] font-semibold"
              style={{ backgroundColor: 'rgba(99,102,241,0.15)', color: '#a5b4fc', border: '1px solid rgba(99,102,241,0.25)' }}>
              {team.team_rating} Team
            </span>
          )}
        </div>
        {exhibitionResults.length > 0 && (
          <div className="flex items-center gap-1 mt-1">
            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded"
              style={{ backgroundColor: 'rgba(34,197,94,0.12)', color: '#4ade80' }}>
              {wins}W
            </span>
            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded"
              style={{ backgroundColor: 'rgba(239,68,68,0.12)', color: '#f87171' }}>
              {losses}L
            </span>
            {draws > 0 && (
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded"
                style={{ backgroundColor: 'rgba(100,116,139,0.15)', color: '#94a3b8' }}>
                {draws}D
              </span>
            )}
            <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>exhibition</span>
          </div>
        )}
      </div>
    </Link>
  );
};

export default UserProfilePage;
