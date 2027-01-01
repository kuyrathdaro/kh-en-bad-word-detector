import { useId } from "react";

export default function BrandLogo({ size = 32, className = "" }) {
  const uid = useId().replace(/:/g, "");
  const bgId = `wm-bg-${uid}`;
  const goldId = `wm-gold-${uid}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className ? `brand-logo ${className}` : "brand-logo"}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={bgId} x1="3" y1="2" x2="33" y2="34" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#188065" />
          <stop offset="100%" stopColor="#0e5443" />
        </linearGradient>
        <linearGradient id={goldId} x1="24" y1="5" x2="31" y2="12" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fde08d" />
          <stop offset="100%" stopColor="#eba934" />
        </linearGradient>
      </defs>

      <rect width="36" height="36" rx="9.5" fill={`url(#${bgId})`} />
      <rect
        x="0.75"
        y="0.75"
        width="34.5"
        height="34.5"
        rx="8.75"
        stroke="#ffffff"
        strokeOpacity="0.16"
        strokeWidth="1.2"
      />

      {/* Wish speech bubble */}
      <path
        d="M12.5 9.2H23.2C26.2 9.2 28.6 11.6 28.6 14.6V18.8C28.6 21.8 26.2 24.2 23.2 24.2H14.5L9.7 28C9 28.55 8 28.05 8 27.15V23.15C7.35 22.15 7 20.95 7 19.65V14.6C7 11.6 9.45 9.2 12.5 9.2Z"
        fill="#ffffff"
      />

      {/* Verified checkmark */}
      <path
        d="M13.2 16.8L16.35 19.95L22.9 13.4"
        stroke="#0f5a47"
        strokeWidth="2.65"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Warm gold wedding wish sparkle */}
      <path
        d="M27.8 4.4Q28.15 8.15 31.9 8.5Q28.15 8.85 27.8 12.6Q27.45 8.85 23.7 8.5Q27.45 8.15 27.8 4.4Z"
        fill={`url(#${goldId})`}
        stroke="#0e5443"
        strokeWidth="0.9"
        strokeLinejoin="round"
      />
    </svg>
  );
}
