# GlowTalk implementation standard v1.0

## Authority and scope
The owner-supplied 15 design boards define the target visual direction; see DESIGN-READY-BRIEF.md. Preserve recovered original artwork and current working UI. Do not substitute branding or redesign around another messaging product. This standard governs future Hermes/Codex work, not a blanket authorization to rewrite the app.

## Reconciliation baseline
Current apps/mobile/src/design/tokens.ts uses BACKGROUND #050809, SURFACE #0c1214, GLOW_GREEN #5ee05a, GLOW_GREEN_HOT #8cff78, SECURE_RED #c92c37, HERO 30, SCREEN_TITLE 24, BODY 14, BUTTON radius 16, MESSAGE radius 20. Reference boards differ (e.g. #0A0A0A, #7CFF4F, hero 34, title 28). Treat those as intentional candidate targets, not already implemented values. Record a reviewed token mapping before changing them; maintain compatibility with existing components. Do not mix alternate logo or font families without owner approval. Use licensed/platform fonts and scalable text.

## UI engineering
Use shared tokens and reusable components; no arbitrary per-screen colours. Preserve 4-point grid and 8-point rhythm, safe areas, responsive layouts, compact chat list and bottom navigation. Verify minimum touch targets, contrast, dynamic text and reduced motion. Use green for positive verified states only when supported by actual evidence, red for locked/error, amber for attention and blue for information; pair colour with text or icons. Preserve original splash. Keep glow restrained and gradients purposeful. Use actual state for loading, empty, error, offline, retry, disabled and success. Demo mode must be clearly separate. No fake balances, security scores or encrypted labels in live mode.

## Acceptance workflow
1. Read AGENTS.md, design brief and all available original boards.
2. Inventory affected screens, components and tokens.
3. Record differences and obtain approval for conflicting identity/font/token choices.
4. Implement functionality into existing components.
5. Run mobile Jest, lint, typecheck and supported native checks.
6. Compare synthetic-data screenshots against references at Pixel 8 Pro and another viewport, documenting differences and accessibility.
7. Publish only audited screenshots; distinguish concept, historical and current runtime evidence.

## Sequencing
Fresh clone regression, direct-conversation authorization, compiled-client acceptance, native transport and ordinary messaging remain the immediate development gates. No secure messaging or wallet activation based on design artwork. Additional finance and identity screens in alternate boards are future concepts, not Wave 004 scope. The PNG reference import remains pending until all 15 paths are verified.
