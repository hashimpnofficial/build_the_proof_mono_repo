import { LegalPage } from "@/components/public/legal-page";

export const metadata = { title: "Privacy policy" };

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy policy"
      intro="This page explains what personal information Build The Proof collects, why, who can see it, and the choices you have."
      updated="2 November 2026"
      sections={[
        { heading: "What we collect", body: <><p><strong>Account details:</strong> your name, email address, password (stored only as a one-way hash) or Google sign-in, and your role (builder or company).</p><p><strong>Profile and work:</strong> what you add to your profile, proofs, evidence files, challenge submissions, applications, and company information.</p><p><strong>Messages and notifications:</strong> messages and attachments you send, and the notifications we create for you.</p><p><strong>Activity:</strong> when you last signed in and were last active in messaging, proof view counts, and basic technical logs used to keep the service secure.</p></> },
        { heading: "Why we use it", body: <><p>To run the service: show your proofs, match builders with opportunities and challenges, let companies review applications and submissions, deliver messages and notifications, send email you have not turned off, keep accounts secure, and review reports of misuse.</p></> },
        { heading: "Who can see what", body: <><p>You control your profile visibility in Settings: Public, Companies only, or Private. Each proof has its own visibility. Your email and phone number are shown only if you turn those options on. Your expected hourly rate is visible to signed-in companies in Find Talent, not on your public profile. A challenge submission is visible only to the company that runs the challenge until results are published.</p><p>If you apply to a job or submit to a challenge, you choose which proofs to share, and a snapshot of them is shared with that company even if the proof is Unlisted or Private. Messages are visible only to the two sides of the conversation, and to our team if the message is reported.</p><p>Whether you are currently online is shown only to the other side of a conversation you are in.</p></> },
        { heading: "Who we share it with", body: <><p>We do not sell personal information. We share it with the service providers that host and operate Build The Proof, such as hosting, file storage and email delivery, and only to provide the service. We may disclose information if the law requires it or to protect people from harm.</p></> },
        { heading: "Email and notifications", body: <><p>We send email for things like password resets and for the notifications you have enabled. You can switch email notifications off, or individual categories off, in Settings.</p></> },
        { heading: "How long we keep it", body: <><p>We keep your information while your account exists. Deactivating your account hides it and keeps the data so you can come back. Deleting your account permanently removes your name, email, sign-in methods and profile details and takes your proofs out of view; a minimal anonymised record remains so that other people’s applications, challenge entries and conversations that involved you stay consistent. Backups are overwritten on a regular schedule.</p></> },
        { heading: "Your choices and rights", body: <><p>You can edit your profile, change your visibility, download or remove files you uploaded, deactivate your account, or delete it, all from Settings. You can also ask us to correct or delete information, or to explain how it is used, by contacting us. Depending on where you live you may have additional rights under local law.</p></> },
        { heading: "Security", body: <><p>Passwords are hashed, files are stored privately and served through short-lived links, and access to other people’s content is checked on every request. No system is perfectly secure, so please use a strong, unique password and tell us if you notice anything suspicious.</p></> },
        { heading: "Children", body: <><p>Build The Proof is not for people under 16, and we do not knowingly collect information from them.</p></> },
        { heading: "Changes to this policy", body: <><p>If we make a significant change we will tell you in the product or by email before it takes effect.</p></> },
      ]}
    />
  );
}
