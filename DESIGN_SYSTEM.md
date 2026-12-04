# EduQuizz — Visual Design System (`DESIGN_SYSTEM.md`)

## Brand Identity
- **Product**: EduQuizz
- **Owner**: EduSmart Systems
- **Tagline**: Play. Learn. Compete. Excel.

## Color System (60-30-10 Discipline)
- **Light Mode Canvas (60%)**: Crisp Violet-Tinted Off-White `#FAF9FC`
- **Dark Mode Canvas (60%)**: Deep Obsidian Indigo `#0D0B14`
- **Structural Surfaces (30%)**: Pure White `#FFFFFF` / Deep Violet Slate `#161224` with subtle hairline borders (`#E9E4F2` / `#2A2340`)
- **Brand Accents (10%)**:
  - Primary Royal Violet: `#6D28D9` (hover `#5B21B6`, dark `#8B5CF6`)
  - Energetic Fuchsia Pink: `#DB2777` (dark `#EC4899`)
  - Gradient Signature: `linear-gradient(135deg, #6D28D9 0%, #9333EA 52%, #DB2777 100%)`
- **Semantic Accents (Always paired with text + icons, never hue-only)**:
  - Success / Mastery: Emerald `#059669`
  - Warning / Approaching Deadline: Amber `#D97706`
  - Alert / Incorrect: Crimson `#DC2626`

## Typography
- **Display**: `Outfit` (600–800, tight tracking, `text-wrap: balance`)
- **Body**: `Plus Jakarta Sans` (400–600, 15px–16px, line-height 1.6)
- **Data / PINs / Timers / Scores**: `JetBrains Mono` with `font-variant-numeric: tabular-nums`

## Mobile-First & Accessibility Rules
- Minimum touch target `44px x 44px` on mobile controls and quiz answer tiles.
- Zero horizontal overflow (`overflow-x: clip`), responsive drawer/bottom navigation obeying the 15% mobile sticky cap.
- WCAG AA contrast (4.5:1 body text, 3:1 large display/UI), visible `focus-visible` rings, Web Audio mute toggle, and `prefers-reduced-motion` + manual Reduced Motion toggle.
- Clean inline metadata (`·` separators) instead of cluttered static pill badges.
