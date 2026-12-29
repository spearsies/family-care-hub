import type { Metadata } from "next";
import LegalPage from "../legal/legal-page";
import { LEGAL } from "../legal-config";

export const metadata: Metadata = { title: "Privacy Policy · Family Care Hub" };

export default function Privacy() {
  return <LegalPage title="Privacy Policy">
    <p>Family Care Hub (&quot;the service&quot;) is run by {LEGAL.operator} (&quot;we&quot;). It helps families coordinate care for someone they look after. This policy explains what information the service holds, why, who can see it, and the choices you have.</p>

    <h2>What we collect</h2>
    <ul>
      <li><strong>Sign-in details.</strong> When you sign in, Supabase Auth verifies your identity and returns a user ID and verified email address. We use these to recognize you and to match invitations.</li>
      <li><strong>What your household enters.</strong> Caregiver schedules, appointments, tasks, contacts, payment status, family decisions, care facility research and notes. Because this is about caring for someone, it can include information about that person&apos;s health and daily needs.</li>
      <li><strong>Invitations.</strong> The email addresses and roles that household owners and admins add, invitation email attempt status and dates, and first verified join date when recorded.</li>
      <li><strong>Activity history.</strong> A record of who created, changed, deleted or exported household records, and when. Invitation sending attempts include a hash of the recipient address for rate limiting. It holds no care record contents.</li>
      <li><strong>Technical data.</strong> Our hosting providers process standard request data such as IP addresses and error logs to run and protect the service.</li>
    </ul>

    <h2>What we ask you not to store</h2>
    <p>The service is not a medical record or a bank. Please don&apos;t enter medical records, diagnoses you don&apos;t need to share, bank or card numbers, government ID numbers, or passwords. The app never asks for them.</p>

    <h2>How we use information</h2>
    <ul>
      <li>To provide the service: showing each household its own records and letting members work together.</li>
      <li>To keep it secure: checking that every request comes from a member of the household, and investigating misuse.</li>
      <li>To support you when you contact us.</li>
    </ul>
    <p>We do not sell personal information, use it for advertising, or share it with data brokers.</p>

    <h2>Who can see your information</h2>
    <ul>
      <li><strong>Your household.</strong> Only people the owner or an admin has invited can open a household. Owners, admins and caregivers can change records; viewers can only read them.</li>
      <li><strong>Service providers.</strong> {LEGAL.hostingProviders} host the app and its database for us, under their own security and privacy terms. Resend processes recipient email addresses and generic invitation messages to deliver emails; invitation messages contain no care details.</li>
      <li><strong>When the law requires it.</strong> We may disclose information to comply with a valid legal request, or to protect someone&apos;s safety.</li>
    </ul>

    <h2>Calendar exports</h2>
    <p>If you download a calendar file or open a shift in Google Calendar, that copy leaves the service and is governed by the calendar provider you choose. Exports include dates and times and a generic title; caregiver names are left out unless you choose to include them, and notes are never exported.</p>

    <h2>Keeping and deleting information</h2>
    <ul>
      <li>We keep household information until the household is deleted.</li>
      <li>A household owner can delete the household at any time under Family access. Its records, members and activity history are removed from the live database straight away. Copies in our hosting provider&apos;s backups are removed within {LEGAL.backupRetentionDays} days.</li>
      <li>Any member can leave a household. Owners and admins can export everything the household holds.</li>
      <li>You can ask us to delete your information by writing to {LEGAL.contactEmail}.</li>
    </ul>

    <h2>Security</h2>
    <p>Each household&apos;s records are kept separate, and every request is checked against household membership and role. Connections are encrypted, and our hosting providers encrypt stored data. No system is perfectly secure; if we learn of a breach that affects your information, including health information, we will notify affected people as the law requires.</p>

    <h2>Health information and HIPAA</h2>
    <p>Family Care Hub is a tool for families. We are not a healthcare provider or health plan, so HIPAA generally does not apply to the service. We still treat care information as sensitive and follow the protections described here.</p>

    <h2>Who can use the service</h2>
    <p>The service is for adults 18 and over. It is not directed to children, and we do not knowingly collect information from children under 13.</p>

    <h2>Your rights</h2>
    <p>Depending on where you live, you may have the right to see, correct, export or delete your personal information, and to appeal a decision about such a request. Write to {LEGAL.contactEmail} and we will respond within the time the law requires.</p>

    <h2>Changes</h2>
    <p>If we change this policy in a way that matters, we will update the effective date and tell household owners in the app before the change takes effect.</p>

    <h2>Contact</h2>
    <p>{LEGAL.operator} · {LEGAL.contactEmail}</p>
  </LegalPage>;
}
