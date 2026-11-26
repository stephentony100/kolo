import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto grid min-h-dvh max-w-[480px] place-items-center px-6 text-center">
      <div>
        <p className="font-display text-6xl font-extrabold text-adire-800">404</p>
        <h1 className="mt-4 text-2xl font-bold">This page doesn&apos;t exist</h1>
        <p className="mt-2 text-muted">If someone sent you this link, check it with them.</p>
        <Link href="/" className="mt-8 inline-block rounded-2xl bg-adire-800 px-6 py-4 font-bold text-white">
          Go to Kolo
        </Link>
      </div>
    </main>
  );
}
