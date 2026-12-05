'use client';

import { useState, useEffect, useCallback } from 'react';
import DesktopNavbar from './navigation/DesktopNavbar';
import MobileHeader from './navigation/MobileHeader';
import MobileBottomNav from './navigation/MobileBottomNav';
import QuickSearchModal from './QuickSearchModal';

export default function NavbarClient() {
  const [searchOpen, setSearchOpen] = useState(false);

  const openSearch = useCallback(() => setSearchOpen(true), []);
  const closeSearch = useCallback(() => setSearchOpen(false), []);

  // Global Cmd/Ctrl+K shortcut on desktop
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <>
      <DesktopNavbar onOpenSearch={openSearch} />
      <MobileHeader onOpenSearch={openSearch} />
      <MobileBottomNav />
      <QuickSearchModal open={searchOpen} onClose={closeSearch} />
    </>
  );
}
