/**
 * The transaction entry screen is a full-screen keypad experience, so it
 * deliberately sits outside the `(app)` layout: no navbar, no month picker
 * and no bottom action bar competing with the on-screen keypad.
 *
 * Exactly the visible height (never taller, so iOS can't leave it zoomed or
 * scrolled past the screen); the screen scrolls inside itself if it must.
 * The ground matches the entry screen so nothing light shows at the edges.
 */
export default function EntryLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="relative z-0 flex h-dvh flex-col overflow-hidden bg-[#070505]">
      {children}
    </div>
  );
}
