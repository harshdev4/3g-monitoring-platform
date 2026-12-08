"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, LogOut } from "lucide-react";
import { toast } from "sonner";

export default function DeanProfileMenu({ name, initials }) {
  const [isOpen, setIsOpen] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const containerRef = useRef(null);
  const router = useRouter();

  useEffect(() => {
    if (!isOpen) return undefined;

    const closeOnOutsideClick = (event) => {
      if (!containerRef.current?.contains(event.target)) setIsOpen(false);
    };
    const closeOnEscape = (event) => {
      if (event.key === "Escape") setIsOpen(false);
    };

    document.addEventListener("pointerdown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [isOpen]);

  const signOut = async () => {
    if (isSigningOut) return;
    setIsSigningOut(true);

    try {
      const response = await fetch("/api/auth/logout", { method: "POST" });
      if (!response.ok) throw new Error("Unable to sign out. Please try again.");
      router.replace("/login");
      router.refresh();
    } catch (error) {
      toast.error(error.message || "Unable to sign out. Please try again.");
      setIsSigningOut(false);
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        aria-label={`Account menu for ${name}`}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        onClick={() => setIsOpen((open) => !open)}
        className="flex items-center gap-2 rounded-md text-left outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
      >
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-navy text-[11px] font-medium text-white">
          {initials}
        </span>
        <span className="hidden lg:block">
          <span className="block text-[12px] font-semibold text-navy">{name}</span>
          <span className="block text-[10px] text-[#66758D]">
            Dean · Academic oversight
          </span>
        </span>
        <ChevronDown size={15} className="text-[#66758D]" aria-hidden="true" />
      </button>

      {isOpen && (
        <div
          role="dialog"
          aria-label="Account options"
          className="absolute right-0 top-full z-[60] mt-2 w-52 rounded-lg border border-[#E5EAF1] bg-white p-2 shadow-lg"
        >
          <div className="border-b border-[#E5EAF1] px-2.5 pb-2">
            <p className="truncate text-[12px] font-semibold text-[#102746]">
              {name}
            </p>
            <p className="mt-0.5 text-[10px] text-[#66758D]">
              Dean account
            </p>
          </div>
          <button
            type="button"
            onClick={signOut}
            disabled={isSigningOut}
            className="mt-2 flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-[12px] font-medium text-[#B42318] transition-colors hover:bg-red-50 disabled:cursor-wait disabled:opacity-60"
          >
            <LogOut size={15} aria-hidden="true" />
            {isSigningOut ? "Signing out…" : "Logout"}
          </button>
        </div>
      )}
    </div>
  );
}
