import { useState } from "react";
import { Box, Cable, Layers, Package } from "lucide-react";

interface ProductVisualProps {
  imageUrl?: string;
  name: string;
  category?: string | null;
  className?: string;
}

export function ProductVisual({ imageUrl, name, category, className = "h-44 w-full" }: ProductVisualProps) {
  const [failed, setFailed] = useState(false);

  if (imageUrl && !failed) {
    return (
      <div className={`relative overflow-hidden bg-slate-100 dark:bg-[#080F1D] ${className}`}>
        <img
          src={imageUrl}
          alt={name}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
      </div>
    );
  }

  const catLower = (category ?? "").toLowerCase();
  const IconComp = catLower.includes("connect")
    ? Cable
    : catLower.includes("peripher")
    ? Layers
    : catLower.includes("workspace")
    ? Box
    : Package;

  return (
    <div
      className={`relative flex flex-col items-center justify-center overflow-hidden bg-gradient-to-br from-slate-100 via-[#F8F7F4] to-[#EFE8D8]/60 dark:from-[#080F1D] dark:via-[#0B1220] dark:to-[#181510] border-b border-slate-200/80 dark:border-white/[0.06] px-4 text-center ${className}`}
    >
      <div className="mb-2 flex h-11 w-11 items-center justify-center rounded-xl bg-white/95 dark:bg-[#0B1220] border border-slate-200/80 dark:border-[#C6A15B]/30 text-[#9E7A34] dark:text-[#D8B878]">
        <IconComp className="h-5 w-5" />
      </div>
      <span className="text-xs font-medium text-slate-600 dark:text-slate-300 line-clamp-1">{category || "Studio Hardware"}</span>
    </div>
  );
}
