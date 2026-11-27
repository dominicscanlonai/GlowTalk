# Canonical token proposal — not approved for implementation

Keep existing tokens unchanged. Use shared semantic roles, not literal board samples sprinkled through screens. Check [all recovered declarations](TOKEN-INVENTORY.md) before migration. Approval means recording an owner decision naming board, role, exact value, platform and fallback in a reviewable change.

| Role | Recovered runtime | Proposed review choice | Gate |
|---|---|---|---|
| Base / surface / raised | `#050809` / `#0c1214` / `#12181b` | `#0A0A0A` / `#121212` / `#1C1C1E` | Owner + contrast |
| Primary | `#5ee05a` | `#7CFF4F`; optional end `#58D12F` | Owner; do not infer gradient angle/stops |
| Verified | `#62d84f` | `#4CFF88` vs `#67E83B` | Owner, label still requires evidence |
| Locked | `#c92c37` | `#FF4D4D` vs `#FF3B30` | Owner |
| Warning | `#f2bf5b` | `#FFC107` vs `#FFB020` | Owner |
| Info/wallet | No named shared runtime token | `#4DA3FF` vs `#3B82F6`; `#00E5A8` vs alternate gradient | Owner; wallet remains gated |
| Typography size/leading | Hero 30, title 24, section 18, body 14, small 11, caption 10, micro 8; no shared explicit leading | 34/40, 28/34, 20/26, 14/20, 12/16, 11/14, 10/12 (board 07) | Owner, device capture and font scaling |
| Typography weight and tracking | 700/700/600/400/400/500/500 for those roles; no runtime shared tracking table | Board 07 role weights; retain unspecified tracking pending measurement | Owner; do not assume units from raster |
| Font family | No explicit family in shared runtime typography; platform fallback | Board 07 SF Pro vs Inter on board 15; no bundled font change | Owner, licensing and native fallback |
| Radius | Button 16, card 24, message 20; remaining values inventoried | Retain until board component mappings are approved | Owner |
| Spacing | Shared 4, 8, 16, 24, 32, 40, 48, 64 | Preserve 4-point base; inspect screen overrides against board 08 | Measure |
| Depth/effects | Shared shadows carry opacity/radius, glow thresholds are separate; no universal runtime elevation or gradient table | Map shadow offsets, Android elevation, opacity and gradient/glow stops by component against board 10 | Owner; never convert shadow opacity directly to Android elevation |
| Mark/splash | Recovered splash uses `resizeMode="stretch"`; launcher resources are unchanged | Exact board 03 crop for README; keep native art, measure stretch and safe areas first | No automatic brand swap |
