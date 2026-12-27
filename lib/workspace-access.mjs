export function hasAccessibleWorkspace(workspaces, id) {
  return Array.isArray(workspaces) && typeof id === 'string' && workspaces.some(item => item && item.id === id && item.access_allowed === true);
}
