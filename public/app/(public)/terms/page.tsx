import { LegalPage } from "@/components/public/legal-page";

export const metadata = { title: "Terms of use" };

export default function TermsPage() {
  return (
    <LegalPage
      title="Terms of use"
      intro="Build The Proof connects people who can show real work with companies that want to hire them. These terms explain how the platform works and what we expect from everyone who uses it."
      updated="2 November 2026"
      sections={[
        { heading: "Who these terms apply to", body: <><p>By creating an account you agree to these terms. Builders are students, early-career professionals and freelancers who publish proofs and take part in challenges. Companies post jobs, run challenges and review talent. You must be at least 16, and a company account must be created by someone with authority to act for that company.</p></> },
        { heading: "Your account", body: <><p>Keep your sign-in details private and tell us if you think someone else has used your account. You are responsible for what happens under your account. You can deactivate your account at any time from Settings, and signing in again restores it. You can also delete it permanently; see our privacy page for what that removes.</p></> },
        { heading: "Proofs and the work you publish", body: <><p>A proof must describe work you did, and its contribution field must make clear what you personally did, especially for team work. You keep ownership of your work. By publishing a proof you give Build The Proof permission to display it according to the visibility you choose: Public, Unlisted (anyone with the link) or Private (only you).</p><p>Only publish work you have the right to share. Do not publish confidential material belonging to an employer or client.</p></> },
        { heading: "No verification", body: <><p>Build The Proof does not verify anyone’s identity, qualifications or the accuracy of their work. A proof shows what a builder says they did and the evidence they attached. Companies should review the work itself and make their own judgement before hiring.</p></> },
        { heading: "Challenges", body: <><p>Companies set the brief, deadline and prizes. Submissions are visible only to the company until results are published, and are judged on the criteria listed in the brief; there are no numeric scores or public rankings. Prizes are paid by the company directly, outside Build The Proof, and we do not handle or guarantee payment.</p><p>A submission must be your own work. Submitting copied work, or work made with a method the brief forbids, can lead to disqualification and removal.</p></> },
        { heading: "Messaging", body: <><p>Companies can message a builder only if the builder has allowed messages in Settings. Be respectful. Do not send spam, scams, offers that ask builders to pay, or harassing content. Attachments must be relevant files you have the right to share.</p></> },
        { heading: "Reporting and removal", body: <><p>Anyone signed in can report a proof, a challenge or a message. Reports go to the Build The Proof team, not to the person reported. We may remove content, or restrict an account, that breaks these terms, including copied or exaggerated proofs, spam, harassment and misleading challenges. We aim to review reports promptly but cannot promise a specific turnaround.</p></> },
        { heading: "Jobs and hiring", body: <><p>Companies are responsible for the accuracy of their job posts and for complying with employment, equal opportunity and data protection laws. Build The Proof is not a party to any employment or contractor agreement between a builder and a company.</p></> },
        { heading: "Availability and changes", body: <><p>We work to keep the service running but do not promise it will always be available or error-free. We may change features, and we may update these terms; if a change is significant we will tell you in the product or by email.</p></> },
        { heading: "Limits of our responsibility", body: <><p>To the extent the law allows, Build The Proof is not liable for losses arising from decisions made using the platform, from content posted by other users, or from interruptions to the service. Nothing in these terms limits rights you have under the law that cannot be limited.</p></> },
      ]}
    />
  );
}
