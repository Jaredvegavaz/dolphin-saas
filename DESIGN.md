# Dolphin design system

One software for restaurants. It has to look serious, read fast while standing up, and stay calm
during a full service. The dolphin brings the warmth; the interface does not try to be cute.

## 1. Brand

- **Dolphin**: 3D model, matte jade like clay. Source and recipe in `tools/mascot`. It appears on
  sign-in, sign-up and empty moments such as "page not found", never inside working screens.
- **Icons to install**: one per job, in `apps/web/public/marca`. Same dolphin, dark jade square.

  | App | Icon | Opens | Signs in with |
  |---|---|---|---|
  | Dolphin | face | `/app` | email, or PIN on a personal phone |
  | Dolphin Caja | jump | `/pos` | PIN |
  | Dolphin Meseros | with a tray | `/meseros` | link and PIN |
  | Dolphin Cocina | under the bell | `/cocina` | PIN |

  They are one software: `lib/apps.ts` holds the list. On a personal phone the person's job decides
  what opens; on shared equipment, what the equipment is for (Ajustes → Este equipo).
- **Interface icons**: `lucide-react`, 1.5 line, one meaning per icon. No filled or coloured icons.

## 2. Colour

Every colour comes from `packages/ui/src/styles/tokens.css`. No raw hex in app code, with two
exceptions: `CANVAS_COLOR` in `lib/apps.ts`, because browsers read it outside CSS, and the two water
tones of the sign-in scene (`water.module.css`).

- **Surfaces**: white cards with a hairline over a very light grey. No blur, no gradients, no shadow
  except on what floats (dialogs, menus).
- **Jade is the only accent**, and it means "this acts" or "this is chosen":
  - *Solid* (`Button` `primary`): the main action. One per screen or dialog.
  - *Soft with a jade line* (`brand`, `PillBar`): what is selected, or a second action.
  - *Outline* (`glass`) and *text* (`ghost`): everything else.
  - `PillBar emphasis="solid"` is only for picking with one hand while serving.
- **Green, amber and red are for states that need a look**: ready, waiting, late or allergy. Always
  with words, never colour alone. A normal state has no colour.
- **Dark theme**: chosen values, not an inversion. The kitchen always uses it. A variable built on
  another one has to be declared again in the dark block.
- Text needs 4.5:1 contrast in both themes.
- **The page where customers order belongs to the restaurant**, not to Dolphin: its logo or initials,
  its photo, and one of eight tested colours (`storefront-brand.css`). `data-brand` swaps the accent
  and nothing else; `StorefrontPage` also puts it on the document, where sheets hang from.

Names such as `--glass-plane-2` or `spatial-focus-ring` come from an older look and are kept to
avoid renaming hundreds of uses. There is no glass left in them.

## 3. Type and numbers

- Geist for everything; Geist Mono only for codes and the ticket preview.
- Base text is one step larger than Tailwind's. Nothing under 14 px.
- Weights 400, 500 and 600. No all-caps, no wide letter spacing.
- `tabular-nums` on prices, quantities and times. Menus drop `.00`; bills and totals keep cents.
- Said the way people say it: `describeQuantity` ("12 kg", not "12,000 g"), `formatPhone`
  ("55 1234 5601"), `formatMoment` (the clock of the branch), `formatElapsedDuration` ("1 h 05").
  `joinFacts` joins the small line under a title.

## 4. Shape and touch

- Radii: 16 window, 12 card and sheet, 10 control, 7 tag. Full round only for things that are round:
  dots, avatars, switches.
- Every target is at least 44 px tall; 48 or more on the register, waiters and kitchen.
- Lists and tables before grids of cards. A card needs a reason to exist.

## 5. Screens

- **Administration**: side menu on desktop, four direct links plus "Más" on phones.
- **Register**: categories, dishes, ticket. The charge button always shows the amount.
- **Waiters**: bottom tabs, one hand. The draft order survives moving around.
- **Kitchen**: read from two metres. The card header changes with time; allergies stand out most.
- Say only what the system knows. No invented comparisons, no alerts the hardware cannot report.

### Keeping screens quiet

The test for every control: would someone who opened Dolphin for the first time today need it on
this screen? If not, it goes one step further in, never away.

- **One menu entry, one row of tabs** (`SectionTabs`). Never two rows of pills; a second choice is a
  select.
- **One main action** in `ScreenHeader`; rare ones go in its "…" menu (`menuOnly`).
- **Lists are rows you tap** (`RowList`). Editing, turning off and deleting live inside the row's
  sheet, not as buttons on every row. `ListToolbar` hides search and filters on short lists.
- **Forms ask what almost everybody answers.** The rest goes in `MoreOptions`, whose hint names what
  is inside. Fields that would be saved by mistake start empty instead of preselected.
- `ChoiceField` explains only the chosen option. `FormError` sits next to the button and clears as
  soon as the person corrects something.
- **Nothing that cannot be used**: no links to screens a role cannot open, no money buttons before
  there is something to charge, no parts of Dolphin the restaurant turned off (Ajustes → Funciones).
- "Cancelar" is always `ghost`; deleting is a `ghost` button in red inside `MoreOptions`.
- `TicketPaper` shows a ticket whole, also on a phone.
- **What went well is a notice, never a dialog.** It leaves by itself and the screen is already ready
  for the next thing. Only the change to give back stays a little longer.
- **Touch first**: anything that can be dragged can also be tapped and then placed
  (`FloorPlanEditor`), and arrow keys do the same.
- Fields are 16 px on phones (`--field-font-size`); anything smaller makes the iPhone zoom in.

## 6. Words

Mexican Spanish, spoken to a person: "¿Para qué se va a usar este equipo?", "Ya la recogí". No
system jargon, no exclamation marks in working screens. A label is a question when that is shorter to
understand ("¿Cuánto efectivo hay en la caja?").

## 7. Motion

- Only `transform` and `opacity`, 150 to 250 ms, and only to explain a change.
- With `prefers-reduced-motion`, everything stays still, the dolphin included.
- `:focus-visible` is always drawn.
