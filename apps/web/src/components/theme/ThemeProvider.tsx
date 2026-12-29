"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { Toaster, TooltipProvider } from "@dolphin/ui";
import { ActionFailureNotices } from "@/components/errors/ActionFailureNotices";
import { NavigationProgress } from "@/components/shell/NavigationProgress";

export type ThemeMode = "light" | "spatial-dark";

interface ThemeContextValue {
  theme: ThemeMode;
  setTheme: (next: ThemeMode) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

const THEME_STORAGE_KEY = "dolphin-theme";
const THEME_COOKIE_NAME = "dolphin-theme";

function applyDocumentTheme(theme: ThemeMode): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  if (theme === "spatial-dark") {
    root.dataset.theme = "spatial-dark";
  } else {
    delete root.dataset.theme;
  }
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Ignore storage quota errors in restricted webviews.
  }
  document.cookie = `${THEME_COOKIE_NAME}=${theme}; path=/; max-age=31536000; samesite=lax`;
}

export interface ThemeProviderProps {
  initialTheme?: ThemeMode;
  children: ReactNode;
}

export function ThemeProvider({
  initialTheme = "light",
  children,
}: ThemeProviderProps) {
  const [theme, setThemeState] = useState<ThemeMode>(initialTheme);

  useEffect(() => {
    applyDocumentTheme(theme);
  }, [theme]);

  const setTheme = useCallback((next: ThemeMode) => {
    setThemeState(next);
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => (prev === "light" ? "spatial-dark" : "light"));
  }, []);

  const value = useMemo<ThemeContextValue>(
    () => ({ theme, setTheme, toggleTheme }),
    [theme, setTheme, toggleTheme],
  );

  return (
    <ThemeContext.Provider value={value}>
      <TooltipProvider>
        {children}
        <ActionFailureNotices />
        <NavigationProgress />
        {/* At the top: at the bottom it covered Cobrar and the phone menu. */}
        <Toaster theme={theme === "spatial-dark" ? "dark" : "light"} position="top-center" />
      </TooltipProvider>
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error("useTheme must be used inside ThemeProvider");
  }
  return context;
}
