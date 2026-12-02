import type { ReactNode } from "react";
import { BrandMark } from "@/components/layout/brand-mark";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-8">
          <BrandMark />
        </div>
        <div className="rounded-xl border border-border bg-card p-6">{children}</div>
      </div>
    </div>
  );
}
