import { useEffect, useState } from 'react';
import { isSafeJournalPhotoSrc } from '../../utils/security';

export function TeacherAvatar({
  src,
  name,
  sizeClass = 'w-9 h-9 text-xs',
  className = '',
}: {
  src?: string;
  name?: string;
  sizeClass?: string;
  className?: string;
}) {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [src]);

  const validSrc = src && isSafeJournalPhotoSrc(src) && !imgError ? src : '';
  const initials = (name || 'G').trim().slice(0, 2).toUpperCase() || 'G';

  if (validSrc) {
    return (
      <img
        src={validSrc}
        alt={`Foto profil ${name || 'guru'}`}
        referrerPolicy="no-referrer"
        onError={() => setImgError(true)}
        className={`${sizeClass} rounded-full object-cover border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 shrink-0 ${className}`}
      />
    );
  }

  return (
    <div
      className={`${sizeClass} rounded-full bg-blue-100 dark:bg-blue-950/70 text-[#1d4ed8] dark:text-sky-300 font-bold flex items-center justify-center shrink-0 uppercase ${className}`}
      aria-hidden="true"
    >
      {initials}
    </div>
  );
}
