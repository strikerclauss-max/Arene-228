import { useState, type FormEvent } from 'react';
import { ArrowRight, CheckCircle2, ChevronDown, Trophy } from 'lucide-react';
import type { User } from 'firebase/auth';
import { submitOrganizerContact } from '../firebase/step5Service';
import { organizersText } from '../i18n/step5';
import type { AppRoute } from '../components/AppShell';

interface OrganizersViewProps {
  user: User | null;
  onNavigate: (route: AppRoute) => void;
  onCreateSpace: () => void;
}

export function OrganizersView({ user, onNavigate, onCreateSpace }: OrganizersViewProps) {
  const [senderName, setSenderName] = useState(user?.displayName ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!user) {
      onNavigate('account');
      return;
    }
    setError(null);
    if (senderName.trim().length < 2) {
      setError('Indiquez votre nom ou celui de votre organisation.');
      return;
    }
    if (!email.includes('@') || email.trim().length < 5) {
      setError('Indiquez une adresse e-mail valide.');
      return;
    }
    if (subject.trim().length < 3) {
      setError('Indiquez un sujet (3 caractères minimum).');
      return;
    }
    if (message.trim().length < 10) {
      setError('Votre message doit contenir au moins 10 caractères.');
      return;
    }

    setSubmitting(true);
    try {
      await submitOrganizerContact({
        authorId: user.uid,
        senderName,
        email,
        subject,
        message,
      });
      setSent(true);
      setSubject('');
      setMessage('');
    } catch {
      setError('L’envoi du message a échoué. Réessayez dans un instant.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-12">
      {/* Accroche */}
      <section className="border border-[#D8E0EE] bg-[#101B3D] p-8 text-white sm:p-12">
        <div className="max-w-3xl space-y-5">
          <h1 className="font-display text-4xl font-bold leading-tight sm:text-5xl">
            {organizersText.pageTitle}
          </h1>
          <p className="text-base leading-relaxed text-white/80 sm:text-lg">
            {organizersText.subtitle}
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <button
              type="button"
              onClick={() => (user ? onCreateSpace() : onNavigate('account'))}
              className="inline-flex min-h-[46px] items-center gap-2 bg-[#FFC21A] px-6 py-2.5 text-sm font-bold text-[#101B3D] hover:bg-[#e5ad12]"
            >
              <span>{organizersText.ctaPrimary}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('tournaments')}
              className="inline-flex min-h-[46px] items-center border border-white/30 px-6 py-2.5 text-sm font-semibold text-white hover:border-white"
            >
              {organizersText.ctaSecondary}
            </button>
          </div>
        </div>
      </section>

      {/* Trois bénéfices */}
      <section className="space-y-5">
        <h2 className="font-display text-3xl font-bold text-[#101B3D]">
          {organizersText.benefitsTitle}
        </h2>
        <div className="grid gap-6 md:grid-cols-3">
          {organizersText.benefits.map((item, idx) => (
            <article key={item.title} className="border border-[#D8E0EE] bg-white p-6">
              <div className="font-display mb-2 text-2xl font-bold text-[#2447E8] tabular-nums">
                0{idx + 1}
              </div>
              <h3 className="font-display text-xl font-bold text-[#101B3D]">{item.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-[#4A5878]">{item.description}</p>
            </article>
          ))}
        </div>
      </section>

      {/* Trois cas d'usage */}
      <section className="space-y-5">
        <h2 className="font-display text-3xl font-bold text-[#101B3D]">
          {organizersText.useCasesTitle}
        </h2>
        <div className="divide-y divide-[#D8E0EE] border border-[#D8E0EE] bg-white md:grid md:grid-cols-3 md:divide-x md:divide-y-0">
          {organizersText.useCases.map((item) => (
            <div key={item.title} className="p-6">
              <Trophy className="mb-3 h-5 w-5 text-[#0E7C52]" aria-hidden="true" />
              <h3 className="font-display text-xl font-bold text-[#101B3D]">{item.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-[#4A5878]">{item.description}</p>
            </div>
          ))}
        </div>
      </section>

      {/* FAQ */}
      <section className="space-y-5">
        <h2 className="font-display text-3xl font-bold text-[#101B3D]">
          {organizersText.faqTitle}
        </h2>
        <div className="divide-y divide-[#D8E0EE] border border-[#D8E0EE] bg-white">
          {organizersText.faq.map((entry) => (
            <details key={entry.question} className="group">
              <summary className="flex min-h-[52px] cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 text-sm font-semibold text-[#101B3D] hover:bg-[#F6F8FC]">
                <span>{entry.question}</span>
                <ChevronDown
                  className="h-4 w-4 shrink-0 text-[#4A5878] transition-transform group-open:rotate-180"
                  aria-hidden="true"
                />
              </summary>
              <div className="border-t border-[#EEF2F9] px-5 py-4 text-sm leading-relaxed text-[#4A5878]">
                {entry.answer}
              </div>
            </details>
          ))}
        </div>
      </section>

      {/* Contact */}
      <section className="border border-[#D8E0EE] bg-white p-6 sm:p-8">
        <h2 className="font-display text-3xl font-bold text-[#101B3D]">
          {organizersText.contactTitle}
        </h2>
        <p className="mt-1 text-sm text-[#4A5878]">{organizersText.contactSubtitle}</p>

        {!user ? (
          <div className="mt-5 flex flex-col gap-3 border border-[#D8E0EE] bg-[#F6F8FC] p-5 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-[#4A5878]">{organizersText.contactSignInHint}</p>
            <button
              type="button"
              onClick={() => onNavigate('account')}
              className="min-h-[44px] shrink-0 bg-[#2447E8] px-5 text-sm font-semibold text-white hover:bg-[#1B38BF]"
            >
              Se connecter avec Google
            </button>
          </div>
        ) : sent ? (
          <div
            role="status"
            className="mt-5 flex items-center gap-2.5 border border-[#0E7C52]/40 bg-[#0E7C52]/8 px-4 py-3 text-sm font-medium text-[#101B3D]"
          >
            <CheckCircle2 className="h-5 w-5 shrink-0 text-[#0E7C52]" aria-hidden="true" />
            <span>{organizersText.contactSent}</span>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="org-name" className="mb-1 block text-xs font-medium text-[#4A5878]">
                  {organizersText.contactFields.name}
                </label>
                <input
                  id="org-name"
                  type="text"
                  value={senderName}
                  onChange={(e) => setSenderName(e.target.value)}
                  className="min-h-[44px] w-full border border-[#D8E0EE] bg-[#F6F8FC] px-3 text-sm"
                />
              </div>
              <div>
                <label htmlFor="org-email" className="mb-1 block text-xs font-medium text-[#4A5878]">
                  {organizersText.contactFields.email}
                </label>
                <input
                  id="org-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="min-h-[44px] w-full border border-[#D8E0EE] bg-[#F6F8FC] px-3 text-sm"
                />
              </div>
            </div>
            <div>
              <label htmlFor="org-subject" className="mb-1 block text-xs font-medium text-[#4A5878]">
                {organizersText.contactFields.subject}
              </label>
              <input
                id="org-subject"
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="min-h-[44px] w-full border border-[#D8E0EE] bg-[#F6F8FC] px-3 text-sm"
              />
            </div>
            <div>
              <label htmlFor="org-message" className="mb-1 block text-xs font-medium text-[#4A5878]">
                {organizersText.contactFields.message}
              </label>
              <textarea
                id="org-message"
                rows={4}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                className="w-full border border-[#D8E0EE] bg-[#F6F8FC] p-3 text-sm"
              />
            </div>
            {error && <p className="text-sm text-[#D1293D]">{error}</p>}
            <button
              type="submit"
              disabled={submitting}
              className="min-h-[44px] bg-[#2447E8] px-6 text-sm font-semibold text-white hover:bg-[#1B38BF] disabled:opacity-60"
            >
              {submitting
                ? organizersText.contactFields.sending
                : organizersText.contactFields.submit}
            </button>
          </form>
        )}
      </section>
    </div>
  );
}
