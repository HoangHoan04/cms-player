let currentLayout: { id?: string; name?: string } | null = null;

export function setCurrentLayoutInfo(
  info: { id?: string; name?: string } | null,
) {
  currentLayout = info;
}

export function getCurrentLayoutInfo() {
  return currentLayout;
}
