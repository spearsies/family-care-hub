import type { Metadata } from "next";
import LegalPage from "../legal/legal-page";
import { LEGAL } from "../legal-config";

export const metadata: Metadata = { title: "Terms of Service · Family Care Hub" };

export default function Terms() {
  return <LegalPage title="Terms of Service">
    <p>These terms are an agreement between you and {LEGAL.operator} (&quot;we&quot;) about your use of Family Care Hub (&quot;the service&quot;). By creating or joining a household, you agree to them. Our <a href="/privacy">Privacy Policy</a> explains how we handle information.</p>

    <h2>1. Who can use the service</h2>
    <p>You must be at least 18 and able to agree to these terms. You sign in through the hosting platform&apos;s sign-in, and you are responsible for activity under your account.</p>

    <h2>2. Households and roles</h2>
    <ul>
      <li>The person who creates a household is its owner. The owner, and admins the owner appoints, decide who is invited and what role each person has.</li>
      <li>Owners are responsible for inviting only people who should see the household&apos;s information, and for removing people who no longer should.</li>
      <li>Before entering information about the person receiving care, make sure you have their permission, or the legal authority to manage their affairs, and that sharing it with your household is appropriate.</li>
    </ul>

    <h2>3. Not medical advice or an emergency service</h2>
    <p>The service helps families organize. It does not give medical, legal or financial advice, does not monitor anyone, and does not alert anyone in an emergency. In an emergency, call 911 or your local emergency number. Reminders and calendar copies may be late, wrong or missing; don&apos;t rely on the service alone for medications, appointments or safety.</p>

    <h2>4. Your content</h2>
    <p>You and your household own what you enter. You give us permission to store, process and display it only to provide the service to your household. You can export or delete it as described in the Privacy Policy.</p>

    <h2>5. Acceptable use</h2>
    <p>Don&apos;t use the service to break the law, to store information you have no right to share, to harass anyone, to try to reach another household&apos;s data, to probe or disrupt the service, or to upload malware. We may suspend accounts or households that do.</p>

    <h2>6. Fees</h2>
    <p>The service is currently free while in beta. If we introduce paid plans, we will tell you the price and what it includes before you are charged, and you can choose not to subscribe.</p>

    <h2>7. Beta service and changes</h2>
    <p>The service is in beta and may change, pause or end. We will try to give household owners reasonable notice before ending it, so you have time to export your data.</p>

    <h2>8. Ending your use</h2>
    <p>You can leave a household, or as an owner delete it, at any time. We may end or suspend access for a breach of these terms or to protect the service or other people.</p>

    <h2>9. Disclaimers</h2>
    <p>The service is provided &quot;as is&quot; and &quot;as available&quot;, without warranties of any kind, to the fullest extent the law allows.</p>

    <h2>10. Limitation of liability</h2>
    <p>To the fullest extent the law allows, we are not liable for indirect, incidental, special or consequential damages, or for lost data or missed care events, and our total liability for any claim about the service is limited to the amount you paid us for it in the 12 months before the claim, or $50 if you paid nothing.</p>

    <h2>11. Governing law</h2>
    <p>These terms are governed by the laws of the State of {LEGAL.governingState}, without regard to its conflict-of-law rules.</p>

    <h2>12. Changes to these terms</h2>
    <p>If we change these terms in a way that matters, we will update the effective date and tell household owners in the app before the change takes effect. Continuing to use the service after that means you accept the new terms.</p>

    <h2>13. Contact</h2>
    <p>{LEGAL.operator} · {LEGAL.contactEmail}</p>
  </LegalPage>;
}
