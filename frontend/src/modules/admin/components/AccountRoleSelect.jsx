import { useEffect, useId, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { roleLabel } from '../../../utils/roleLabels';
import { EMPLOYEE_ROLES } from '../../auth/portalAccess';

export default function AccountRoleSelect({ id, value, roles = EMPLOYEE_ROLES, onChange, disabled, label = 'Vai trò', className = '' }) {
  const menuId = useId();
  const trigger = useRef(null);
  const menu = useRef(null);
  const [open, setOpen] = useState(false);

  const placeMenu = () => {
    const rect = trigger.current.getBoundingClientRect();
    const width = Math.min(Math.max(rect.width, 160), window.innerWidth - 24);
    const spaceBelow = window.innerHeight - rect.bottom - 16;
    const spaceAbove = rect.top - 16;
    const showAbove = spaceBelow < 180 && spaceAbove > spaceBelow;
    Object.assign(menu.current.style, {
      width: width + 'px',
      left: Math.max(12, Math.min(rect.left, window.innerWidth - width - 12)) + 'px',
      top: showAbove ? 'auto' : rect.bottom + 6 + 'px',
      bottom: showAbove ? window.innerHeight - rect.top + 6 + 'px' : 'auto',
      maxHeight: Math.min(260, Math.max(spaceAbove, spaceBelow)) + 'px',
    });
  };

  useEffect(() => {
    if (!open) return;
    const popup = menu.current;
    const closeOnMove = (event) => {
      if (popup.matches(':popover-open') && (!(event.target instanceof Node) || !popup.contains(event.target))) {
        popup.hidePopover();
      }
    };
    window.addEventListener('resize', closeOnMove);
    window.addEventListener('scroll', closeOnMove, true);
    return () => {
      window.removeEventListener('resize', closeOnMove);
      window.removeEventListener('scroll', closeOnMove, true);
    };
  }, [open]);

  const moveFocus = (event) => {
    if (event.key === 'Escape' || event.key === 'Tab') {
      if (event.key === 'Escape') event.preventDefault();
      menu.current.hidePopover();
      trigger.current.focus({ preventScroll: true });
      return;
    }
    const buttons = [...menu.current.querySelectorAll('button')];
    const position = buttons.indexOf(document.activeElement);
    const next = {
      ArrowDown: (position + 1) % buttons.length,
      ArrowUp: (position - 1 + buttons.length) % buttons.length,
      Home: 0,
      End: buttons.length - 1,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    buttons[next]?.focus({ preventScroll: true });
  };

  return (
    <>
      <button id={id} ref={trigger} type="button" disabled={disabled} popoverTarget={menuId} aria-haspopup="menu" aria-expanded={open}
        aria-label={label + ', ' + roleLabel(value)}
        className={'inline-flex items-center justify-between gap-2 rounded-lg border text-left disabled:opacity-50 ' + className}>
        <span>{roleLabel(value)}</span><ChevronDown size={14} aria-hidden="true" />
      </button>
      <div id={menuId} ref={menu} popover="auto" role="menu" aria-label={label}
        onBeforeToggle={(event) => { if (event.newState === 'open') placeMenu(); }}
        onToggle={(event) => {
          setOpen(event.newState === 'open');
          if (event.newState === 'open') {
            const selected = menu.current.querySelector('[aria-checked="true"]') ?? menu.current.querySelector('button');
            selected?.focus({ preventScroll: true });
          }
        }}
        onKeyDown={moveFocus} className="workspace-account-role-menu">
        {roles.map((role) => (
          <button key={role} type="button" role="menuitemradio" aria-checked={role === value}
            onClick={() => {
              menu.current.hidePopover();
              trigger.current.focus({ preventScroll: true });
              if (role !== value) onChange(role);
            }}>
            {roleLabel(role)}
            {role === value && <Check size={15} aria-hidden="true" />}
          </button>
        ))}
      </div>
    </>
  );
}
