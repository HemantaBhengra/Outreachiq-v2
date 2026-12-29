import { placeholders } from "@outreachiq/shared/personalize";
import { useForm } from "react-hook-form";
import { Link, Navigate, useNavigate, useParams } from "react-router";
import { toast } from "@/components/base/toast/toast";
import { Button, buttonClass } from "../../components/Button";
import { ErrorAlert, QueryState } from "../../components/Feedback";
import { Field } from "../../components/Field";
import { Card, PageHeader } from "../../components/Layout";
import { useApiMutation } from "../../hooks/useApiMutation";
import { applyFieldErrors, campaignSchema, zodResolver } from "../../lib/validation";
import { type CampaignInput, campaignsApi } from "../../services/campaigns";
import type { Campaign } from "../../types/api";
import { useCampaign } from "./queries";

function CampaignForm({ campaign }: { campaign?: Campaign }) {
  const navigate = useNavigate();
  const form = useForm<CampaignInput>({
    resolver: zodResolver(campaignSchema),
    defaultValues: { name: campaign?.name ?? "", subject: campaign?.subject ?? "", body: campaign?.body ?? "" },
  });
  const save = useApiMutation(
    (input: CampaignInput) => (campaign ? campaignsApi.update(campaign.id, input) : campaignsApi.create(input)),
    ({ id }) => {
      toast.success("Draft saved");
      navigate(`/campaigns/${id}`);
    }
  );
  const { errors } = form.formState;

  /** Puts a placeholder where the cursor is in the email text. */
  const insert = (placeholder: string) => {
    const area = document.querySelector<HTMLTextAreaElement>("textarea[name=body]")!;
    const { selectionStart, selectionEnd, value } = area;
    form.setValue("body", value.slice(0, selectionStart) + placeholder + value.slice(selectionEnd), { shouldDirty: true });
    area.focus();
    area.setSelectionRange(selectionStart + placeholder.length, selectionStart + placeholder.length);
  };
  return (
    <div className="max-w-3xl">
      <Card>
        <form
          noValidate
          className="space-y-5 p-5 md:p-8"
          onSubmit={form.handleSubmit((values) =>
            save.mutate(values, { onError: (error) => applyFieldErrors(error, form.setError) })
          )}
        >
          {save.error && <ErrorAlert error={save.error} />}
          <Field label="Campaign name" hint="Only you see this" error={errors.name?.message} {...form.register("name")} />
          <Field label="Email subject" error={errors.subject?.message} {...form.register("subject")} />
          <Field
            multiline
            label="Email text"
            hint="Plain text. An unsubscribe link is added at the end."
            error={errors.body?.message}
            {...form.register("body")}
          />
          <div className="flex flex-wrap items-center gap-2 text-body-regular">
            <span className="text-text-secondary">Personalise for each recipient:</span>
            {placeholders.map((placeholder) => (
              <Button key={placeholder} variant="secondary" aria-label={`Insert ${placeholder}`} onClick={() => insert(placeholder)}>
                {placeholder}
              </Button>
            ))}
          </div>
          <div className="flex gap-2">
            <Button type="submit" busy={save.isPending}>
              Save draft
            </Button>
            <Link to={campaign ? `/campaigns/${campaign.id}` : "/campaigns"} className={buttonClass("secondary")}>
              Cancel
            </Link>
          </div>
        </form>
      </Card>
    </div>
  );
}

export const NewCampaignPage = () => (
  <>
    <PageHeader title="New campaign" />
    <CampaignForm />
  </>
);

export function EditCampaignPage() {
  const { id = "" } = useParams();
  const query = useCampaign(id);
  return (
    <>
      <PageHeader title="Edit campaign" />
      <QueryState query={query}>
        {(campaign) =>
          campaign.status === "DRAFT" ? <CampaignForm campaign={campaign} /> : <Navigate to={`/campaigns/${id}`} replace />
        }
      </QueryState>
    </>
  );
}
