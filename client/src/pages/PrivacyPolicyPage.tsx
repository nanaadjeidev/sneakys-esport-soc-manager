import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import homeTheme from '../config/homeTheme';
import GridBackground from '../components/GridBackground';

const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="mb-8">
    <h2 className="text-lg font-semibold mb-3" style={{ color: homeTheme.text.primary }}>
      {title}
    </h2>
    <div className="space-y-3 text-sm leading-relaxed" style={{ color: homeTheme.text.secondary }}>
      {children}
    </div>
  </section>
);

export default function PrivacyPolicyPage() {
  return (
    <div className="min-h-screen relative" style={{ backgroundColor: homeTheme.background.primary, color: homeTheme.text.primary }}>
      <GridBackground />

      <div className="relative z-10 max-w-3xl mx-auto px-4 sm:px-6 py-12">
        {/* Back nav */}
        <Link
          to="/"
          className="inline-flex items-center gap-2 text-sm mb-10"
          style={{ color: homeTheme.text.muted }}
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
          Back to home
        </Link>

        {/* Content card */}
        <div
          className="rounded-2xl px-6 sm:px-10 py-10"
          style={{
            background: 'rgba(12, 10, 28, 0.72)',
            backdropFilter: 'blur(18px)',
            WebkitBackdropFilter: 'blur(18px)',
            border: '1px solid rgba(99,102,241,0.18)',
            boxShadow: '0 8px 40px rgba(0,0,0,0.4)',
          }}
        >
          <h1 className="text-3xl font-bold mb-2" style={{ color: homeTheme.text.primary }}>
            Privacy Policy
          </h1>
          <p className="text-sm mb-10" style={{ color: homeTheme.text.muted }}>
            Last updated: May 2026
          </p>

          <Section title="1. Who we are">
            <p>
              Sneaky's Esports Uni Hub ("the Platform") is a management tool built for university esports societies. It is operated as a community project and is not a commercial product. References to "we", "us", or "our" in this policy refer to the Platform operator.
            </p>
          </Section>

          <Section title="2. What data we collect">
            <p>We collect only the data necessary to operate the Platform. This includes:</p>
            <ul className="list-disc list-inside space-y-1.5 pl-2">
              <li><strong>Account data:</strong> username, display name, email address (personal and/or university), Discord ID if you link your account.</li>
              <li><strong>Profile data:</strong> bio, pronouns, graduation year, course, preferred playstyle, social links, and game profiles you choose to fill in.</li>
              <li><strong>University membership:</strong> which university you are enrolled at, your verification status, and any committee roles you hold.</li>
              <li><strong>Activity data:</strong> trial signups, team memberships, scrim participation, and template upvotes.</li>
              <li><strong>Notification preferences:</strong> your choices for email, push, and Discord DM notifications.</li>
              <li><strong>Session data:</strong> a server-side session cookie used to keep you logged in. This cookie is HTTP-only and is not accessible from JavaScript.</li>
            </ul>
          </Section>

          <Section title="3. How we use your data">
            <p>Your data is used solely to operate the Platform. Specifically:</p>
            <ul className="list-disc list-inside space-y-1.5 pl-2">
              <li>To authenticate you and maintain your session.</li>
              <li>To display your profile to other members of your university society where you have not opted out.</li>
              <li>To send you notifications you have opted in to (email, push, or Discord DM).</li>
              <li>To allow committee members of your university to manage trials, teams, welfare, and society tasks.</li>
              <li>To generate aggregate, non-identifiable platform statistics (e.g. total number of users or scrims played).</li>
            </ul>
            <p>We do not sell, rent, or share your personal data with third parties for marketing purposes.</p>
          </Section>

          <Section title="4. Data sharing">
            <p>We share limited data with the following third parties only where necessary to operate the Platform:</p>
            <ul className="list-disc list-inside space-y-1.5 pl-2">
              <li><strong>Discord:</strong> if you link your Discord account, we store your Discord user ID and use the Discord API to send notifications and sync roles.</li>
              <li><strong>Email providers:</strong> we use a transactional email service to send verification and notification emails. Your email address is passed to this service for delivery only.</li>
            </ul>
            <p>All other data remains on our own infrastructure and is not shared externally.</p>
          </Section>

          <Section title="5. Data retention">
            <p>
              We retain your account data for as long as your account is active. If you delete your account, your personal data is removed from the database within 30 days, except where we are required to retain limited records for security audit logs (e.g. authentication attempts), which are kept for up to 90 days.
            </p>
            <p>
              Welfare tickets are retained separately and are not included in your personal data export. They are handled directly by your university committee and are retained for the duration of the academic year they were created in to allow continuity of care. After that period they are anonymised or deleted.
            </p>
          </Section>

          <Section title="6. Your rights">
            <p>You have the right to:</p>
            <ul className="list-disc list-inside space-y-1.5 pl-2">
              <li><strong>Access your data:</strong> download a full copy of your personal data from the <Link to="/settings" className="underline" style={{ color: '#a5b4fc' }}>Settings page</Link>.</li>
              <li><strong>Correct your data:</strong> update your profile and account details at any time from the Settings page or your profile.</li>
              <li><strong>Delete your account:</strong> request account deletion from the Settings page. This removes your personal data.</li>
              <li><strong>Opt out of visibility:</strong> hide yourself from your university's public member list in the Privacy section of Settings.</li>
              <li><strong>Control notifications:</strong> disable any notification channel (email, push, or Discord DM) in the Notifications section of Settings.</li>
            </ul>
          </Section>

          <Section title="7. Cookies">
            <p>
              We use a single HTTP-only session cookie to keep you logged in. This cookie does not track you across other websites and is deleted when you log out or when your session expires. We do not use advertising cookies or third-party analytics cookies.
            </p>
          </Section>

          <Section title="8. Security">
            <p>
              Passwords are hashed using bcrypt before storage. Sessions are stored server-side. We use HTTPS for all connections. Access to the database is restricted to the server process only. We do not log sensitive data such as passwords or session tokens.
            </p>
            <p>
              Despite these measures, no system is completely secure. If you believe your account has been compromised, please contact us immediately.
            </p>
          </Section>

          <Section title="9. Changes to this policy">
            <p>
              We may update this policy when we add new features that affect how data is handled. The "Last updated" date at the top of this page will reflect any changes. Continued use of the Platform after an update constitutes acceptance of the revised policy.
            </p>
          </Section>

          <Section title="10. Contact">
            <p>
              If you have questions about this policy or want to exercise your data rights, contact the platform administrator directly:
            </p>
            <ul className="list-disc list-inside space-y-1.5 pl-2">
              <li>Email: <a href="mailto:admin@esportsunihub.com" className="underline" style={{ color: '#a5b4fc' }}>admin@esportsunihub.com</a></li>
              <li>Discord: <span style={{ color: homeTheme.text.primary }}>sneakyonnightmode</span></li>
            </ul>
            <p>
              You can also raise a welfare ticket through the Platform or contact your university esports society committee for society-specific queries.
            </p>
          </Section>

          <div className="pt-6 border-t" style={{ borderColor: 'rgba(255,255,255,0.08)' }}>
            <Link to="/settings" className="text-sm underline" style={{ color: homeTheme.text.muted }}>
              Go to Settings to manage your data
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
