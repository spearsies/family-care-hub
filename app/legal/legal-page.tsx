import type { ReactNode } from "react";
import Link from "next/link";
import { LEGAL } from "../legal-config";

export default function LegalPage({ title, children }: { title: string; children: ReactNode }) {
  return <main className="legal">
    <p className="legal-back"><Link href="/">← Family Care Hub</Link></p>
    <h1>{title}</h1>
    <p className="subtle">Effective {LEGAL.effectiveDate}</p>
    {LEGAL.draft && <div className="notice"><span>Draft. This page is still being reviewed and may change before the service opens to the public.</span></div>}
    {children}
    <p className="legal-links"><Link href="/privacy">Privacy Policy</Link> · <Link href="/terms">Terms of Service</Link></p>
  </main>;
}
