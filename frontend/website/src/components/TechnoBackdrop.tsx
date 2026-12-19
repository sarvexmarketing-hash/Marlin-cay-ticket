"use client";

export function TechnoBackdrop({ imageUrl }: { imageUrl: string }) {
  return (
    <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden">
      {/* Main photorealistic DJ / Techno Stage image graded toward monochrome silver & charcoal */}
      <img
        src={imageUrl}
        alt="Techno DJ Mainstage"
        className="h-full w-full scale-[1.03] object-cover object-center opacity-70 grayscale-[55%] contrast-[1.12] transition-transform duration-1000"
      />

      {/* Subtle animated sweeping silver-white stage laser beams */}
      <div
        className="animate-ethereal absolute -left-1/4 -top-1/3 h-[140%] w-[60%] rotate-[22deg] bg-gradient-to-b from-slate-200/18 via-slate-300/5 to-transparent blur-2xl"
      />
      <div
        className="animate-ethereal absolute -right-1/4 -top-1/3 h-[140%] w-[60%] -rotate-[22deg] bg-gradient-to-b from-slate-100/15 via-slate-400/5 to-transparent blur-2xl"
        style={{ animationDelay: "3s" }}
      />

      {/* Center atmospheric moonlight spotlight glow */}
      <div className="absolute left-1/2 top-1/3 h-[540px] w-[720px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-slate-200/10 blur-[140px]" />

      {/* Vignette gradients for crisp silver & white typography contrast */}
      <div className="absolute inset-0 bg-gradient-to-b from-obsidian/75 via-obsidian/50 to-obsidian" />
      <div className="absolute inset-0 bg-gradient-to-r from-obsidian/70 via-transparent to-obsidian/70" />
    </div>
  );
}
