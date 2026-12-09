"use client";

import { useAdvice } from "../components/mia-advice";
import { PdfBlock, PdfEmpty, PdfNote, PdfSection, PdfTable } from "./pdf-kit";

/** Mia's recommendations as a management action plan, once someone has asked for them on screen. */
export function ConsultantAdvicePdf({ connected, evidence }: { connected: boolean; evidence: Record<string, string> }) {
  const [advice] = useAdvice();
  return (
    <PdfSection eyebrow="Section 03" title="Management action plan" intro="Recommendations written by Mia, the AI consultant, from the figures in this report. They are suggestions for the team to review, not verified clinic data.">
      {!connected ? <PdfEmpty>Mia isn&apos;t connected, so no recommendations could be written for this period.</PdfEmpty> : null}
      {connected && !advice ? <PdfEmpty>No recommendations were requested before this report was generated. Ask Mia for recommendations on the crwdForce consultant tab, then download the PDF again.</PdfEmpty> : null}
      {connected && advice ? (
        <PdfBlock keep={false}>
          <PdfTable
            head={["#", "Focus area", "Recommended action", "Supporting evidence"]}
            align={["left", "left", "left", "left"]}
            rows={advice.actions.map((a, i) => [String(i + 1), a.metric, a.action, evidence[a.metric] ?? "—"])}
            empty="Mia had no recommendations for this period."
          />
          <PdfNote>AI-generated. Actions are listed in the order Mia gave them; supporting evidence is the matching figure from this report, where one exists. Decisions stay with the clinic team.</PdfNote>
        </PdfBlock>
      ) : null}
    </PdfSection>
  );
}
