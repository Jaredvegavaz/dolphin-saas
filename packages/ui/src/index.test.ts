import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { compile } from "tailwindcss";
import * as UI from "./index";

const TOKENS_PATH = resolve(import.meta.dirname, "styles/tokens.css");
const TAILWIND_CSS_PATH = resolve(
  import.meta.dirname,
  "../node_modules/tailwindcss/index.css",
);

describe("@dolphin/ui exports and utilities", () => {
  it("merges Tailwind classes cleanly via cn", () => {
    expect(UI.cn("px-2 py-1", "px-4")).toBe("py-1 px-4");
  });

  it("exports all required spatial primitives, brand, and core components", () => {
    const requiredExports = [
      "cn",
      "SPATIAL_SPRING",
      "SPATIAL_CRITICALLY_DAMPED",
      "SPATIAL_BOUNCE_SPRING",
      "SPATIAL_REDUCED_TRANSITION",
      "useSpatialReducedMotion",
      "DolphinLogo",
      "SpatialCanvas",
      "GlassPanel",
      "FloatingDock",
      "PillBar",
      "Button",
      "buttonVariants",
      "Input",
      "Textarea",
      "Label",
      "FormField",
      "useFormFieldContext",
      "Select",
      "SelectGroup",
      "SelectValue",
      "SelectTrigger",
      "SelectContent",
      "SelectLabel",
      "SelectItem",
      "SelectSeparator",
      "Switch",
      "Checkbox",
      "Tabs",
      "TabsList",
      "TabsTrigger",
      "TabsContent",
      "TooltipProvider",
      "Tooltip",
      "TooltipTrigger",
      "TooltipContent",
      "Avatar",
      "AvatarImage",
      "AvatarFallback",
      "Separator",
      "Badge",
      "StatusPill",
      "badgeVariants",
      "Dialog",
      "DialogTrigger",
      "DialogContent",
      "DialogHeader",
      "DialogFooter",
      "DialogTitle",
      "DialogDescription",
      "DialogClose",
      "Sheet",
      "SheetTrigger",
      "SheetClose",
      "SheetContent",
      "SheetHeader",
      "SheetFooter",
      "SheetTitle",
      "SheetDescription",
      "DropdownMenu",
      "DropdownMenuTrigger",
      "DropdownMenuContent",
      "DropdownMenuItem",
      "DropdownMenuLabel",
      "DropdownMenuSeparator",
      "DropdownMenuShortcut",
      "Command",
      "CommandDialog",
      "CommandInput",
      "CommandList",
      "CommandEmpty",
      "CommandGroup",
      "CommandItem",
      "CommandSeparator",
      "CommandPalette",
      "Toaster",
      "toast",
      "useSonner",
      "Skeleton",
      "EmptyState",
      "PinPad",
      "NumericKeypad",
      "QuantityStepper",
      "DishCard",
    ] as const;

    for (const symbol of requiredExports) {
      expect(UI[symbol], `Expected export ${symbol}`).toBeDefined();
    }
  });

  it("defines restrained Spatial light/dark tokens and compiles cleanly with Tailwind v4", async () => {
    const tokensCss = readFileSync(TOKENS_PATH, "utf8");
    const tailwindEntry = readFileSync(TAILWIND_CSS_PATH, "utf8");

    expect(tokensCss).toContain("--canvas-base: #F6F3EC;");
    expect(tokensCss).toContain("--canvas-warm-glow: none;");
    expect(tokensCss).toContain("--accent-primary: #C93D1E;");
    expect(tokensCss).toContain("--accent-primary-hover: #B03217;");
    expect(tokensCss).toContain("--accent-primary-active: #962912;");
    expect(tokensCss).toContain("--accent-primary-foreground: #FAF8F4;");
    expect(tokensCss).toContain("--accent-secondary: #0B6B74;");
    expect(tokensCss).toContain("--radius-window: 20px;");
    expect(tokensCss).toContain("--radius-sheet: 16px;");
    expect(tokensCss).toContain("--radius-card: 12px;");
    expect(tokensCss).toContain("--radius-control: 10px;");
    expect(tokensCss).toContain("--status-available: #25B86B;");
    expect(tokensCss).toContain("--status-warning: #FFB020;");
    expect(tokensCss).toContain("--status-danger: #E53935;");
    expect(tokensCss).toContain('[data-theme="spatial-dark"]');
    expect(tokensCss).toContain("--canvas-base: #101316;");
    expect(tokensCss).toContain("prefers-reduced-motion: reduce");
    expect(tokensCss).toContain("prefers-reduced-transparency: reduce");
    expect(tokensCss).toContain(".tabular-nums");
    expect(tokensCss).toContain(".no-scrollbar");
    expect(tokensCss).not.toMatch(/#FFFFFF/i);
    expect(tokensCss).not.toContain("transition: all");
    expect(UI.SPATIAL_BOUNCE_SPRING).not.toHaveProperty("bounce");

    const compiled = await compile(`@import "tailwindcss";\n${tokensCss}`, {
      loadStylesheet: async (id, base) => {
        if (id === "tailwindcss") {
          return { path: "tailwindcss", base, content: tailwindEntry };
        }
        throw new Error(`Unexpected stylesheet import: ${id}`);
      },
    });

    const output = compiled.build([
      "font-sans",
      "font-mono",
      "bg-canvas-base",
      "text-ink-primary",
      "rounded-card",
      "shadow-elevation-2",
    ]);

    expect(output).toContain(".font-sans");
    expect(output).toContain(".rounded-card");
    expect(output).not.toMatch(/(--[a-z-]+):\s*var\(\1\)/);
  });
});
