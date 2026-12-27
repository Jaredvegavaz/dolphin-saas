export { cn } from "./lib/cn";
export {
  SPATIAL_BOUNCE_SPRING,
  SPATIAL_CRITICALLY_DAMPED,
  SPATIAL_REDUCED_TRANSITION,
  SPATIAL_SPRING,
  useSpatialReducedMotion,
} from "./lib/motion";
export { useRevealSelected } from "./lib/use-reveal-selected";

export { DolphinLogo, type DolphinApp, type DolphinLogoProps } from "./brand/DolphinLogo";

export {
  SpatialCanvas,
  type SpatialCanvasProps,
} from "./components/spatial/SpatialCanvas";
export {
  GlassPanel,
  type GlassPanelProps,
  type GlassPlane,
  type GlassRadius,
} from "./components/spatial/GlassPanel";
export {
  FloatingDock,
  type FloatingDockItem,
  type FloatingDockProps,
} from "./components/spatial/FloatingDock";
export {
  PillBar,
  type PillBarItem,
  type PillBarProps,
} from "./components/spatial/PillBar";

export { Button, buttonVariants, type ButtonProps } from "./components/Button";
export { Input, type InputProps } from "./components/Input";
export { Textarea, type TextareaProps } from "./components/Textarea";
export { Label, type LabelProps } from "./components/Label";
export {
  FormField,
  useFormFieldContext,
  type FormFieldContextValue,
  type FormFieldProps,
} from "./components/FormField";

export {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectScrollDownButton,
  SelectScrollUpButton,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
  type SelectTriggerProps,
} from "./components/Select";

export { Switch, type SwitchProps } from "./components/Switch";
export { Checkbox, type CheckboxProps } from "./components/Checkbox";
export { Tabs, TabsContent, TabsList, TabsTrigger } from "./components/Tabs";
export {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
  type TooltipProviderProps,
} from "./components/Tooltip";
export {
  Avatar,
  AvatarFallback,
  AvatarImage,
  type AvatarProps,
} from "./components/Avatar";
export { Separator, type SeparatorProps } from "./components/Separator";

export {
  Badge,
  StatusPill,
  badgeVariants,
  type BadgeProps,
  type StatusPillProps,
} from "./components/Badge";

export {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
  type DialogContentProps,
  type DialogProps,
} from "./components/Dialog";

export {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetOverlay,
  SheetPortal,
  SheetTitle,
  SheetTrigger,
  type SheetContentProps,
  type SheetProps,
  type SheetSide,
} from "./components/Sheet";

export {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuPortal,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
  type DropdownMenuItemProps,
  type DropdownMenuLabelProps,
  type DropdownMenuSubTriggerProps,
} from "./components/DropdownMenu";

export {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandLoading,
  CommandPalette,
  CommandSeparator,
  CommandShortcut,
  type CommandDialogProps,
  type CommandPaletteGroup,
  type CommandPaletteItem,
  type CommandPaletteProps,
} from "./components/CommandPalette";

export {
  Toaster,
  toast,
  useSonner,
  type ExternalToast,
  type ToasterProps,
} from "./components/Toaster";

export {
  Skeleton,
  type SkeletonProps,
  type SkeletonRadius,
} from "./components/Skeleton";
export { EmptyState, type EmptyStateProps } from "./components/EmptyState";
export { PinPad, type PinPadProps } from "./components/PinPad";
export {
  NumericKeypad,
  type NumericKeypadProps,
} from "./components/pos/NumericKeypad";
export {
  QuantityStepper,
  type QuantityStepperProps,
} from "./components/pos/QuantityStepper";
export { DishCard, type DishCardProps } from "./components/pos/DishCard";
export { DishTile, type DishTileProps } from "./components/pos/DishTile";
