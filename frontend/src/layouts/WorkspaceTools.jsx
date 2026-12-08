import { Menu } from 'lucide-react';
import { Link } from 'react-router-dom';
import ActivityNotificationBell from '../components/ActivityNotificationBell';
import MediaImage from '../components/MediaImage';
import { DEFAULT_AVATAR } from '../components/imageDelivery';

export default function WorkspaceTools({ user, portal, drawerOpen, onOpenDrawer, showNotificationBell = true, ...notificationProps }) {
  return (
    <div role="group" aria-label="Tiện ích trang quản trị" className="relative z-[80] mb-3 flex items-center justify-between gap-2 lg:justify-end">
      <button type="button" onClick={onOpenDrawer} aria-label="Mở menu điều hướng"
        aria-controls={portal + '-navigation'} aria-expanded={drawerOpen}
        className="grid size-11 place-items-center rounded-xl border border-slate-800 bg-slate-900 text-slate-200 lg:hidden">
        <Menu size={20} aria-hidden="true" />
      </button>
      <div className="flex items-center gap-2">
        {showNotificationBell && <ActivityNotificationBell key={user?.id ?? user?.email} {...notificationProps} />}
        <Link to={'/' + portal + '/profile'} aria-label="Hồ sơ cá nhân" title={user?.fullName || 'Hồ sơ cá nhân'}
          className="grid size-11 place-items-center rounded-full border border-slate-800 bg-slate-900 transition hover:border-amber-500/60">
          <MediaImage fallback={DEFAULT_AVATAR} deliveryWidth={96} src={user?.avatar || DEFAULT_AVATAR}
            alt="" className="size-9 rounded-full object-cover" />
        </Link>
      </div>
    </div>
  );
}
