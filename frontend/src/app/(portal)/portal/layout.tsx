import React from 'react';

export default function PortalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-stone-50 flex flex-col justify-between">
      <header className="bg-white/95 backdrop-blur border-b border-stone-200/90 py-3 px-4 shadow-xs">
        <div className="max-w-lg mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-teal-700 text-white font-bold flex items-center justify-center text-sm">
              E
            </div>
            <span className="font-heading font-bold text-sm tracking-tight text-stone-900">
              EduLink
            </span>
          </div>
          <span className="text-[11px] font-semibold bg-teal-50 border border-teal-200 text-teal-800 px-2.5 py-0.5 rounded-full">
            Portal Académico
          </span>
        </div>
      </header>
      <main className="flex-1 flex items-start justify-center px-4 py-5 sm:py-8">
        {children}
      </main>
      <footer className="text-center px-4 pt-2 pb-24 md:pb-24 text-[11px] text-stone-500">
        Cartão Digital Verificável · EduLink Angola
      </footer>
    </div>
  );
}
