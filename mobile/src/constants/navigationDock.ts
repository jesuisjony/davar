export const NAVIGATION_DOCK_HEIGHT = 60;

export function getNavigationDockBottomInset(bottomInset: number) {
  return bottomInset + 10;
}

export function getNavigationDockContentPadding(bottomInset: number) {
  return (
    NAVIGATION_DOCK_HEIGHT + getNavigationDockBottomInset(bottomInset) + 12
  );
}
