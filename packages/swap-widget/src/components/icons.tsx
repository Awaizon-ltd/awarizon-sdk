const base = { width: 18, height: 18, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true };

export const IconChevron = () => <svg {...base} width={16} height={16}><path d="m6 9 6 6 6-6" /></svg>;
export const IconArrowDown = () => <svg {...base}><path d="M12 5v14M19 12l-7 7-7-7" /></svg>;
export const IconSettings = () => <svg {...base}><path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6" /></svg>;
export const IconClose = () => <svg {...base}><path d="M18 6 6 18M6 6l12 12" /></svg>;
export const IconBack = () => <svg {...base}><path d="m15 18-6-6 6-6" /></svg>;
export const IconRefresh = () => <svg {...base} width={16} height={16}><path d="M21 12a9 9 0 1 1-3-6.7L21 8" /><path d="M21 3v5h-5" /></svg>;
export const IconCheck = () => <svg {...base} width={28} height={28}><path d="M20 6 9 17l-5-5" /></svg>;
export const IconAlert = () => <svg {...base} width={28} height={28}><path d="M12 9v4M12 17h.01" /><circle cx="12" cy="12" r="10" /></svg>;
export const IconDot = () => <svg width={16} height={16} viewBox="0 0 16 16" aria-hidden><circle cx="8" cy="8" r="3" fill="currentColor" /></svg>;
export const IconSmallCheck = () => <svg {...base} width={16} height={16}><path d="M20 6 9 17l-5-5" /></svg>;
