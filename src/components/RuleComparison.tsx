import { VERIFIED_OUTCOMES } from "@/logic/answerKey";
import { automationRate, errorRate, scoreRule, type Ratio, type RuleScore } from "@/logic/evaluation";
import { QUOTE, SCORED_POS } from "@/logic/fixtures";
import { COMPARED_RULES, LIVE_RULE, REJECTED_ALTERNATIVES } from "@/logic/rules";

// Scoring is the ONLY place verified outcomes are used.
const scores = COMPARED_RULES.map((r) => scoreRule(r, SCORED_POS, QUOTE, VERIFIED_OUTCOMES));
const rejected = REJECTED_ALTERNATIVES.map((r) => scoreRule(r, SCORED_POS, QUOTE, VERIFIED_OUTCOMES));

function Metric({ label, r, kind, naHint }: { label: string; r: Ratio; kind: "auto" | "err"; naHint: string }) {
  const na = r.value === null;
  return (
    <div className={`metric ${kind} ${na ? "na" : ""}`}>
      <div className="metric-label">{label}</div>
      <div className="metric-value">
        {na ? "N/A" : `${r.numerator}/${r.denominator}`}
        {!na && <span className="metric-pct">{Math.round(r.value! * 100)}%</span>}
      </div>
      <div className="bar">
        <span style={{ width: na ? "0%" : `${r.value! * 100}%` }} />
      </div>
      {na && <div className="metric-hint">{naHint}</div>}
    </div>
  );
}

function RuleCard({ s, variant }: { s: RuleScore; variant: "live" | "compared" | "rejected" }) {
  return (
    <div className={`rule-card ${variant}`}>
      <div className="rule-head">
        <div>
          <div className="rule-name">{s.rule.name}</div>
          <div className="rule-desc">{s.rule.description}</div>
        </div>
        {variant === "live" && <span className="tag live">Live in queue</span>}
        {variant === "rejected" && <span className="tag muted">Rejected</span>}
      </div>
      <div className="metric-group-label">All POs ({s.overall.total})</div>
      <div className="metrics">
        <Metric label="Auto-cleared" r={automationRate(s.overall)} kind="auto" naHint="No POs" />
        <Metric label="Wrong clears" r={errorRate(s.overall)} kind="err" naHint="Nothing auto-cleared" />
      </div>
      <div className="metric-group-label">Scans only ({s.scans.total})</div>
      <div className="metrics">
        <Metric label="Auto-cleared" r={automationRate(s.scans)} kind="auto" naHint="No scans" />
        <Metric label="Wrong clears" r={errorRate(s.scans)} kind="err" naHint="No scans auto-cleared" />
      </div>
    </div>
  );
}

export function RuleComparison() {
  return (
    <section className="eval">
      <div className="eval-head">
        <div>
          <h2>Auto-clear rule evaluation</h2>
          <p>
            PO-001 to PO-008 (v1), scored against human-verified outcomes. <em>Auto-cleared</em> = auto-clears ÷ total.{" "}
            <em>Wrong clears</em> = clears whose verified outcome was Review ÷ auto-clears.
          </p>
        </div>
      </div>

      <div className="rule-cards">
        {scores.map((s) => (
          <RuleCard key={s.rule.id} s={s} variant={s.rule.id === LIVE_RULE.id ? "live" : "compared"} />
        ))}
        {rejected.map((s) => (
          <RuleCard key={s.rule.id} s={s} variant="rejected" />
        ))}
      </div>

      <div className="eval-bottom">
        <div className="panel matrix-panel">
          <h3>Decision by PO</h3>
          <table className="matrix">
            <thead>
              <tr>
                <th></th>
                {SCORED_POS.map((p) => (
                  <th key={p.poId}>
                    {p.poId.replace("PO-", "")}
                    <small>{p.source === "scan" ? "scan" : "digital"}</small>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr className="truth">
                <td>Verified</td>
                {SCORED_POS.map((p) => (
                  <td key={p.poId}>
                    <span className={`truth-chip ${VERIFIED_OUTCOMES[p.poId]}`}>{VERIFIED_OUTCOMES[p.poId]}</span>
                  </td>
                ))}
              </tr>
              {[...scores, ...rejected].map((s) => (
                <tr key={s.rule.id}>
                  <td>{s.rule.name.split(" · ")[0]}</td>
                  {s.decisions.map((d) => (
                    <td key={d.poId}>
                      <span className={`cell ${d.incorrect ? "bad" : d.eligible ? "ok" : "none"}`}>
                        {d.eligible ? (d.incorrect ? "wrong clear" : "clear") : "review"}
                      </span>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="panel rationale">
          <h3>Why Rule 2 runs the queue</h3>
          <p>
            A wrong auto-clear means accepting a bad order. A missed one only costs a reviewer a minute. Rule 1 clears 4 of 8
            but wrongly clears <strong>PO-006</strong>: the scan was read as ₹1,300 at <strong>0.98</strong> confidence,
            and the real price was ₹1,800.
          </p>
          <p>
            <strong>A confidence threshold doesn&apos;t help.</strong> It still clears PO-006 and drops PO-007, which was
            correct, so its error rate rises from 1/4 to 1/3. Rule 2 never auto-clears a scan, so it makes no wrong clears.
            Its scan error rate is N/A because it cleared no scans, which is not the same as 0%.
          </p>
          <p className="hint">
            The cost: the clean scans (PO-005, PO-007) still go to a person. To automate them safely, use a check that
            doesn&apos;t depend on the extractor&apos;s own confidence, such as a second extraction pass. With 8 samples,
            these rates show a direction only.
          </p>
        </div>
      </div>
    </section>
  );
}
