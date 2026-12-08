"use client";

import * as React from "react";
import * as RadixDialog from "@radix-ui/react-dialog";
import { Command as CommandPrimitive } from "cmdk";
import { Search } from "lucide-react";
import { cn } from "../lib/cn";
import { useSpatialReducedMotion } from "../lib/motion";

export const Command = React.forwardRef<
  React.ElementRef<typeof CommandPrimitive>,
  React.ComponentPropsWithoutRef<typeof CommandPrimitive>
>(({ className, ...props }, ref) => (
  <CommandPrimitive
    ref={ref}
    className={cn(
      "flex h-full w-full flex-col overflow-hidden rounded-[var(--radius-sheet)]",
      "bg-transparent text-[var(--ink-primary)] font-[var(--font-sans)]",
      className,
    )}
    {...props}
  />
));
Command.displayName = CommandPrimitive.displayName;

export interface CommandDialogProps
  extends React.ComponentPropsWithoutRef<typeof RadixDialog.Root> {
  /** Accessible dialog title announced to screen readers (visually hidden). */
  label?: string;
  /** Accessible dialog description announced to screen readers (visually hidden). */
  description?: string;
  className?: string;
  children?: React.ReactNode;
}

/** Instantaneous keyboard-first CommandDialog (zero open/close animation per Raycast ergonomics). */
export function CommandDialog({
  children,
  label = "Paleta de comandos",
  description = "Busca acciones rápidas, mesas o secciones",
  className,
  ...props
}: CommandDialogProps): React.ReactElement {
  return (
    <RadixDialog.Root {...props}>
      <RadixDialog.Portal>
        <RadixDialog.Overlay className="fixed inset-0 z-50 bg-[var(--glass-scrim)] [backdrop-filter:var(--glass-blur-1)]" />
        <div className="pointer-events-none fixed inset-0 z-50 flex items-start justify-center p-4 pt-[12vh]">
          <RadixDialog.Content
            className={cn(
              "pointer-events-auto relative z-50 w-full max-w-xl overflow-hidden",
              "rounded-[var(--radius-sheet)] border border-[var(--border-subtle)]",
              "bg-[var(--glass-plane-3)] [backdrop-filter:var(--glass-blur-3)]",
              "text-[var(--ink-primary)] shadow-[var(--elevation-3),var(--glass-rim-specular)]",
              "focus-visible:outline-none",
              className,
            )}
          >
            <RadixDialog.Title className="sr-only">{label}</RadixDialog.Title>
            <RadixDialog.Description className="sr-only">
              {description}
            </RadixDialog.Description>
            <Command>{children}</Command>
          </RadixDialog.Content>
        </div>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  );
}

export const CommandInput = React.forwardRef<
  React.ElementRef<typeof CommandPrimitive.Input>,
  React.ComponentPropsWithoutRef<typeof CommandPrimitive.Input>
>(({ className, ...props }, ref) => (
  <div
    className="flex min-h-12 items-center gap-3 border-b border-[var(--border-subtle)] px-4"
    cmdk-input-wrapper=""
  >
    <Search
      className="h-4 w-4 shrink-0 text-[var(--ink-muted)]"
      aria-hidden="true"
    />
    <CommandPrimitive.Input
      ref={ref}
      className={cn(
        "flex min-h-11 w-full rounded-[var(--radius-control)] bg-transparent py-2 text-sm text-[var(--ink-primary)]",
        "placeholder:text-[var(--ink-muted)]",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-secondary)]",
        "disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
      {...props}
    />
  </div>
));
CommandInput.displayName = CommandPrimitive.Input.displayName;

export const CommandList = React.forwardRef<
  React.ElementRef<typeof CommandPrimitive.List>,
  React.ComponentPropsWithoutRef<typeof CommandPrimitive.List>
>(({ className, ...props }, ref) => (
  <CommandPrimitive.List
    ref={ref}
    className={cn(
      "max-h-[340px] overflow-y-auto overflow-x-hidden p-2",
      className,
    )}
    {...props}
  />
));
CommandList.displayName = CommandPrimitive.List.displayName;

export const CommandEmpty = React.forwardRef<
  React.ElementRef<typeof CommandPrimitive.Empty>,
  React.ComponentPropsWithoutRef<typeof CommandPrimitive.Empty>
>(({ className, ...props }, ref) => (
  <CommandPrimitive.Empty
    ref={ref}
    className={cn(
      "py-8 text-center text-sm text-[var(--ink-secondary)]",
      className,
    )}
    {...props}
  />
));
CommandEmpty.displayName = CommandPrimitive.Empty.displayName;

export const CommandGroup = React.forwardRef<
  React.ElementRef<typeof CommandPrimitive.Group>,
  React.ComponentPropsWithoutRef<typeof CommandPrimitive.Group>
>(({ className, ...props }, ref) => (
  <CommandPrimitive.Group
    ref={ref}
    className={cn(
      "overflow-hidden p-1 text-[var(--ink-primary)]",
      "[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:text-[var(--ink-secondary)]",
      className,
    )}
    {...props}
  />
));
CommandGroup.displayName = CommandPrimitive.Group.displayName;

export const CommandSeparator = React.forwardRef<
  React.ElementRef<typeof CommandPrimitive.Separator>,
  React.ComponentPropsWithoutRef<typeof CommandPrimitive.Separator>
>(({ className, ...props }, ref) => (
  <CommandPrimitive.Separator
    ref={ref}
    className={cn("-mx-1 my-1.5 h-px bg-[var(--border-subtle)]", className)}
    {...props}
  />
));
CommandSeparator.displayName = CommandPrimitive.Separator.displayName;

export const CommandItem = React.forwardRef<
  React.ElementRef<typeof CommandPrimitive.Item>,
  React.ComponentPropsWithoutRef<typeof CommandPrimitive.Item>
>(({ className, ...props }, ref) => {
  const reducedMotion = useSpatialReducedMotion();

  return (
    <CommandPrimitive.Item
      ref={ref}
      className={cn(
        "relative flex min-h-11 cursor-pointer select-none items-center gap-3 rounded-[var(--radius-control)]",
        "px-3 py-2 text-sm text-[var(--ink-primary)] outline-none",
        "transition-[transform,background-color,color] duration-150 ease-[var(--ease-out)]",
        "motion-reduce:transition-none motion-reduce:active:scale-100",
        !reducedMotion && "active:scale-[0.97]",
        "data-[selected=true]:bg-[var(--accent-secondary-soft)] data-[selected=true]:text-[var(--ink-primary)]",
        "data-[disabled=true]:pointer-events-none data-[disabled=true]:opacity-50",
        className,
      )}
      {...props}
    />
  );
});
CommandItem.displayName = CommandPrimitive.Item.displayName;

export const CommandLoading = React.forwardRef<
  React.ElementRef<typeof CommandPrimitive.Loading>,
  React.ComponentPropsWithoutRef<typeof CommandPrimitive.Loading>
>(({ className, ...props }, ref) => (
  <CommandPrimitive.Loading
    ref={ref}
    className={cn(
      "py-6 text-center text-sm text-[var(--ink-secondary)]",
      className,
    )}
    {...props}
  />
));
CommandLoading.displayName = CommandPrimitive.Loading.displayName;

export function CommandShortcut({
  className,
  ...props
}: React.HTMLAttributes<HTMLSpanElement>): React.ReactElement {
  return (
    <span
      className={cn(
        "ml-auto font-[var(--font-mono)] text-xs text-[var(--ink-muted)]",
        className,
      )}
      {...props}
    />
  );
}

export interface CommandPaletteItem {
  id?: string;
  value?: string;
  label: string;
  icon?: React.ReactNode;
  shortcut?: string;
  keywords?: string[];
  disabled?: boolean;
  onSelect?: () => void;
}

export interface CommandPaletteGroup {
  heading: string;
  items: CommandPaletteItem[];
}

export interface CommandPaletteProps {
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  placeholder?: string;
  emptyText?: string;
  label?: string;
  groups?: CommandPaletteGroup[];
  children?: React.ReactNode;
  /** Enables global Cmd+K / Ctrl+K keyboard toggle. */
  shortcut?: boolean;
  className?: string;
}

/** High-level keyboard command palette supporting structured groups or custom children. */
export function CommandPalette({
  open,
  defaultOpen = false,
  onOpenChange,
  placeholder = "Buscar comandos o secciones...",
  emptyText = "Sin resultados.",
  label = "Paleta de comandos",
  groups,
  children,
  shortcut = false,
  className,
}: CommandPaletteProps): React.ReactElement {
  const [uncontrolledOpen, setUncontrolledOpen] = React.useState(defaultOpen);
  const isControlled = open !== undefined;
  const isOpen = isControlled ? open : uncontrolledOpen;

  const setOpen = React.useCallback(
    (nextOpen: boolean) => {
      if (!isControlled) {
        setUncontrolledOpen(nextOpen);
      }
      onOpenChange?.(nextOpen);
    },
    [isControlled, onOpenChange],
  );

  React.useEffect(() => {
    if (!shortcut) return;

    const handleKeyDown = (event: KeyboardEvent): void => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen(!isOpen);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [shortcut, isOpen, setOpen]);

  return (
    <CommandDialog
      open={isOpen}
      onOpenChange={setOpen}
      label={label}
      className={className}
    >
      <CommandInput placeholder={placeholder} />
      <CommandList>
        <CommandEmpty>{emptyText}</CommandEmpty>
        {groups?.map((group, groupIndex) => (
          <React.Fragment key={group.heading}>
            {groupIndex > 0 ? <CommandSeparator /> : null}
            <CommandGroup heading={group.heading}>
              {group.items.map((item) => (
                <CommandItem
                  key={item.id ?? item.value ?? item.label}
                  value={item.value ?? item.label}
                  keywords={item.keywords}
                  disabled={item.disabled}
                  onSelect={() => {
                    item.onSelect?.();
                    setOpen(false);
                  }}
                >
                  {item.icon ? (
                    <span className="shrink-0 text-[var(--ink-secondary)]">
                      {item.icon}
                    </span>
                  ) : null}
                  <span className="truncate">{item.label}</span>
                  {item.shortcut ? (
                    <CommandShortcut>{item.shortcut}</CommandShortcut>
                  ) : null}
                </CommandItem>
              ))}
            </CommandGroup>
          </React.Fragment>
        ))}
        {children}
      </CommandList>
    </CommandDialog>
  );
}
