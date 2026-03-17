# PRD - Trader Cockpit Dashboard (Complete)

## 1. Product Intent
Build one central command center for discretionary FX trading that unifies the best existing tools into a single dynamic cockpit:
- Fundamental context
- Live macro/news risk
- Setup validation
- Risk breaker
- Execution support
- Performance feedback loop

Goal: reduce context switching and decision latency while improving discipline and risk control.

## 2. Problem Statement
Current product has strong modules but they are distributed across many routes:
- `/fundamental`, `/macro-calendar`, `/daily-report`, `/weekly-report`
- `/validator`, `/dr-smt-tracker`, `/risk-manager`, `/analytics`, `/news-impact`, `/planner`, `/war-room`

Pain points:
- User must manually navigate and mentally merge signals.
- No single "go/no-go" screen before and during session.
- Dynamic information exists but is fragmented (news, sessions, risk, confidence, validator state).

## 3. Vision
"One screen to run the full trading loop: Analyze -> Validate -> Execute -> Monitor -> Review."

The cockpit should be:
- Operational: immediate pre-trade decisions.
- Dynamic: frequent refresh and live status surfaces.
- Reliable: resilient to partial API failures.
- Contextual: all key signals visible in one place.

## 4. Users
Primary:
- Solo discretionary trader (ICT/SMC style), intraday/swing hybrid.

Secondary:
- Trader in review mode after session.

## 5. Success Metrics (KPIs)
Business/product KPIs:
- Time-to-decision before first trade reduced by >= 40%.
- Number of route switches per session reduced by >= 60%.
- Increase in plan-respected rate by >= 10 points.
- Reduction of overtrading days (>3 trades/day) by >= 20%.

UX KPIs:
- Cockpit load time < 2.5s p75 (cached path).
- Critical widgets first paint < 1.2s p75.
- Error-visible-with-fallback rate 100% (no silent failure).

## 6. In Scope (Complete Cockpit V1)
### 6.1 Command Header (Top strip)
- Current UTC time + active sessions + killzone flags.
- Global vigilance level (Normale/Elevee/Maximale).
- Global breaker state (active/inactive with reasons).
- Last refresh timestamp + manual refresh action.

Source references:
- `components/smc/live-widget.tsx`
- `app/api/daily-report/route.ts`
- `app/api/risk-manager/route.ts`

### 6.2 Fundamental Command Center
- Pair selector (EURUSD, GBPUSD at launch; extensible).
- Final bias + confidence ring.
- Sub-bias matrix (Macro, DXY, HTF).
- Macro score diff (USD/EUR/GBP) and DXY trend snapshot.
- Next high-impact events for selected pair currencies.

Source references:
- `app/fundamental/page.tsx`
- `lib/fundamental-store.ts`
- `app/api/fundamental/*`
- `app/api/macro-calendar/route.ts`

### 6.3 Live News and Event Radar
- Today timeline (high/medium/low, actual/forecast/previous).
- Live badge for near-time releases.
- Countdown to next high-impact event.
- Risk recommendation banner before events (for example <30 min).

Source references:
- `app/macro-calendar/page.tsx`
- `app/planner/page.tsx`
- `app/api/planner/news/route.ts`
- `app/api/news-impact/route.ts`

### 6.4 Setup Validator Hub
- Embedded validator summary (latest setups, validity score, blockers).
- Quick create setup action.
- Top validation errors and checklist status.
- Link to full validator drill-down.

Source references:
- `app/validator/page.tsx`
- `components/smc/validator-dashboard.tsx`
- `lib/store.ts`

### 6.5 Execution and Risk Block
- Position sizing quick calculator widget.
- Daily/weekly PnL, limit used, max trades/day status.
- Circuit breaker reasons and recommended action.
- Consecutive losses guardrail and warnings.

Source references:
- `app/risk-manager/page.tsx`
- `app/api/risk-manager/route.ts`
- `app/position-size/page.tsx`

### 6.6 Performance Pulse (In-session and Post-session)
- Day stats: TP/SL, winrate, expectancy-lite.
- Session heat quick view (best/worst hours).
- Plan-respected and entry-quality mini cards.
- Contextual warning if behavior drift appears.

Source references:
- `app/analytics/page.tsx`
- `app/api/analytics/route.ts`
- `app/news-impact/page.tsx`

### 6.7 War Room and Planner Integration
- Today decision card (Trade/No Trade/Pending).
- Mental state quick check (sleep/focus/stress).
- Bias import from daily report.
- Session countdowns (London/NY opens).

Source references:
- `app/war-room/page.tsx`
- `app/planner/page.tsx`
- `app/api/war-room/route.ts`

### 6.8 Alerts Center
- Unified alerts feed with priorities:
  - Critical: breaker active, major news imminent.
  - Warning: low confidence, mixed HTF, stale data.
  - Info: session switch, refresh complete.
- Alert actions (mute, acknowledge, open tool).

## 7. Out of Scope (V1)
- Websocket streaming market prices/ticks.
- Auto trade execution or broker integration.
- Multi-user collaboration features.
- Mobile app specific native shell.

## 8. IA and UX Requirements
### 8.1 Information Architecture
Single route: `/dashboard` (can later replace `/` after stabilization).

Layout:
- Row 1: Command Header (full width)
- Row 2: Fundamental Command Center + Live News Radar
- Row 3: Validator Hub + Execution/Risk Block
- Row 4: Performance Pulse + Alerts Center
- Sticky right rail on desktop for critical alerts and quick actions.

### 8.2 Interaction Principles
- Every card has 3 states: loading, data, degraded/error.
- No hard fail of whole page when one source fails.
- One-click drill-down to existing detailed pages.
- Refresh policy visible to user.

### 8.3 Responsive Behavior
- Desktop: multi-column dashboard.
- Tablet: 2-column collapse.
- Mobile: single column with priority ordering:
  1) Header + critical alerts
  2) Risk/Breaker
  3) Fundamental bias
  4) News radar
  5) Validator
  6) Performance pulse

## 9. Functional Requirements
### FR-1 Authentication
Cockpit must require auth and redirect on 401.

### FR-2 Aggregated Data Loader
Cockpit loads data from existing endpoints in parallel with independent error handling.

### FR-3 Refresh Cadence
- Critical risk/session: every 60s
- Fundamental/news: every 5 min
- Heavy analytics blocks: on demand + manual refresh

### FR-4 Pair Context
User can switch pair context; all dependent cards update coherently.

### FR-5 Go/No-Go Signal
System computes a synthetic decision state from:
- breaker state
- news proximity
- confidence threshold
- session status

### FR-6 Alert Prioritization
Alerts must be ranked by severity and timestamp.

### FR-7 Drill-down Navigation
Each card links to its full tool page with preserved context when possible.

### FR-8 Data Freshness
Each card shows source timestamp and stale badge if threshold exceeded.

### FR-9 Accessibility
Keyboard navigable widgets, contrast-compliant statuses, semantic headings.

## 10. Non-Functional Requirements
- Performance: first useful render under 2.5s p75.
- Reliability: no uncaught runtime errors when any single endpoint fails.
- Observability: client logs for widget-level fetch failures.
- Maintainability: no duplicated business logic when existing stores/apis can be reused.

## 11. Technical Architecture
### 11.1 Frontend
- New route: `app/dashboard/page.tsx`
- New UI components in `components/dashboard/*`
- Reuse existing components where possible (`Header`, cards, chart patterns).

### 11.2 Data Layer
Option A (recommended): create a lightweight aggregator API `GET /api/dashboard` that fan-outs existing APIs and normalizes payload.

Benefits:
- One client call and unified schema.
- Centralized fallback logic.
- Less client complexity.

Alternative B: client-side fan-out only (faster to start, harder to stabilize).

### 11.3 Caching Strategy
- Reuse `lib/fundamental-cache.ts` patterns.
- Distinct TTL per block:
  - risk/session: 60s
  - daily report/fundamental: 5m
  - weekly/analytics heavy blocks: 15-60m

### 11.4 Data Contracts (Critical)
Must preserve known shapes used by current UIs:
- `macro.scores.{USD,EUR,GBP}.score`
- `htf.timeframes.{Weekly,Daily,H4}.bias` equivalent mapping

Reference risk note:
- `/memories/repo/frontend-notes.md`

## 12. Proposed API Contract for `/api/dashboard`
```ts
type DashboardResponse = {
  generatedAt: string
  health: { partial: boolean; failedSources: string[] }
  header: {
    utcNow: string
    sessions: Array<{ name: string; status: "inactive" | "active" | "killzone" }>
    vigilance: "Normale" | "Elevee" | "Maximale"
    breaker: { active: boolean; reasons: string[] }
  }
  fundamental: {
    pair: "EURUSD" | "GBPUSD"
    bias: { finalBias: "BUY" | "SELL" | "NEUTRAL"; confidence: number }
    subBiases: { macro: string; dxy: string; htf: string }
    macroScores: { USD: number | null; EUR: number | null; GBP: number | null }
    dxy: { currentPrice: number | null; trend: string }
  }
  news: {
    today: Array<{ time: string; currency: string; event: string; impact: string; isFuture: boolean }>
    nextHighImpactInMin: number | null
  }
  validator: {
    latestCount: number
    blockers: string[]
    checklistPassRate: number | null
  }
  risk: {
    today: { pnlPct: number; limitUsedPct: number; trades: number }
    week: { pnlPct: number; limitUsedPct: number; trades: number }
    breaker: { active: boolean; reasons: string[] }
  }
  performance: {
    winrate: number | null
    expectancy: number | null
    maxConsecutiveLosses: number | null
    planRespectedRate: number | null
  }
  alerts: Array<{ id: string; level: "critical" | "warning" | "info"; title: string; actionHref?: string }>
}
```

## 13. Milestones (Complete, not MVP)
### M1 - Foundation and Aggregation (2-3 days)
- Build `/api/dashboard` with normalized schema.
- Implement widget-level fallback and timestamps.

### M2 - Full Cockpit UI (3-4 days)
- Build all cockpit sections and responsive layout.
- Wire drill-down links and pair context propagation.

### M3 - Alerting and Decision Engine (2 days)
- Implement go/no-go synthesis.
- Add prioritized Alerts Center and action handlers.

### M4 - Hardening and QA (2 days)
- Edge-case tests (401, null payloads, stale caches).
- Performance tuning and visual consistency pass.

Total estimate: 9-11 dev days.

## 14. Acceptance Criteria
- User can run full pre-trade workflow without leaving `/dashboard` in normal usage.
- Critical blockers (risk breaker, imminent high-impact news) are visible within 1 screen without scroll on desktop.
- No blank page when one or more backend sources fail.
- Pair switch updates all dependent widgets in < 500ms after payload available.
- Manual refresh updates all widgets and timestamps.
- Mobile priority stack remains usable without horizontal scroll.

## 15. Risks and Mitigations
1. Inconsistent payload shapes across fundamental APIs.
   - Mitigation: normalize in `/api/dashboard` and add schema guards.

2. High endpoint fan-out causing slower response.
   - Mitigation: cache and staggered refresh cadences per block.

3. Duplicate logic drifting from existing pages.
   - Mitigation: reuse store and utility functions; avoid recoding formulas.

4. Data source outages (news providers).
   - Mitigation: graceful fallback banners and stale indicators.

## 16. Open Decisions
- Should `/dashboard` replace `/` as default home after release?
- Should pair scope include USDJPY/XAUUSD in V1 or V1.1?
- Should analytics blocks auto-refresh or remain manual to reduce load?

## 17. Implementation Backlog (Engineering)
1. Create `app/api/dashboard/route.ts` aggregator.
2. Create `app/dashboard/page.tsx` and layout shell.
3. Create `components/dashboard` widgets:
   - `command-header.tsx`
   - `fundamental-panel.tsx`
   - `news-radar.tsx`
   - `validator-hub.tsx`
   - `risk-execution-panel.tsx`
   - `performance-pulse.tsx`
   - `alerts-center.tsx`
4. Add shared types `lib/dashboard-types.ts`.
5. Add freshness badges and degraded states.
6. Add QA checklist and smoke tests.

## 18. Rollout Plan
- Internal beta behind route `/dashboard`.
- Compare behavior KPIs for 1 week.
- Iterate alert thresholds.
- Promote as default cockpit if KPIs improve.
