import { ArrowUpRight, Github, Instagram, Linkedin, Mail, Youtube } from "lucide-react";

interface FounderAboutSectionProps {
  id?: string;
}

export const FOUNDER_PROFILE_IMAGES = {
  ali: "/src/assets/images/profile_ali_aftab_1796872728899.jpg",
  tanish: "/src/assets/images/profile_tanish_joy_1796872730106.jpg",
  nikhil: "/src/assets/images/profile_nikhil_hiremani_1796872728957.jpg",
  preeti: "/src/assets/images/profile_preeti_mudaji_1796872730684.jpg",
} as const;

export function getAdminProfileAvatar(email?: string, name?: string): string {
  const key = `${email ?? ""} ${name ?? ""}`.toLowerCase();
  if (key.includes("tanish")) return FOUNDER_PROFILE_IMAGES.tanish;
  if (key.includes("nikhil")) return FOUNDER_PROFILE_IMAGES.nikhil;
  if (key.includes("preeti") || key.includes("priti") || key.includes("mudaji")) {
    return FOUNDER_PROFILE_IMAGES.preeti;
  }
  return FOUNDER_PROFILE_IMAGES.ali;
}

const SOCIAL_LINKS = [
  {
    label: "Email",
    handle: "aliaftab2676@gmail.com",
    href: "mailto:aliaftab2676@gmail.com",
    icon: Mail,
    external: false,
  },
  {
    label: "Instagram",
    handle: "@ali_aftab_07",
    href: "https://www.instagram.com/ali_aftab_07?gwpx=YnlxNmx0bmhpeXJj",
    icon: Instagram,
    external: true,
  },
  {
    label: "YouTube",
    handle: "@aliaftab2676",
    href: "https://youtube.com/@aliaftab2676?si=0yI7jaQARxx_iwZ6",
    icon: Youtube,
    external: true,
  },
  {
    label: "LinkedIn",
    handle: "aliaftab07",
    href: "https://www.linkedin.com/in/aliaftab07?utm_source=share_via&utm_content=profile&utm_medium=member_android",
    icon: Linkedin,
    external: true,
  },
  {
    label: "GitHub",
    handle: "aliaftab07",
    href: "https://github.com/aliaftab07",
    icon: Github,
    external: true,
  },
];

const CO_FOUNDERS = [
  {
    num: "01",
    name: "Nikhil Hiremani",
    role: "Co-Founder",
    affiliation: "Student at Visvesvaraya Technological University",
    avatar: FOUNDER_PROFILE_IMAGES.nikhil,
  },
  {
    num: "02",
    name: "Tanish Joy",
    role: "Co-Founder",
    affiliation: "Student at Visvesvaraya Technological University",
    avatar: FOUNDER_PROFILE_IMAGES.tanish,
  },
  {
    num: "03",
    name: "Preeti Mudaji",
    role: "Co-Founder",
    affiliation: "Student at Visvesvaraya Technological University",
    avatar: FOUNDER_PROFILE_IMAGES.preeti,
  },
];

export function FounderAboutSection({ id }: FounderAboutSectionProps) {
  return (
    <section
      id={id}
      aria-labelledby={id ? `${id}-heading` : undefined}
      className="rounded-xl luxury-surface p-6 lg:p-8 space-y-6"
    >
      <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-6">
        <div className="flex flex-col sm:flex-row sm:items-start gap-5 max-w-3xl">
          <div className="h-20 w-20 rounded-xl overflow-hidden border border-[#C6A15B]/45 bg-[#080F1D] shrink-0">
            <img
              src={FOUNDER_PROFILE_IMAGES.ali}
              alt="Ali Aftab — Founder"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover object-top"
            />
          </div>
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-[#9E7A34] dark:text-[#D8B878]">
              <span>About the Founders</span>
              <span aria-hidden="true">·</span>
              <span>PANTAcel</span>
            </div>
            <h2
              id={id ? `${id}-heading` : undefined}
              className="font-luxury text-2xl lg:text-3xl font-semibold tracking-tight text-[#0B1220] dark:text-white"
            >
              Ali Aftab
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Ali Aftab is a student of Visvesvaraya Technological University, a startup builder, and a curious operator currently expanding his skills across AI, growth, product, and modern business systems.
            </p>
          </div>
        </div>

        <div className="shrink-0 lg:text-right space-y-1">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Visvesvaraya Technological University</p>
          <p className="text-xs font-mono text-[#9E7A34] dark:text-[#D8B878]">aliaftab2676@gmail.com</p>
        </div>
      </div>

      {/* Co-Founders */}
      <div className="pt-5 border-t border-slate-200/80 dark:border-white/[0.07] space-y-3.5">
        <p className="text-xs font-medium text-[#9E7A34] dark:text-[#D8B878]">Co-Founders</p>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
          {CO_FOUNDERS.map((cf) => (
            <div key={cf.name} className="flex items-center gap-3.5">
              <div className="h-12 w-12 rounded-lg overflow-hidden border border-[#C6A15B]/35 bg-[#080F1D] shrink-0">
                <img
                  src={cf.avatar}
                  alt={cf.name}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover object-top"
                />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[11px] font-semibold text-[#9E7A34] dark:text-[#D8B878] shrink-0">
                    {cf.num}
                  </span>
                  <p className="text-sm font-semibold text-[#0B1220] dark:text-white truncate">{cf.name}</p>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                  {cf.role} · {cf.affiliation}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Social & Contact Links */}
      <div className="pt-5 border-t border-slate-200/80 dark:border-white/[0.07] flex flex-wrap items-center gap-2.5">
        {SOCIAL_LINKS.map((item) => {
          const Icon = item.icon;
          return (
            <a
              key={item.label}
              href={item.href}
              target={item.external ? "_blank" : undefined}
              rel={item.external ? "noopener noreferrer" : undefined}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-white/[0.1] bg-slate-50 dark:bg-[#080F1D] hover:border-[#B58E43] dark:hover:border-[#C6A15B]/60 hover:text-[#9E7A34] dark:hover:text-[#D8B878] text-xs font-medium text-[#0B1220] dark:text-slate-200 transition-colors whitespace-nowrap shrink-0"
            >
              <Icon className="h-3.5 w-3.5 text-[#9E7A34] dark:text-[#D8B878] shrink-0" />
              <span>{item.label}</span>
              <span className="text-slate-400 font-mono text-[11px] hidden sm:inline">{item.handle}</span>
              {item.external && <ArrowUpRight className="h-3 w-3 text-slate-400 shrink-0" />}
            </a>
          );
        })}
      </div>
    </section>
  );
}
