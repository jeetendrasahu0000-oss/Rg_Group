import React from "react";

const PureVegBadge = ({ showLabel = false, size = "sm", className = "" }) => {
  const box = size === "md" ? "h-5 w-5" : "h-4 w-4";
  const dot = size === "md" ? "h-2.5 w-2.5" : "h-2 w-2";

  return (
    <span className={`inline-flex items-center gap-1.5 ${className}`}>
      <span
        className={`inline-flex ${box} items-center justify-center rounded-[4px] border-[1.5px] border-[#15803d] bg-white/95 shadow-xs`}
        title="100% Pure Vegetarian"
        aria-label="100% Pure Vegetarian"
      >
        <span className={`${dot} rounded-full bg-[#15803d]`} />
      </span>
      {showLabel && (
        <span className="text-[11px] font-semibold tracking-wide text-[#15803d] uppercase">
          Pure Veg
        </span>
      )}
    </span>
  );
};

export default PureVegBadge;
