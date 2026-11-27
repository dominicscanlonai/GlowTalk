# GlowTalk visual fidelity SOP

Use the 15 owner-supplied boards alongside the recovered app; do not redraw the assets or interpret design claims as shipped functionality.

| Token | Typography board (size/leading) | Current shared token (size/weight) |
|---|---|---|
| Hero | 34/40, bold | 30/700 |
| Screen title | 28/34, semibold | 24/700 |
| Section title | 20/26, semibold | 18/600 |
| Body | 14/20, regular | 14/400 |
| Small body | 12/16, regular | 11/400 |
| Caption | 11/14, regular | 10/500 |
| Micro | 10/12, regular | 8/500 |

The shared tokens do not specify line heights. Check screen-level overrides before attributing a rendered difference to a token. Board 07 specifies SF Pro; the design brief records an Inter alternate. Do not bundle SF Pro for Android. Use the OS font pending an approved cross-platform font decision, and measure each platform separately.

1. Map each screen to its board and record conflicts in palette, font, mark and spacing before editing. Preserve the recovered splash and launcher assets.
2. Capture all 14 screens with synthetic data. Record device, build, viewport, density, font scale, safe-area insets and theme. Fix those inputs for repeat captures.
3. The boards are reference canvases, not native screenshots. Crop and align comparable regions without stretching. Compare font sizes, baseline positions, line heights, line breaks, spacing and colors. Use pixel diffs only for pairs captured at the same resolution and device settings; document masks for clocks and other dynamic areas.
4. Record differences and resolve them with reviewed token changes, not per-device hardcoded pixel offsets. Verify large text, safe areas and contrast separately. Rerun Jest, lint, and type checking and attach native before/after evidence when available.

This import verifies original assets and compares shared typography tokens. It does not establish native pixel parity or change the application UI.
