export const isStaffDomain = () => (
  typeof window !== 'undefined'
  && (
    window.location.hostname.startsWith('staff.')
    || new URLSearchParams(window.location.search).get('portal') === 'staff'
  )
);

export const getStaffPortalPath = (path) => {
  if (!isStaffDomain() || window.location.hostname.startsWith('staff.')) return path;

  const target = new URL(path, window.location.origin);
  target.searchParams.set('portal', 'staff');
  return `${target.pathname}${target.search}${target.hash}`;
};
