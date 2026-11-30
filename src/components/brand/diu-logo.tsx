import * as React from "react";
import Image from "next/image";

export interface DiuLogoProps {
  className?: string;
  showText?: boolean;
}

export function DiuLogo({ className = "h-8", showText = false }: DiuLogoProps) {
  const heightClass = className.replace(/\bw-\S+/g, "").trim() || "h-8";

  return (
    <div className="inline-flex items-center gap-3">
      <div className="inline-flex items-center rounded-lg bg-white/95 px-2.5 py-1 shadow-xs ring-1 ring-white/10">
        <Image
          src="/images/diu-logo.svg"
          alt="Daffodil International University"
          width={226}
          height={60}
          priority
          className={`w-auto object-contain ${heightClass}`}
        />
      </div>

      {showText && (
        <div className="hidden sm:flex flex-col leading-tight">
          <span className="font-semibold text-white text-[12px] tracking-tight">
            Course Registration
          </span>
          <span className="text-[#8e9db2] text-[10px] tracking-tight font-medium">
            Academic Portal
          </span>
        </div>
      )}
    </div>
  );
}
