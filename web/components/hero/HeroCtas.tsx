"use client";

import { useState } from "react";
import { ArrowRight, Mail } from "lucide-react";
import { ContactDialog } from "@/components/contact/ContactDialog";
import { emit } from "@/lib/achievements/events";

export function HeroCtas() {
  const [open, setOpen] = useState(false);

  function openContact() {
    emit({ type: "cta:contact" });
    setOpen(true);
  }

  return (
    <>
      <div className="flex flex-wrap gap-2.5">
        <button
          type="button"
          data-cta="contact"
          data-gsap-magnetic
          data-gsap-strength="0.08"
          onClick={openContact}
          className="group inline-flex items-center gap-3 rounded-xl bg-accent px-7 py-4 text-xl font-bold tracking-tight text-[var(--btn-primary-ink)] shadow-[var(--btn-primary-shadow)] transition-[filter] hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg sm:px-9 sm:py-5 sm:text-2xl"
        >
          <Mail size={20} aria-hidden="true" />
          Work with Me
          <ArrowRight
            size={20}
            aria-hidden="true"
            className="transition-transform group-hover:translate-x-0.5"
          />
        </button>
      </div>
      <ContactDialog open={open} onClose={() => setOpen(false)} />
    </>
  );
}
