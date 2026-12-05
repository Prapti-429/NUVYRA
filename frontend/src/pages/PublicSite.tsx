import React from 'react';
import { Link } from 'react-router-dom';
import { NuvyraLogo } from '../components/common/NuvyraLogo';

const CONTACT_EMAIL = 'nuvyra.contact@gmail.com';

function PublicHeader() {
  return <header className="border-b border-white/10 bg-slate-950/90">
    <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-5">
      <Link to="/" aria-label="Nuvyra home"><NuvyraLogo size="md" /></Link>
      <nav className="flex items-center gap-4 text-sm" aria-label="Main navigation">
        <a href="#how-it-works" className="hidden text-slate-300 hover:text-white sm:inline">How it works</a>
        <Link to="/privacy" className="hidden text-slate-300 hover:text-white sm:inline">Privacy</Link>
        <Link to="/terms" className="hidden text-slate-300 hover:text-white sm:inline">Terms</Link>
        <Link to="/login" className="text-slate-300 hover:text-white">Sign in</Link>
        <Link to="/register" className="rounded-xl bg-cyan-300 px-4 py-2 font-semibold text-slate-950 hover:bg-cyan-200">Get started</Link>
      </nav>
    </div>
  </header>;
}

function PublicFooter() {
  return <footer className="border-t border-white/10 bg-slate-950">
    <div className="mx-auto flex max-w-7xl flex-col gap-5 px-6 py-8 text-sm text-slate-400 sm:flex-row sm:items-center sm:justify-between">
      <div><p className="font-semibold tracking-[.18em] text-white">NUVYRA</p><p className="mt-1">Personal patterns, made easier to understand.</p></div>
      <nav className="flex flex-wrap gap-x-5 gap-y-2" aria-label="Footer navigation">
        <Link to="/privacy" className="hover:text-white">Privacy policy</Link>
        <Link to="/terms" className="hover:text-white">Terms of use</Link>
        <Link to="/contact" className="hover:text-white">Contact</Link>
        <a href={`mailto:${CONTACT_EMAIL}`} className="hover:text-white">{CONTACT_EMAIL}</a>
      </nav>
      <p>© {new Date().getFullYear()} Nuvyra</p>
    </div>
  </footer>;
}

export const PublicHomePage: React.FC = () => <div className="min-h-screen bg-slate-950 text-white">
  <PublicHeader />
  <main>
    <section className="relative overflow-hidden">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(34,211,238,.13),transparent_48%)]" />
      <div className="relative mx-auto grid max-w-7xl gap-12 px-6 py-20 md:grid-cols-[1.15fr_.85fr] md:items-center md:py-28">
        <div>
          <p className="mb-5 text-xs font-semibold uppercase tracking-[.28em] text-cyan-300">A more continuous view of your health history</p>
          <h1 className="max-w-3xl text-4xl font-semibold leading-tight tracking-tight sm:text-6xl">Your health story is bigger than a single appointment.</h1>
          <p className="mt-7 max-w-2xl text-lg leading-8 text-slate-300">Nuvyra helps you record day-to-day check-ins, organize health information and look back at patterns over time — so you can bring a clearer history into conversations with a healthcare professional.</p>
          <div className="mt-9 flex flex-wrap gap-3">
            <Link to="/register" className="rounded-xl bg-cyan-300 px-6 py-3.5 font-semibold text-slate-950 hover:bg-cyan-200">Create an account</Link>
            <Link to="/login" className="rounded-xl border border-white/20 px-6 py-3.5 font-semibold text-white hover:bg-white/5">Sign in</Link>
          </div>
          <p className="mt-5 text-xs leading-5 text-slate-500">Nuvyra is an experimental, non-diagnostic health-support platform. It is not a substitute for professional medical advice, diagnosis or treatment.</p>
        </div>
        <div className="rounded-3xl border border-cyan-300/20 bg-gradient-to-br from-cyan-300/10 to-slate-900 p-7 shadow-2xl shadow-cyan-950/30">
          <p className="text-sm font-medium text-cyan-200">A connected personal record</p>
          <div className="mt-6 space-y-4">
            <div className="rounded-2xl border border-white/10 bg-slate-950/70 p-5"><p className="text-xs uppercase tracking-wider text-slate-500">Daily check-ins</p><p className="mt-2 text-lg font-semibold">Capture how your day has been</p><p className="mt-1 text-sm text-slate-400">Add your own observations and context over time.</p></div>
            <div className="rounded-2xl border border-white/10 bg-slate-950/70 p-5"><p className="text-xs uppercase tracking-wider text-slate-500">Health history</p><p className="mt-2 text-lg font-semibold">Keep information together</p><p className="mt-1 text-sm text-slate-400">Organize relevant records and personal notes.</p></div>
            <div className="rounded-2xl border border-white/10 bg-slate-950/70 p-5"><p className="text-xs uppercase tracking-wider text-slate-500">Patterns over time</p><p className="mt-2 text-lg font-semibold">Review your own history</p><p className="mt-1 text-sm text-slate-400">Explore summaries to support more informed conversations.</p></div>
          </div>
        </div>
      </div>
    </section>
    <section id="how-it-works" className="border-y border-white/10 bg-slate-900/50">
      <div className="mx-auto max-w-7xl px-6 py-20">
        <div className="max-w-2xl"><p className="text-xs font-semibold uppercase tracking-[.25em] text-cyan-300">How Nuvyra works</p><h2 className="mt-4 text-3xl font-semibold tracking-tight sm:text-4xl">A place to notice, organize and review.</h2><p className="mt-4 leading-7 text-slate-400">Nuvyra is designed to make the information between appointments easier to keep track of. You decide what personal context to record.</p></div>
        <div className="mt-10 grid gap-5 md:grid-cols-3">
          {[
            ['01','Record your context','Use check-ins to note symptoms, experiences and relevant changes in your own words.'],
            ['02','Keep your history organized','Bring together personal notes and health documents in one place for easier reference.'],
            ['03','Review changes over time','Use available summaries and timelines to reflect on your history and prepare questions for a professional.']
          ].map(([number,title,body])=><article key={number} className="rounded-2xl border border-white/10 bg-slate-950 p-6"><p className="text-sm font-semibold text-cyan-300">{number}</p><h3 className="mt-4 text-xl font-semibold">{title}</h3><p className="mt-3 text-sm leading-6 text-slate-400">{body}</p></article>)}
        </div>
      </div>
    </section>
    <section className="mx-auto max-w-7xl px-6 py-16">
      <div className="rounded-3xl border border-amber-300/20 bg-amber-300/5 p-7 sm:p-9">
        <h2 className="text-xl font-semibold">What Nuvyra is — and is not</h2>
        <p className="mt-3 max-w-4xl leading-7 text-slate-300">Nuvyra is an evolving technology prototype for personal health-history organization and longitudinal reflection. Its experimental summaries and any available signal-derived features have not been established as clinically validated measures. Nuvyra does not diagnose conditions, assess emergencies or recommend treatment changes. Always consult a qualified healthcare professional about health concerns.</p>
      </div>
    </section>
  </main>
  <PublicFooter />
</div>;

const LegalLayout: React.FC<{title:string;updated:string;children:React.ReactNode}> = ({title,updated,children}) => <div className="min-h-screen bg-slate-950 text-slate-200"><PublicHeader/><main className="mx-auto max-w-4xl px-6 py-14 sm:py-20"><p className="text-xs font-semibold uppercase tracking-[.22em] text-cyan-300">NUVYRA · INFORMATION</p><h1 className="mt-4 text-4xl font-semibold text-white">{title}</h1><p className="mt-3 text-sm text-slate-500">Last updated: {updated}</p><div className="mt-10 space-y-8 text-sm leading-7 text-slate-300">{children}</div></main><PublicFooter/></div>;

export const PrivacyPolicyPage: React.FC = () => <LegalLayout title="Privacy Policy" updated="5 December 2026">
  <p>This policy explains how Nuvyra handles information when you use the Nuvyra website and platform. Nuvyra is an evolving prototype. Please do not submit information you are not comfortable sharing with the service.</p>
  <section><h2 className="text-xl font-semibold text-white">1. Information you provide</h2><p>Depending on the features you use, information may include your name, email address and account credentials; check-in entries and personal health context you choose to provide; files or health documents you choose to upload; and messages or information you send to our support contact. Do not submit another person's information unless you have the authority and their permission to do so.</p></section>
  <section><h2 className="text-xl font-semibold text-white">2. Technical information</h2><p>The service and its hosting infrastructure may process technical information needed to operate and protect the platform, such as device/browser details, IP address, request timestamps and error or security logs. The exact information available can depend on the hosting and infrastructure providers.</p></section>
  <section><h2 className="text-xl font-semibold text-white">3. How information is used</h2><p>Information is used to create and maintain accounts, provide the features you request, organize your check-ins and records, display your history and summaries, respond to support requests, maintain platform security, troubleshoot failures and improve the prototype. Nuvyra should not be used as an emergency service or as the sole basis for a medical decision.</p></section>
  <section><h2 className="text-xl font-semibold text-white">4. Hosting and service providers</h2><p>Nuvyra relies on third-party infrastructure providers to host the website, application services and database. Information may be processed by those providers as needed to operate the service and may be stored in locations determined by their infrastructure configuration. We do not claim that the platform has undergone an independent security audit or holds a particular security certification.</p></section>
  <section><h2 className="text-xl font-semibold text-white">5. Health information and limitations</h2><p>Health-related information can be sensitive. Only provide information necessary for your use of the prototype. Nuvyra is not a healthcare provider, and experimental summaries are not diagnoses or clinically validated assessments. Do not rely on the platform for urgent or emergency care.</p></section>
  <section><h2 className="text-xl font-semibold text-white">6. Sharing</h2><p>Nuvyra does not offer your information for sale. Information may be processed by infrastructure providers described above, where necessary to operate the service, or disclosed where required by applicable law or to protect the service and its users. If a feature lets you share or export information, review the destination before sending it.</p></section>
  <section><h2 className="text-xl font-semibold text-white">7. Retention and deletion requests</h2><p>Information may be retained while needed to provide the service, maintain security, resolve disputes or meet legal obligations. To ask a question about your information or request account/data deletion, email <a className="text-cyan-300 underline" href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> from your registered address. We will review the request and explain any limits or steps that apply. Do not email passwords or sensitive medical documents.</p></section>
  <section><h2 className="text-xl font-semibold text-white">8. Your choices and security</h2><p>You can choose what information to enter and which optional features to use. Use a strong, unique password and sign out on shared devices. We take reasonable steps through the application and its providers to protect information, but no internet service can guarantee absolute security.</p></section>
  <section><h2 className="text-xl font-semibold text-white">9. Children and contact</h2><p>Nuvyra is not designed for children to create accounts independently. If you believe a child has provided personal information, contact us so the concern can be reviewed. For privacy questions, contact <a className="text-cyan-300 underline" href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.</p></section>
  <section><h2 className="text-xl font-semibold text-white">10. Changes</h2><p>This policy may be updated as the prototype changes. The revised policy will be posted on this page with a new update date. Please review it periodically.</p></section>
  <p className="rounded-xl border border-amber-300/20 bg-amber-300/5 p-4 text-amber-100">This is a product privacy notice for the current prototype, not legal advice. It should be reviewed against the actual data flows, hosting settings and applicable privacy laws before broad public launch.</p>
</LegalLayout>;

export const TermsPage: React.FC = () => <LegalLayout title="Terms of Use" updated="5 December 2026">
  <p>By accessing or using Nuvyra, you agree to these terms. If you do not agree, do not use the platform. Nuvyra is an evolving prototype and features may change, be unavailable or be withdrawn.</p>
  <section><h2 className="text-xl font-semibold text-white">1. What Nuvyra provides</h2><p>Nuvyra provides tools intended to help users record personal check-ins, organize health-related information and review personal history over time. Some summaries or signal-related features may be experimental and may not be available to every user.</p></section>
  <section><h2 className="text-xl font-semibold text-white">2. Not medical advice</h2><p>Nuvyra is not a medical device or a substitute for a qualified healthcare professional. It does not diagnose, treat, cure or prevent disease, assess emergencies, or recommend changes to medication or treatment. Its scores, trends and summaries are experimental and must not be interpreted as a diagnosis, probability of disease or confirmation that a person is healthy or unwell. Seek professional care for health concerns and emergency services for urgent situations.</p></section>
  <section><h2 className="text-xl font-semibold text-white">3. Your account</h2><p>You are responsible for providing accurate account information, keeping your login credentials confidential and activity carried out through your account. Notify Nuvyra if you suspect unauthorized access. Do not share your password with others.</p></section>
  <section><h2 className="text-xl font-semibold text-white">4. Acceptable use</h2><p>You agree not to misuse the platform, attempt unauthorized access, interfere with its operation, upload malicious code, impersonate another person, violate another person's privacy or intellectual-property rights, or submit information you do not have permission to share.</p></section>
  <section><h2 className="text-xl font-semibold text-white">5. Your information</h2><p>You remain responsible for the information and files you submit. You grant Nuvyra permission to process that information only as reasonably needed to provide and maintain the features you use, subject to the Privacy Policy. Do not upload another person's health records without appropriate authority and permission.</p></section>
  <section><h2 className="text-xl font-semibold text-white">6. Availability and prototype status</h2><p>The platform is provided on an evolving, experimental basis. We do not guarantee uninterrupted availability, error-free operation, preservation of every record or suitability for a particular purpose. Keep your own copies of important information and do not rely on Nuvyra as the only copy of a health record.</p></section>
  <section><h2 className="text-xl font-semibold text-white">7. Intellectual property</h2><p>The Nuvyra name, branding, software and original platform materials are owned by or licensed to their respective rights holders. You may use the service for its intended personal purposes but may not copy, resell, reverse engineer or exploit it except where applicable law permits or written permission is provided.</p></section>
  <section><h2 className="text-xl font-semibold text-white">8. Suspension and changes</h2><p>Access may be limited or suspended where necessary to protect the service, users or comply with law. We may update features or these terms as the platform evolves. Continued use after updated terms are posted means you accept the revised terms, to the extent permitted by applicable law.</p></section>
  <section><h2 className="text-xl font-semibold text-white">9. Contact</h2><p>Questions about these terms can be sent to <a className="text-cyan-300 underline" href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.</p></section>
  <p className="rounded-xl border border-amber-300/20 bg-amber-300/5 p-4 text-amber-100">These terms are a starting notice for the current prototype and should be reviewed by a qualified legal professional for the jurisdictions in which Nuvyra operates.</p>
</LegalLayout>;

export const ContactPage: React.FC = () => <LegalLayout title="Contact Nuvyra" updated="5 December 2026">
  <p>For questions about the platform, account access, privacy requests or potential collaborations, contact the Nuvyra team by email.</p>
  <div className="rounded-2xl border border-white/10 bg-slate-900 p-6"><p className="text-sm text-slate-400">General and support enquiries</p><a className="mt-2 inline-block text-xl font-semibold text-cyan-300 underline" href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a><p className="mt-4 text-sm text-slate-400">Please do not email passwords, payment details or sensitive medical records.</p></div>
</LegalLayout>;
