"use client";

import { Icon } from "@/components/Icon";
import { useTheme } from "@/components/ThemeProvider";

export function ThemeToggle({ className = "" }: { className?: string }) {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === "dark";
  const label = isDark ? "Zu hellem Modus wechseln" : "Zu dunklem Modus wechseln";

  return (
    <button type="button" onClick={toggleTheme} className={`p-2 ${className}`} title={label} aria-label={label}>
      <Icon name={isDark ? "sun" : "moon"} />
    </button>
  );
}
