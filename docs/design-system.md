# DataTrace AI Design System

## Theme & Palette
Mood: refined editorial command console in **Warm Cream, Deep Botanical Forest Green, Rich Burgundy, and Antique Gold**.

| Token | Hex | Usage |
| --- | --- | --- |
| `--dt-bg` | `#F7F3EA` | Primary Warm Cream canvas background |
| `--dt-cream-raised` | `#FFFDF8` | Elevated Ivory cards, top bar, modals |
| `--dt-cream-subtle` | `#EFE9DA` | Secondary buttons, segmented tracks, graph canvas |
| `--dt-forest` | `#0F291F` | Sidebar, editorial hero, Hindsight Reflect & Memory comparison panels |
| `--dt-forest-mid` | `#173B2D` | Sidebar hover states and forest borders |
| `--dt-burgundy` | `#7A1C33` | Primary high-intent CTAs, active nav, chart line, source nodes |
| `--dt-burgundy-deep` | `#5C1224` | Primary CTA hover and border accent |
| `--dt-gold` | `#A67C2E` | Subtle editorial highlights and memory accents |
| `--dt-border` | `#DDD3BE` | Crisp 1px structural borders and dividers |
| `--dt-text` | `#11241C` | Primary high-contrast deep pine-black body & heading text |
| `--dt-muted` | `#52665C` | Secondary descriptions & unboxed metadata |
| `--dt-critical` | `#8E1733` | Critical risk & anti-pattern warnings |
| `--dt-high` | `#A64B14` | High risk |
| `--dt-medium` | `#855F0D` | Medium risk |
| `--dt-low` | `#145C3E` | Low / Safe & verified worked outcomes |

## Typography, Surfaces & Discipline
- **Display**: `Fraunces` (editorial serif for page and section headings)
- **UI & Body**: `Plus Jakarta Sans`
- **Code, Diffs & Tabular Figures**: `JetBrains Mono` with `font-variant-numeric: tabular-nums`
- **Surfaces**: Crisp Ivory `.surface-cream` cards with hairline borders and soft botanical `.surface-forest` accent blocks; zero static `rounded-full` candy pills or thick left accent bars.
- **Motion**: `150ms`–`180ms` transitions; respects `@media (prefers-reduced-motion: reduce)`.
- **Accessibility**: WCAG AA contrast across Cream and Dark Forest surfaces, native semantic controls, visible `focus-visible` rings, and explicit text+icon labels alongside every semantic color.

## Shared Primitives (`src/components/ui/Primitives.tsx`)
- `DataTraceLogo`, `Button`, `Card`, `Badge`, `RiskBadge`, `FailureModeBadge`, `Stepper`, `Skeleton`, `ToastContainer`, `Modal`.
