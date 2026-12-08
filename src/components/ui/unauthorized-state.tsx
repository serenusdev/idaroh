import * as React from "react";
import Link from "next/link";
import { Button } from "./button";
import { Illustration } from "./illustration";
import { cn } from "@/lib/utils";

export interface UnauthorizedStateProps {
  requiredRole?: string;
  className?: string;
  title?: string;
  description?: string;
}

export function UnauthorizedState({
  requiredRole,
  className,
  title = "Akses Dibatasi",
  description,
}: UnauthorizedStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center text-center p-8 rounded-xl bg-white border border-slate-200 min-h-[360px] shadow-[0_1px_2px_rgba(15,23,42,0.04)] max-w-lg mx-auto my-6",
        className
      )}
    >
      <Illustration
        src="/illustrations/undraw_action-required_pplo.svg"
        alt="Akses Dibatasi"
        width={150}
        height={105}
        className="mb-4"
      />
      <h3 className="font-headline-sm text-lg font-semibold text-slate-900 mb-2">
        {title}
      </h3>
      <p className="font-body-sm text-sm text-slate-600 mb-6 max-w-sm">
        {description ||
          `Halaman atau fitur ini membutuhkan kewenangan otorisasi khusus ${
            requiredRole ? `(peran: ${requiredRole})` : ""
          } yang tidak terdaftar pada akun Anda saat ini.`}
      </p>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <Link href="/">
          <Button variant="primary">Kembali ke Beranda</Button>
        </Link>
        <Link href="/login">
          <Button variant="outline">Ganti Akun</Button>
        </Link>
      </div>
    </div>
  );
}
