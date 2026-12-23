import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { MoreVertical, AlertTriangle } from "lucide-react";

/**
 * Reusable accessible three-dot (⋮) Actions dropdown rendered via Portal
 * so it never clips inside scrollable overflow-x-auto tables.
 */
const ActionMenu = ({ items = [], label = "Actions" }) => {
  const visibleItems = items.filter((item) => item && !item.hidden);
  const triggerRef = useRef(null);
  const menuRef = useRef(null);

  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState({ top: 0, left: 0 });
  const [pendingConfirm, setPendingConfirm] = useState(null);

  const positionMenu = () => {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const menuWidth = 224;
    const estimatedHeight = Math.min(visibleItems.length * 42 + 16, 360);
    const spaceBelow = window.innerHeight - rect.bottom;
    const top =
      spaceBelow < estimatedHeight && rect.top > estimatedHeight
        ? rect.top - estimatedHeight - 4
        : rect.bottom + 4;
    const left = Math.max(
      8,
      Math.min(rect.right - menuWidth, window.innerWidth - menuWidth - 8)
    );
    setCoords({ top, left });
  };

  useEffect(() => {
    if (!open) return undefined;
    positionMenu();

    const onKeyDown = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onPointerDown = (e) => {
      if (
        menuRef.current?.contains(e.target) ||
        triggerRef.current?.contains(e.target)
      ) {
        return;
      }
      setOpen(false);
    };
    const onScrollOrResize = () => setOpen(false);

    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("mousedown", onPointerDown);
    window.addEventListener("scroll", onScrollOrResize, true);
    window.addEventListener("resize", onScrollOrResize);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("scroll", onScrollOrResize, true);
      window.removeEventListener("resize", onScrollOrResize);
    };
  }, [open, visibleItems.length]);

  if (!visibleItems.length) return null;

  const handleSelect = (item) => {
    setOpen(false);
    if (item.confirmTitle || item.confirmMessage) {
      setPendingConfirm(item);
    } else {
      item.onClick?.();
    }
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#790d16]/15 bg-white text-[#33221c]/80 transition hover:border-[#790d16]/40 hover:bg-[#fff5f3] hover:text-[#790d16] focus:outline-none focus:ring-2 focus:ring-[#790d16]/30"
      >
        <MoreVertical className="h-4 w-4" />
      </button>

      {open &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            style={{ top: coords.top, left: coords.left }}
            className="fixed z-[90] w-[224px] overflow-hidden rounded-2xl border border-[#790d16]/15 bg-white p-1.5 shadow-2xl"
          >
            {visibleItems.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id || item.label}
                  type="button"
                  role="menuitem"
                  disabled={item.disabled}
                  title={item.disabledReason || item.title || undefined}
                  onClick={() => handleSelect(item)}
                  className={`flex w-full items-start gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium transition disabled:cursor-not-allowed disabled:opacity-50 ${
                    item.danger
                      ? "text-red-700 hover:bg-red-50"
                      : "text-[#33221c] hover:bg-[#fff5f3] hover:text-[#790d16]"
                  }`}
                >
                  {Icon && <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0" />}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{item.label}</span>
                    {item.disabled && item.disabledReason && (
                      <span className="mt-0.5 block text-[10px] font-normal leading-tight text-red-600">
                        {item.disabledReason}
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>,
          document.body
        )}

      {pendingConfirm &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 p-4 backdrop-blur-xs"
            onClick={() => setPendingConfirm(null)}
          >
            <div
              role="alertdialog"
              aria-modal="true"
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-3xl border border-[#790d16]/15 bg-white p-6 shadow-2xl"
            >
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-red-50 text-red-700">
                  <AlertTriangle className="h-5 w-5" />
                </span>
                <div>
                  <h3 className="text-base font-bold text-[#33221c]">
                    {pendingConfirm.confirmTitle || "Confirm Action"}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-[#6b5a54]">
                    {pendingConfirm.confirmMessage || "Are you sure you want to proceed?"}
                  </p>
                </div>
              </div>
              <div className="mt-5 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPendingConfirm(null)}
                  className="rounded-xl border border-[#790d16]/20 px-4 py-2 text-xs font-semibold text-[#33221c] hover:bg-[#fff5f3]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const fn = pendingConfirm.onClick;
                    setPendingConfirm(null);
                    fn?.();
                  }}
                  className={`rounded-xl px-4 py-2 text-xs font-semibold text-white ${
                    pendingConfirm.danger
                      ? "bg-red-700 hover:bg-red-800"
                      : "bg-[#790d16] hover:bg-[#5a0a11]"
                  }`}
                >
                  {pendingConfirm.confirmLabel || "Confirm"}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};

export default ActionMenu;
