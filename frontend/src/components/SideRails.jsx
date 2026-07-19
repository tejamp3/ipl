'use client';

import AdSlot from './AdSlot';

/**
 * Left + right 160×600 skyscraper rails for narrow pages (home, join screen).
 * Only rendered on xl+ viewports where there is genuinely empty side space,
 * fixed at the viewport edges so they never overlap or crowd the content.
 */
export default function SideRails() {
  return (
    <>
      <div className="fixed left-4 top-1/2 z-10 hidden -translate-y-1/2 xl:block">
        <AdSlot placement="sidebar" width={160} minHeight={600} sizeHint="160×600 skyscraper" />
      </div>
      <div className="fixed right-4 top-1/2 z-10 hidden -translate-y-1/2 xl:block">
        <AdSlot placement="sidebar" width={160} minHeight={600} sizeHint="160×600 skyscraper" />
      </div>
    </>
  );
}
