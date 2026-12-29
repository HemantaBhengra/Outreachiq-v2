import { personalize } from "@outreachiq/shared/personalize";
import { Card } from "../../components/Layout";
import type { Campaign } from "../../types/api";
import { useCampaignRecipients } from "./queries";

/** The email as a letter on the desk, filled in for the first recipient. */
export function EmailPreview({ campaign: { id, subject, body } }: { campaign: Campaign }) {
  const reader = useCampaignRecipients(id, 1).data?.data[0];
  const fill = (text: string) => (reader ? personalize(text, reader) : text);
  const personal = fill(subject + body) !== subject + body;
  return (
    <Card title="Email" actions={personal && <p className="text-body-regular text-text-secondary">As {reader!.name} will see it</p>}>
      <div
        tabIndex={0}
        role="region"
        aria-label="Email preview"
        className="max-h-[80vh] overflow-y-auto bg-background-secondary-default px-4 py-6 md:py-10"
      >
        <article className="mx-auto max-w-2xl border-t-4 border-accent-600 bg-background-primary-default px-6 py-8 font-letter shadow-md md:px-14 md:py-12">
          <h3 className="text-2xl leading-snug break-words">{fill(subject)}</h3>
          <p className="mt-6 leading-7 break-words whitespace-pre-wrap">{fill(body)}</p>
          <p className="mt-10 border-t border-border-table pt-4 font-sans text-body-regular text-text-secondary">
            An unsubscribe link is added here.
          </p>
        </article>
      </div>
    </Card>
  );
}
