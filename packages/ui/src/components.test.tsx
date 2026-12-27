import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  Avatar,
  AvatarFallback,
  Badge,
  Button,
  Checkbox,
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  DishCard,
  DolphinLogo,
  DropdownMenu,
  DropdownMenuTrigger,
  EmptyState,
  FloatingDock,
  FormField,
  GlassPanel,
  Input,
  NumericKeypad,
  PillBar,
  PinPad,
  QuantityStepper,
  Select,
  SelectTrigger,
  SelectValue,
  Separator,
  Skeleton,
  SpatialCanvas,
  StatusPill,
  Switch,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Textarea,
  Toaster,
  Tooltip,
  TooltipProvider,
  TooltipTrigger,
} from "./index";

describe("@dolphin/ui components SSR & accessibility invariants", () => {
  it("renders DolphinLogo in full and markOnly variants without raw hex colors", () => {
    const fullMarkup = renderToStaticMarkup(
      <DolphinLogo variant="full" size="md" />,
    );
    expect(fullMarkup).toContain('rx="24%"');
    expect(fullMarkup).toContain("var(--accent-secondary)");
    expect(fullMarkup).toContain("var(--accent-primary)");
    expect(fullMarkup).toContain("dolphin");
    expect(fullMarkup).not.toMatch(/#[0-9a-fA-F]{3,8}/);

    const markMarkup = renderToStaticMarkup(
      <DolphinLogo variant="markOnly" size="lg" label="Dolphin POS" />,
    );
    expect(markMarkup).toContain('aria-label="Dolphin POS"');
    expect(markMarkup).not.toContain(">dolphin<");
  });

  it("renders SpatialCanvas light and spatial-dark themes and GlassPanel planes", () => {
    const darkCanvas = renderToStaticMarkup(
      <SpatialCanvas theme="spatial-dark">
        <GlassPanel plane={3} radius="sheet">
          Cocina KDS
        </GlassPanel>
      </SpatialCanvas>,
    );
    expect(darkCanvas).toContain('data-theme="spatial-dark"');
    expect(darkCanvas).toContain("var(--glass-plane-3)");
    expect(darkCanvas).toContain("var(--glass-rim-specular)");
    expect(darkCanvas).toContain("--radius-sheet");
    expect(darkCanvas).toContain("Cocina KDS");
  });

  it("renders FloatingDock and PillBar with accessible selection and tabular counts", () => {
    const dockMarkup = renderToStaticMarkup(
      <FloatingDock
        activeId="pos"
        items={[
          { id: "pos", label: "Caja", icon: <span>POS</span>, badge: 3 },
          { id: "tables", label: "Mesas", icon: <span>M</span> },
        ]}
      />,
    );
    expect(dockMarkup).toContain('aria-current="page"');
    expect(dockMarkup).toContain("tabular-nums");

    const pillMarkup = renderToStaticMarkup(
      <PillBar
        value="terraza"
        onValueChange={() => {}}
        items={[
          { id: "salon", label: "Salón", count: 12 },
          { id: "terraza", label: "Terraza", count: 6 },
        ]}
      />,
    );
    expect(pillMarkup).toContain('role="tablist"');
    expect(pillMarkup).toContain('aria-selected="true"');
    expect(pillMarkup).toContain("tabular-nums");
    expect(pillMarkup).toContain("no-scrollbar");
    expect(pillMarkup).toContain("rounded-[var(--radius-tag)]");
    expect(pillMarkup).toContain("whitespace-nowrap");

    const wrappedPillMarkup = renderToStaticMarkup(
      <PillBar
        value="salon"
        wrap
        onValueChange={() => {}}
        items={[{ id: "salon", label: "Salón" }]}
      />,
    );
    expect(wrappedPillMarkup).toContain("flex-wrap");
  });

  it("renders Button variants, POS >=44px targets, control radius, and accessible disabled state", () => {
    const primary = renderToStaticMarkup(<Button variant="primary">Cobrar</Button>);
    expect(primary).toContain("min-h-11");
    expect(primary).toContain("var(--accent-primary)");
    expect(primary).toContain("rounded-[var(--radius-control)]");

    const loading = renderToStaticMarkup(
      <Button variant="brand" loading>
        Guardando
      </Button>,
    );
    expect(loading).toContain('aria-busy="true"');
    expect(loading).toContain("disabled");
    expect(loading).toContain("disabled:bg-[var(--surface-muted)]");
    expect(loading).toContain("disabled:text-[var(--ink-secondary)]");
  });

  it("wires FormField id, aria-invalid, aria-describedby, and role=alert to Input and Textarea", () => {
    const fieldMarkup = renderToStaticMarkup(
      <FormField label="Correo electrónico" error="Correo inválido" required>
        <Input type="email" defaultValue="mal@" />
      </FormField>,
    );
    expect(fieldMarkup).toContain("<label");
    expect(fieldMarkup).toContain('aria-invalid="true"');
    expect(fieldMarkup).toContain('role="alert"');
    expect(fieldMarkup).toContain("Correo inválido");

    const textareaMarkup = renderToStaticMarkup(
      <FormField label="Notas" hint="Sin cebolla">
        <Textarea />
      </FormField>,
    );
    expect(textareaMarkup).toContain("<textarea");
    expect(textareaMarkup).toContain("Sin cebolla");
  });

  it("renders Badge, StatusPill, Avatar, Separator, Tabs, Controls, Command, Skeleton, EmptyState, and Toaster", () => {
    const markup = renderToStaticMarkup(
      <TooltipProvider>
        <div>
          <StatusPill variant="available">Disponible</StatusPill>
          <Badge variant="warning">Cuenta</Badge>
          <Avatar>
            <AvatarFallback>DM</AvatarFallback>
          </Avatar>
          <Separator />
          <Switch aria-label="Modo cocina" defaultChecked />
          <Checkbox aria-label="Incluir propina" defaultChecked />
          <Select>
            <SelectTrigger aria-label="Sucursal">
              <SelectValue placeholder="Selecciona sucursal" />
            </SelectTrigger>
          </Select>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="ghost">Ayuda</Button>
            </TooltipTrigger>
          </Tooltip>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="glass">Acciones</Button>
            </DropdownMenuTrigger>
          </DropdownMenu>
          <Tabs defaultValue="a">
            <TabsList>
              <TabsTrigger value="a">Turno</TabsTrigger>
            </TabsList>
            <TabsContent value="a">Contenido</TabsContent>
          </Tabs>
          <Command label="Comandos">
            <CommandInput placeholder="Buscar..." />
            <CommandList>
              <CommandEmpty>Sin resultados</CommandEmpty>
              <CommandGroup heading="Navegación">
                <CommandItem value="pos">Ir a Caja</CommandItem>
              </CommandGroup>
            </CommandList>
          </Command>
          <Skeleton className="h-6 w-24" />
          <EmptyState title="Sin órdenes" description="Las órdenes aparecerán aquí" />
          <Toaster />
        </div>
      </TooltipProvider>,
    );

    expect(markup).toContain("Disponible");
    expect(markup).toContain("var(--status-available)");
    expect(markup).toContain("DM");
    expect(markup).toContain('role="switch"');
    expect(markup).toContain('role="checkbox"');
    expect(markup).toContain("Selecciona sucursal");
    expect(markup).toContain("Ir a Caja");
    expect(markup).toContain("spatial-skeleton");
    expect(markup).toContain("Sin órdenes");
  });

  it("renders PinPad with >=56px tactile keys, w-full layout, and muted 16px icons", () => {
    const pinMarkup = renderToStaticMarkup(
      <PinPad value="12" maxLength={4} minLength={4} title="Ingresa tu PIN" />,
    );
    expect(pinMarkup).toContain("Ingresa tu PIN");
    expect(pinMarkup).toContain("min-h-14");
    expect(pinMarkup).toContain("min-w-14");
    expect(pinMarkup).not.toContain("max-w-xs");
    expect(pinMarkup).toContain("h-4 w-4 text-[var(--ink-muted)]");
    expect(pinMarkup).toContain('aria-label="PIN ingresado: 2 de 4 dígitos"');
  });

  it("renders NumericKeypad with >=52px tactile keys, quick MXN pills, and optional decimal", () => {
    const keypadMarkup = renderToStaticMarkup(
      <NumericKeypad value="150" allowDecimal />,
    );
    expect(keypadMarkup).toContain("min-h-[52px]");
    expect(keypadMarkup).toContain("min-w-[52px]");
    expect(keypadMarkup).toContain("tabular-nums");
    expect(keypadMarkup).toContain("spatial-focus-ring");
    expect(keypadMarkup).toContain("$50");
    expect(keypadMarkup).toContain("$100");
    expect(keypadMarkup).toContain("$200");
    expect(keypadMarkup).toContain("$500");
    expect(keypadMarkup).toContain(">00<");
    expect(keypadMarkup).toContain(">.<");
    expect(keypadMarkup).not.toMatch(/#[0-9a-fA-F]{3,8}/);

    const integerKeypad = renderToStaticMarkup(
      <NumericKeypad value="5" allowDecimal={false} showQuickAmounts={false} />,
    );
    expect(integerKeypad).not.toContain('aria-label="Punto decimal"');
    expect(integerKeypad).not.toContain("$500");
  });

  it("renders QuantityStepper with >=44px hit targets, tabular-nums, and min/max bounds", () => {
    const stepperMarkup = renderToStaticMarkup(
      <QuantityStepper value={2} min={1} max={2} />,
    );
    expect(stepperMarkup).toContain("min-h-11");
    expect(stepperMarkup).toContain("min-w-11");
    expect(stepperMarkup).toContain("tabular-nums");
    expect(stepperMarkup).toContain(">2<");
    expect(stepperMarkup).toContain('aria-label="Disminuir cantidad"');
    expect(stepperMarkup).toContain('aria-label="Aumentar cantidad"');
    expect(stepperMarkup).toContain("disabled");
    expect(stepperMarkup).not.toMatch(/#[0-9a-fA-F]{3,8}/);
  });

  it("renders DishCard as typographic card when imageUrl is absent, and photo card with inline allergens when present", () => {
    const typographicMarkup = renderToStaticMarkup(
      <DishCard
        title="Tacos al Pastor"
        price="$145.00"
        subtitle="Orden de 4"
        allergens={["Gluten", "Lácteos"]}
        onAdd={() => {}}
      />,
    );
    expect(typographicMarkup).not.toContain("aspect-[4/3]");
    expect(typographicMarkup).not.toContain(">TA<");
    expect(typographicMarkup).toContain("Tacos al Pastor");
    expect(typographicMarkup).toContain("$145.00");
    expect(typographicMarkup).toContain("tabular-nums");
    expect(typographicMarkup).toContain("var(--accent-primary)");
    expect(typographicMarkup).toContain("Alérgenos: Gluten, Lácteos");
    expect(typographicMarkup).toContain("h-3.5 w-3.5");
    expect(typographicMarkup).not.toMatch(/#[0-9a-fA-F]{3,8}/);

    const allergyFlagMarkup = renderToStaticMarkup(
      <DishCard
        title="Mole Negro"
        price="$190.00"
        hasAllergyWarning
        onAdd={() => {}}
      />,
    );
    expect(allergyFlagMarkup).toContain("Alérgenos");

    const snoozedPhotoMarkup = renderToStaticMarkup(
      <DishCard
        title="Aguachile Verde"
        price="$220.00"
        imageUrl="https://example.com/aguachile.jpg"
        snoozed
        onAdd={() => {}}
        onSelect={() => {}}
      />,
    );
    expect(snoozedPhotoMarkup).toContain("aspect-[4/3]");
    expect(snoozedPhotoMarkup).toContain('src="https://example.com/aguachile.jpg"');
    expect(snoozedPhotoMarkup).not.toContain('loading="lazy"');
    expect(snoozedPhotoMarkup).toContain('data-snoozed="true"');
    expect(snoozedPhotoMarkup).toContain("Agotado");
    expect(snoozedPhotoMarkup).toContain("disabled");
  });
});
