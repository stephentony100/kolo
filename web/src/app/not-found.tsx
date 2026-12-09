import { AppShell } from "@/components/AppShell";
import { ButtonLink, Panel } from "@/components/ui";

export default function NotFound() {
  return (
    <AppShell>
      <div className="grid min-h-[60dvh] place-items-center">
        <Panel className="w-full max-w-md !p-8 text-center">
          <p className="font-mono text-[13px] tracking-[0.07em] text-faint">404</p>
          <h1 className="mt-3 text-[26px] leading-[1.15] font-semibold tracking-[-0.04em]">This page doesn&apos;t exist</h1>
          <p className="mt-2 text-muted">If someone sent you this link, check it with them.</p>
          <div className="mt-6">
            <ButtonLink href="/">Go to Kolo</ButtonLink>
          </div>
        </Panel>
      </div>
    </AppShell>
  );
}
