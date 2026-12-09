# Design System Architecture (Stage 3)

## Theme Tokens (`mobile/theme/`)

- `colors.js` — Dark (`#0B1020`, `#151D32`, `#1B2740`, `#2563EB`, `#7C3AED`, `#F8FAFC`, `#94A3B8`, `#22C55E`, `#F59E0B`, `#EF4444`, `#293650`) and Light (`#F5F7FB`, `#FFFFFF`, `#EEF2FF`, `#2563EB`, `#7C3AED`, `#111827`, `#64748B`, `#16A34A`, `#D97706`, `#DC2626`, `#E5E7EB`)
- `spacing.js`, `typography.js`, `radius.js`, `shadows.js`, `gradients.js`
- `ThemeProvider.js` — Supports `dark`, `light`, and `system` modes, synced with NativeWind `colorScheme` and persisted via `AsyncStorage` + Zustand.

## Internationalization (`mobile/translations/`)

- `en.js` (English, default) and `am.js` (Amharic / አማርኛ)
- `LanguageProvider.js` + `useTranslation()` hook with automatic English fallback and persistent language selection.

## Reusable Component Library (`mobile/components/`)

- **Buttons:** `PrimaryButton`, `SecondaryButton`, `OutlineButton`, `GhostButton`, `GradientButton`, `IconButton`, `FloatingActionButton`, `DangerButton`
- **Cards:** `GlassCard`, `StandardCard`, `ElevatedCard`, `GradientCard`, `MetricCard`, `PCStatusCard`, `DeviceCard`, `FeatureCard`
- **Inputs:** `TextInputField`, `SearchInput`, `PasswordInput`, `Toggle`, `CustomSwitch`, `SelectionField`
- **Status:** `ConnectionBadge`, `StatusIndicator`, `ConnectionStatusCard`, `ProgressBar`, `CircularProgress`, `NetworkQualityIndicator`
- **Feedback:** `Modal`, `BottomSheet`, `Loader`, `SkeletonLoader`, `EmptyState`, `ErrorState`, `Toast`, `ConfirmationDialog`
- **Layout & Navigation:** `ScreenContainer`, `SectionHeader`, `Divider`, `TouchpadSurface`, `CustomTabBar`, `AppHeader`
