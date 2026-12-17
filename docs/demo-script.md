# 3-Minute Demo Script — DataTrace AI

## Setup (0:00 – 0:20)
1. Open DataTrace AI on **Dashboard** (`http://localhost:3000`).
2. Point out the active memory indicator (**Hindsight** or **LocalMemory Fallback**), NovaCart's 15 interconnected systems, and the Confidence Trend chart.
3. Click **Launch 2-Scenario Demo** (or **Demo Mode** in the sidebar).

## Scenario 1: Cold Start — Without Relevant Memory (0:20 – 1:15)
1. Click **Reset Memory** to ensure a clean cold start (clears prior monetary API change memories).
2. Click **Run Scenario 1** (`orders-api` changes `order_total` from number `4999` to string `"49.99"`).
3. Highlight:
   - The amber banner: **"No similar past incidents found."**
   - Lower confidence (~56%), because the agent only has the structural dependency graph.
   - Generic recommendations without incident citations.

## Learn Step: Teaching the Agent (1:15 – 1:55)
1. Click **Report Outcome**.
2. Keep the pre-populated real-world outcome (`billing-service` crashed, `reporting-dashboard` silently showed wrong totals, fixed via versioned `/v1` & `/v2` APIs + contract tests + 2-week deprecation window).
3. Click **Save Outcome to Memory** and show the **"Memory updated"** confirmation.

## Scenario 2: Experienced Agent + Side-by-Side Comparison (1:55 – 3:00)
1. Click **Run Scenario 2** (`payments-api` changes `amount` from integer cents to decimal string).
2. Show the **Without Memory vs. With Hindsight Memory** comparison card:
   - Confidence jumps from **~56%** to **~92%+**.
   - **Memory Used** cites the newly learned incident with similarity score.
   - **Impact Map** glows red/orange on `billing-service` and `reporting-dashboard`, with click-to-inspect plain-English explanations.
   - **Ordered Migration Plan** explicitly recommends versioned APIs, contract tests, and a 2-week deprecation window — tagged **"Based on incident #N"**.
