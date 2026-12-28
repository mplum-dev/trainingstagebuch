import { cn } from "@/lib/utils";

/** Eigene Zeichnung einer weißen Villa über einer Bucht. Platzhalter, bis Eigentümer ein Foto hochladen. */
export function Villa({ label, className }: { label?: string; className?: string }) {
  return (
    <svg viewBox="0 0 1200 760" preserveAspectRatio="xMaxYMid slice" className={cn("block size-full", className)} {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}>
      <defs>
        <linearGradient id="v-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#8fc0cf" /><stop offset="1" stopColor="#e9e6d8" /></linearGradient>
        <linearGradient id="v-sea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#2f7f91" /><stop offset="1" stopColor="#5fb3b3" /></linearGradient>
      </defs>
      <path fill="url(#v-sky)" d="M0 0h1200v420H0z" />
      <path fill="url(#v-sea)" d="M0 388h1200v372H0z" />
      <path fill="#a9b9a4" d="M0 388c70-34 150-44 232-30 70 12 118 20 190 30z" />
      <path fill="#fff" opacity=".35" d="M60 452h150v3H60zM250 480h110v3H250zM30 520h90v3H30zM330 430h80v3h-80z" />
      {/* Felsen und Terrasse */}
      <path fill="#cdb893" d="M300 760c10-70 60-110 120-128l40-58h740v186z" />
      <path fill="#b59d75" d="M300 760c10-70 60-110 120-128l40-58h60l-34 78c-56 22-90 58-98 108z" />
      <path fill="#e9dcc2" d="M470 574h730v44H452z" />
      <path fill="#d6c5a3" d="M452 618h748v20H438z" />
      {/* Pinien hinter dem Haus */}
      <g fill="#6d5a43"><path d="M1062 210l12 0 10 370h-26z" /><path d="M1140 260h10l12 320h-24z" /></g>
      <g fill="#2c5a43"><ellipse cx="1050" cy="190" rx="150" ry="52" /><ellipse cx="1150" cy="246" rx="112" ry="42" /></g>
      <g fill="#3b7053"><ellipse cx="1020" cy="172" rx="104" ry="34" /><ellipse cx="1130" cy="230" rx="74" ry="24" /></g>
      {/* Haus: Licht von links, Schatten rechts */}
      <path fill="#fdfaf2" d="M720 262h230v156H720z" /><path fill="#d9d8cf" d="M950 262h70v156h-70z" />
      <path fill="#fffdf7" d="M612 402h300v174H612z" /><path fill="#dcdad0" d="M912 402h150v174H912z" />
      <path fill="#efe9da" d="M604 394h466v12H604zM712 254h316v12H712z" />
      <path fill="#33545a" d="M752 300h166v118H752z" /><path fill="#7fa9ad" d="M752 300h80v118h-80z" opacity=".55" /><path fill="#fdfaf2" d="M832 300h5v118h-5z" />
      <path fill="#33545a" d="M648 576V480a42 42 0 0 1 84 0v96zM762 576V480a42 42 0 0 1 84 0v96z" />
      <path fill="#7fa9ad" opacity=".5" d="M648 576V480a42 42 0 0 1 42-42v138zM762 576V480a42 42 0 0 1 42-42v138z" />
      <path fill="#17493a" d="M944 448h26v84h-26zM1008 448h26v84h-26z" /><path fill="#33545a" d="M970 448h38v84h-38z" />
      <path fill="#b9c3bb" opacity=".6" d="M612 406h300v16H612z" />
      {/* Bougainvillea und Agave */}
      <g fill="#b3426b"><circle cx="884" cy="418" r="24" /><circle cx="906" cy="446" r="20" /><circle cx="892" cy="474" r="15" /><circle cx="862" cy="408" r="16" /></g>
      <g fill="#cf6a8c"><circle cx="876" cy="410" r="10" /><circle cx="902" cy="438" r="8" /></g>
      <path fill="#3b7053" d="M548 576c-6-40-26-62-44-72 26 6 44 26 50 48 0-36-4-58-12-78 20 24 26 52 26 76 8-24 24-42 46-48-20 16-32 40-36 74z" />
      {/* Pool */}
      <path fill="#7fd0cd" d="M640 638h330l40 60H590z" /><path fill="#a9e4de" d="M640 638h330l8 12H632z" />
      <path fill="#fffdf7" d="M632 630h346l8 10H622z" />
    </svg>
  );
}

export const Logo = ({ className }: { className?: string }) => (
  <span className={cn("inline-flex items-center gap-2.5 text-lg font-semibold tracking-tight", className)}>
    <svg viewBox="0 0 32 32" className="size-8" aria-hidden><rect width="32" height="32" rx="9" fill="var(--green)" /><path d="M8 25V14.5a8 8 0 0 1 16 0V25h-5v-9.500a3 3 0 0 0-6 0V25z" fill="var(--on-green)" /></svg>
    MiCasa Spain
  </span>
);
